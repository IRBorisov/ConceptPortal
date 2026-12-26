''' Library context search across item and nested text fields. '''
import dataclasses
from functools import partial
from typing import Iterable, Optional, cast

from django.db import connection
from django.db.models import Q, QuerySet

from apps.library.models import AccessPolicy, LibraryItem, LibraryItemType, LocationHead
from apps.oss.models import Block, Operation
from apps.rsform.models import Constituenta
from apps.rsmodel.models import ConstituentData, RSModel
from apps.users.models import User
from shared.permissions import unreadable_derived_schema_ids

ALL_CONTEXT_FIELDS = frozenset({
    'alias',
    'title',
    'description',
    'term',
    'definition_formal',
    'definition_text',
    'convention',
    'operation',
    'block',
})


def get_accessible_items_queryset(user, *, all_items: bool = False) -> QuerySet[LibraryItem]:
    ''' Items visible to *user* (or all items for staff admin mode).

    Editor listings exclude ``PRIVATE`` items — same rule as ``can_read_library_item``.
    '''
    if all_items:
        return LibraryItem.objects.all()
    common_location = Q(location__startswith=LocationHead.COMMON) | Q(location__startswith=LocationHead.LIBRARY)
    is_public = Q(access_policy=AccessPolicy.PUBLIC)
    visible_items = LibraryItem.objects.exclude(pk__in=unreadable_derived_schema_ids(user))
    if user.is_anonymous:
        return visible_items.filter(is_public, common_location)
    user = cast(User, user)
    return visible_items.filter(
        (is_public & common_location) |
        Q(owner=user) |
        (Q(editor__editor=user) & ~Q(access_policy=AccessPolicy.PRIVATE))
    ).distinct()


@dataclasses.dataclass
class ContextSearchDetails:
    ''' Additional match data used by the library UI. '''
    snippets: dict[int, str] = dataclasses.field(default_factory=dict)
    hidden_oss_schema_ids: list[int] = dataclasses.field(default_factory=list)


# pylint: disable=too-many-arguments
def search_library_context(
    user,
    query: str,
    *,
    fields: Optional[Iterable[str]] = None,
    all_items: bool = False,
    location: Optional[str] = None,
    subfolders: bool = False,
    item_type: Optional[str] = None,
    details: ContextSearchDetails | None = None,
) -> list[int]:
    ''' Return library item ids whose nested text matches *query*. '''
    normalized_query = query.strip()
    if not normalized_query:
        return []

    active_fields = _normalize_fields(fields)
    if not active_fields:
        return []

    library = get_accessible_items_queryset(user, all_items=all_items)
    accessible = _apply_search_filters(
        library,
        location=location,
        subfolders=subfolders,
        item_type=item_type,
    )
    matching_ids: set[int] = set()
    snippets = details.snippets if details is not None else None
    collect = partial(_collect_matching_ids, snippets=snippets)

    item_text_fields = _library_item_text_fields(active_fields)
    if item_text_fields:
        matching_ids.update(
            collect(accessible, item_text_fields, normalized_query, 'pk')
        )

    accessible_ids = list(accessible.values_list('pk', flat=True))
    if not accessible_ids:
        return sorted(matching_ids)

    cst_text_fields = _constituenta_text_fields(active_fields)
    if cst_text_fields:
        rsform_ids = accessible.filter(item_type=LibraryItemType.RSFORM).values_list('pk', flat=True)
        matched_schema_ids = collect(
            Constituenta.objects.filter(schema_id__in=rsform_ids),
            cst_text_fields,
            normalized_query,
            'schema_id'
        )
        matching_ids.update(matched_schema_ids)

        # Only propagate constituent hits from schemas the caller could search directly.
        linked = RSModel.objects.filter(model_id__in=accessible_ids, schema_id__in=matched_schema_ids)
        for model_id, schema_id in linked.values_list('model_id', 'schema_id'):
            matching_ids.add(model_id)
            if snippets is not None and schema_id in snippets:
                snippets.setdefault(model_id, snippets[schema_id])

        if 'definition_text' in active_fields:
            matching_ids.update(
                collect(
                    ConstituentData.objects.filter(model_id__in=accessible_ids),
                    ['type'],
                    normalized_query,
                    'model_id'
                )
            )

    oss_ids = accessible.filter(item_type=LibraryItemType.OPERATION_SCHEMA).values_list('pk', flat=True)
    if 'operation' in active_fields:
        matching_ids.update(
            collect(
                Operation.objects.filter(oss_id__in=oss_ids),
                ['alias', 'title', 'description'],
                normalized_query,
                'oss_id'
            )
        )
    if 'block' in active_fields:
        matching_ids.update(
            collect(
                Block.objects.filter(oss_id__in=oss_ids),
                ['title', 'description'],
                normalized_query,
                'oss_id'
            )
        )

    if details is not None and matching_ids:
        # Search filters apply to the schema. Its OSS only needs to be accessible.
        details.hidden_oss_schema_ids = list(
            LibraryItem.objects.filter(
                pk__in=matching_ids, item_type=LibraryItemType.RSFORM, visible=False,
                producer__oss__in=library,
            ).values_list('pk', flat=True).distinct()
        )
    return sorted(matching_ids)


def get_accessible_library_items_by_ids(user, ids: list[int]) -> list[LibraryItem]:
    ''' Return accessible library items for *ids*, preserving request order. '''
    if not ids:
        return []
    accessible = get_accessible_items_queryset(user).filter(pk__in=ids)
    items_by_id = {item.pk: item for item in accessible}
    return [items_by_id[pk] for pk in ids if pk in items_by_id]


def _apply_search_filters(
    queryset: QuerySet[LibraryItem],
    *,
    location: Optional[str] = None,
    subfolders: bool = False,
    item_type: Optional[str] = None,
) -> QuerySet[LibraryItem]:
    if item_type:
        queryset = queryset.filter(item_type=item_type)
    if location:
        if subfolders:
            queryset = queryset.filter(
                Q(location=location) | Q(location__startswith=f'{location}/')
            )
        else:
            queryset = queryset.filter(location=location)
    return queryset


def _normalize_fields(fields: Optional[Iterable[str]]) -> set[str]:
    if not fields:
        return set(ALL_CONTEXT_FIELDS)
    return {field for field in fields if field in ALL_CONTEXT_FIELDS}


def _uses_python_casefold() -> bool:
    ''' SQLite upper()/lower() do not fold non-ASCII text reliably. '''
    return connection.vendor == 'sqlite'


def _excerpt(text: str, index: int) -> str:
    ''' Keep the first match in view and bound the amount of text sent per item. '''
    # Some characters (e.g. ß) expand during case folding. Map back to a source offset.
    if len(text[:index].casefold()) != index:
        offset = 0
        for position, char in enumerate(text):
            offset += len(char.casefold())
            if offset > index:
                index = position
                break
    start = max(0, index - 64)
    end = start + 240
    return ('…' if start else '') + text[start:end] + ('…' if end < len(text) else '')


def _collect_matching_ids(
    queryset, text_fields: list[str], query: str, id_field: str, *, snippets: dict[int, str] | None
) -> set[int]:
    python_filter = _uses_python_casefold()
    if not python_filter:
        condition = Q()
        for field in text_fields:
            condition |= Q(**{f'{field}__icontains': query})
        queryset = queryset.filter(condition)
        if snippets is None:
            return set(queryset.values_list(id_field, flat=True))
        # PostgreSQL can discard subsequent hits before transferring potentially large text.
        if connection.vendor == 'postgresql':
            queryset = queryset.order_by(id_field, 'pk').distinct(id_field)

    needle = query.casefold()
    result: set[int] = set()
    for item_id, *values in queryset.values_list(id_field, *text_fields).iterator():
        if item_id in result:
            continue
        if not python_filter:
            result.add(item_id)
        for text in values:
            index = (text or '').casefold().find(needle)
            if index >= 0:
                result.add(item_id)
                if snippets is not None and item_id not in snippets:
                    snippets[item_id] = _excerpt(text, index)
                break
    return result


def _library_item_text_fields(active_fields: set[str]) -> list[str]:
    fields: list[str] = []
    if 'alias' in active_fields:
        fields.append('alias')
    if 'title' in active_fields:
        fields.append('title')
    if 'description' in active_fields:
        fields.append('description')
    return fields


CONTEXT_SEARCH_PARAMS = ('q', 'search_fields', 'admin', 'location', 'subfolders', 'item_type')


def context_search_query(params) -> dict:
    ''' Query-param subset accepted by context search. '''
    return {key: params[key] for key in CONTEXT_SEARCH_PARAMS if key in params}


def ids_for_context_search(user, validated: dict, *, details: ContextSearchDetails | None = None) -> list[int]:
    ''' Run context search. Admin mode is ignored unless the user is staff. '''
    admin = bool(validated.get('admin', False))
    if admin and not (getattr(user, 'is_authenticated', False) and user.is_staff):
        admin = False
    return search_library_context(
        user,
        validated.get('q', ''),
        fields=validated.get('search_fields'),
        all_items=admin,
        details=details,
        location=validated.get('location'),
        subfolders=validated.get('subfolders', False),
        item_type=validated.get('item_type'),
    )


def _constituenta_text_fields(active_fields: set[str]) -> list[str]:
    fields: list[str] = []
    if 'alias' in active_fields:
        fields.append('alias')
    if 'term' in active_fields:
        fields.extend(['term_resolved', 'term_raw'])
    if 'definition_formal' in active_fields:
        fields.extend(['definition_formal', 'typification_manual'])
    if 'definition_text' in active_fields:
        fields.extend(['definition_resolved', 'definition_raw'])
    if 'convention' in active_fields:
        fields.append('convention')
    return fields
