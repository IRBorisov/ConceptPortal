''' Route identifications of inherited constituents to their source schema or synthesis table. '''
from __future__ import annotations

from typing import Optional, cast

from django.db.models import F
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.request import Request

from apps.library.models import LibraryItem
from apps.rsform.models import Constituenta, RSForm
from shared import permissions

from .models import Inheritance, Operation, OperationType, RelativizationRow
from .models.PropagationFacade import PropagationFacade
from .propagation_state import mark_schema


LocalSubstitution = tuple[Constituenta, Constituenta]
TableSubstitution = tuple[Operation, Constituenta, Constituenta]
SubstitutionRoute = LocalSubstitution | TableSubstitution
RouteKey = tuple[str, int, int, int]


def resolve_inherited_substitution(
    original: Constituenta, replacement: Constituenta,
) -> SubstitutionRoute:
    ''' Map a pair from a derived schema onto a source substitution or a synthesis table row. '''
    current_original = original
    current_replacement = replacement
    while True:
        original_link = _inheritance_of(current_original)
        replacement_link = _inheritance_of(current_replacement)

        if original_link is None and replacement_link is None:
            if current_original.schema_id != current_replacement.schema_id:
                raise ValidationError(
                    'The identification cannot be applied in a single source schema.'
                )
            return current_original, current_replacement

        if original_link is None:
            return current_original, current_replacement

        if replacement_link is None:
            raise ValidationError(
                'An inherited constituent cannot be identified with a local constituent '
                'by deleting the inherited one.'
            )

        if original_link.operation_id != replacement_link.operation_id:
            raise ValidationError('The constituents are inherited through different operations.')

        parent_original = original_link.parent
        parent_replacement = replacement_link.parent
        if parent_original.schema_id == parent_replacement.schema_id:
            current_original = parent_original
            current_replacement = parent_replacement
            continue

        operation = original_link.operation
        if operation.operation_type != OperationType.SYNTHESIS:
            raise ValidationError(
                'The identification of constituents from different schemas requires a synthesis operation.'
            )
        return operation, parent_original, parent_replacement


def route_key(route: SubstitutionRoute) -> RouteKey:
    ''' Identify equivalent source or table routes that collapse to one substitution. '''
    if len(route) == 2:
        original, replacement = cast(LocalSubstitution, route)
        return ('local', original.pk, replacement.pk, 0)
    operation, original, replacement = cast(TableSubstitution, route)
    return ('table', original.pk, replacement.pk, operation.pk)


def lock_ids_for_route(route: SubstitutionRoute) -> set[int]:
    ''' Library items that a routed identification will lock or write. '''
    if len(route) == 2:
        original, _replacement = cast(LocalSubstitution, route)
        return {original.schema_id}
    operation, original, replacement = cast(TableSubstitution, route)
    ids = {operation.oss_id, original.schema_id, replacement.schema_id}
    if operation.result_id is not None:
        ids.add(operation.result_id)
    return ids


def lock_library_items(item_ids: set[int]) -> None:
    ''' Lock library items in primary-key order so concurrent writers share one order. '''
    for pk in sorted(item_ids):
        locked = LibraryItem.objects.filter(pk=pk).update(time_update=F('time_update'))
        if not locked:
            raise NotFound()


def apply_routed_substitution(
    route: SubstitutionRoute,
    request: Request | None,
) -> None:
    ''' Apply a resolved identification in the source schema or synthesis table. '''
    if len(route) == 2:
        original, replacement = cast(LocalSubstitution, route)
        _apply_local_substitution(original, replacement, request)
        return
    operation, original, replacement = cast(TableSubstitution, route)
    _apply_table_substitution(operation, original, replacement, request)


def require_substitutable_pair(original: Constituenta, replacement: Constituenta, schema_id: int) -> None:
    ''' Reject managed relativization rows and trivial inherited-to-local deletions. '''
    managed_ids = set(
        RelativizationRow.objects.filter(
            result_id__in=[original.pk, replacement.pk],
            result__schema_id=schema_id,
        ).values_list('result_id', flat=True)
    )
    if original.pk in managed_ids or replacement.pk in managed_ids:
        raise ValidationError(
            'The constituent is managed by relativization; edit its source or parameters.'
        )


def _inheritance_of(cst: Constituenta) -> Optional[Inheritance]:
    producer = (
        Operation.objects
        .filter(result_id=cst.schema_id)
        .exclude(operation_type=OperationType.REPLICA)
        .only('pk', 'operation_type', 'oss_id', 'result_id')
        .first()
    )
    if producer is None:
        return None
    return (
        Inheritance.objects
        .filter(child_id=cst.pk, operation_id=producer.pk)
        .select_related('parent', 'operation')
        .first()
    )


def _apply_local_substitution(
    original: Constituenta, replacement: Constituenta, request: Request | None,
) -> None:
    schema = LibraryItem.objects.get(pk=original.schema_id)
    _lock_item(schema)
    if request is not None and not permissions.can_edit_item(request.user, schema):
        raise PermissionDenied()
    if RelativizationRow.objects.filter(result_id=original.pk).exists():
        raise ValidationError(
            'The constituent is managed by relativization; edit its source or parameters.'
        )
    substitutions = [(original, replacement)]
    PropagationFacade().before_substitute(schema.pk, substitutions)
    RSForm(schema).substitute(substitutions)
    schema.save(update_fields=['time_update'])
    mark_schema(schema.pk)


def _apply_table_substitution(
    operation: Operation,
    original: Constituenta,
    replacement: Constituenta,
    request: Request | None,
) -> None:
    oss = LibraryItem.objects.get(pk=operation.oss_id)
    _lock_item(oss)
    if request is not None and not permissions.can_edit_item(request.user, oss):
        raise PermissionDenied()
    if original.schema_id == replacement.schema_id:
        raise ValidationError('A synthesis identification must pair constituents from different schemas.')

    existing = list(operation.getQ_substitutions().select_related('original', 'substitution'))
    deleted = {sub.original_id for sub in existing}
    replacements = {sub.substitution_id for sub in existing}
    if (
        original.pk in deleted
        or replacement.pk in deleted
        or original.pk in replacements
        or any(sub.original_id == original.pk and sub.substitution_id == replacement.pk for sub in existing)
    ):
        raise ValidationError('The identification conflicts with the existing synthesis table.')

    argument_schemas = {
        argument.argument.result_id
        for argument in operation.getQ_arguments().select_related('argument')
        if argument.argument.result_id is not None
    }
    if original.schema_id not in argument_schemas or replacement.schema_id not in argument_schemas:
        raise ValidationError('The identification does not belong to the arguments of the synthesis.')

    merged = [
        {'original': sub.original, 'substitution': sub.substitution}
        for sub in existing
    ]
    merged.append({'original': original, 'substitution': replacement})
    PropagationFacade().get_oss(oss.pk).set_substitutions(operation.pk, merged)
    oss.save(update_fields=['time_update'])
    mark_schema(oss.pk)
    if operation.result_id is not None:
        mark_schema(operation.result_id)


def _lock_item(item: LibraryItem) -> None:
    LibraryItem.objects.filter(pk=item.pk).update(time_update=F('time_update'))
    item.refresh_from_db()
