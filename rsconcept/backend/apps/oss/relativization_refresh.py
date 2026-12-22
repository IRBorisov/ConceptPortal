''' Apply the difference between a fresh projection and its managed result rows. '''
from rest_framework.exceptions import ValidationError

from apps.library.models import LibraryItem
from apps.rsform.models import DELETED_ALIAS, Attribution, Constituenta, CstType, RSFormCached
from apps.rsform.models.api_RSLanguage import get_type_prefix
from apps.rsform.relativization import (
    EDITABLE_TEXT_FIELDS, TEXT_FIELDS, calculate_projection, require_valid_projection, run_relativization,
)
from apps.rsform.utils import extract_globals, replace_entities, replace_globals

from .models.PropagationFacade import PropagationFacade
from .models.Relativization import Relativization, RelativizationRow
from .propagation_state import mark_schema, order_requested
from .relativization import correspondence, correspondence_key, store_correspondence
from .relativization_order import apply_projection_order

Match = tuple[dict, RelativizationRow | None, dict, Constituenta | None]
MUTABLE_FIELDS = (
    'crucial', 'definition_formal', 'typification_manual', 'value_is_property', *EDITABLE_TEXT_FIELDS,
)


def refresh_projection(
    relativization: Relativization, parameters: dict | None = None, projection: dict | None = None,
) -> None:
    ''' Recalculate one projection, retaining own rows and durable correspondence. '''
    operation = relativization.operation
    requested = parameters if parameters is not None else relativization.parameters
    if not requested or not operation.result_id:
        return
    source = Constituenta.objects.filter(schema_id=relativization.source_id)
    target = source.filter(pk=requested['target'], cst_type__in=['basic', 'structure']).first()
    if not target:
        raise ValidationError({
            'target': 'Reconfigure the relativization before deleting its target or changing its type.',
        })
    excluded = set(source.filter(pk__in=requested['excluded'], cst_type__in=['basic', 'constant', 'structure'])
                   .values_list('pk', flat=True))
    params = requested | {'excluded': [pk for pk in requested['excluded'] if pk in excluded]}
    if projection is None:
        projection = calculate_projection(relativization.source_id, params)
    require_valid_projection(projection)
    result = LibraryItem.objects.get(pk=operation.result_id)
    previous = relativization.parameters
    same_scope = (previous.get('target') == params['target']
                  and set(previous.get('excluded', [])) == set(requested['excluded']))
    attributes, changed = _apply_projection(result, projection, relativization, same_scope=same_scope)
    source_item = relativization.source
    passport = {
        'source': {'id': source_item.pk, 'alias': source_item.alias, 'title': source_item.title},
        'target': {'alias': target.alias, 'term': target.term_resolved},
        'excluded': [{'alias': item.alias, 'term': item.term_resolved}
                     for item in source.filter(pk__in=params['excluded']).order_by('order')],
    }
    if (params, attributes, passport) != (
        relativization.parameters, relativization.attribution, relativization.passport,
    ):
        relativization.parameters = params
        relativization.attribution = attributes
        relativization.passport = passport
        relativization.save(update_fields=['parameters', 'attribution', 'passport'])
    if changed:
        result.save(update_fields=['time_update'])
        mark_schema(result.pk, reordered=order_requested(relativization.source_id))


def _allocate_aliases(rows: list[Match], used: set[str]) -> dict[str, str]:
    aliases: dict[str, str] = {}
    counters: dict[str, int] = {}
    for _, _, item, current in rows:
        alias = item['alias']
        if current and current.cst_type == item['cst_type']:
            alias = current.alias
        elif alias in used:
            prefix = get_type_prefix(item['cst_type'])
            index = counters.get(prefix, 1)
            while f'{prefix}{index}' in used:
                index += 1
            alias = f'{prefix}{index}'
            counters[prefix] = index + 1
        aliases[item['alias']] = alias
        used.add(alias)
    return aliases


def _mapped_row(item: dict, aliases: dict[str, str]) -> dict:
    return item | {
        'alias': aliases[item['alias']],
        'definition_formal': replace_globals(item['definition_formal'], aliases),
        'typification_manual': replace_globals(item['typification_manual'], aliases),
        **{name: replace_entities(item[name], aliases) for name in TEXT_FIELDS},
    }


def match_projection(
    projection: dict, previous: list[RelativizationRow], by_id: dict[int, Constituenta],
    *, same_scope: bool = True,
) -> list[Match]:
    ''' Match draft rows to existing rows by stable provenance. '''
    known = {correspondence_key(row.origin_id, row.role): row for row in previous}
    items = {item['id']: item for item in projection['items']}
    matches = []
    for proposal in projection['proposals']:
        old = known.get(correspondence_key(proposal['origin'], proposal['role']))
        # Older calculators left an untyped structure untransformed. Restore its
        # relation in place, but never reuse a deliberately excluded structure.
        if not old and same_scope and proposal['role'] == 'relation':
            candidate = known.get((proposal['origin'], 'main'))
            if candidate and candidate.role == 'preserved' and candidate.result_id in by_id:
                if by_id[candidate.result_id].cst_type == CstType.STRUCTURED:
                    old = candidate
        current = by_id.get(old.result_id) if old else None
        matches.append((proposal, old, items[proposal['id']], current))
    return matches


def _prepare_updates(
    rows: list[Match], aliases: dict[str, str], renamed: dict[str, str],
) -> tuple[list[tuple[dict, Constituenta | None, dict]], list[RelativizationRow]]:
    updates = []
    changed_rows = []
    for proposal, old, item, current in rows:
        mapped = _mapped_row(item, aliases)
        if old and current:
            # Manually inflected forms belong to the term that the editor saw.
            renamed_term = 'term_raw' not in old.text_overrides and mapped['term_raw'] != current.term_raw
            clear_forms = renamed_term and 'term_forms' in old.text_overrides
            if clear_forms:
                old.text_overrides.remove('term_forms')
            if clear_forms or old.role != proposal['role']:
                old.role = proposal['role']
                changed_rows.append(old)
            for name in old.text_overrides:
                mapped[name] = getattr(current, name)
            if 'convention' in old.text_overrides:
                mapped['convention'] = replace_entities(mapped['convention'], renamed)
        updates.append((proposal, current, mapped))
    return updates, changed_rows


def _formal_rows(schema: RSFormCached) -> list[dict]:
    fields = ('id', 'alias', 'cst_type', 'definition_formal', 'typification_manual', 'value_is_property')
    return [{field: getattr(row, field) for field in fields} for row in schema.cache.constituents]


def _apply_projection(
    result: LibraryItem, projection: dict, relativization: Relativization, *, same_scope: bool,
) -> tuple[list[list[int]], bool]:
    propagation = PropagationFacade()
    schema = propagation.get_schema(result.pk)
    schema.cache.ensure_loaded_terms()
    known = schema.cache.by_id
    previous = list(relativization.rows.all())
    rows = match_projection(projection, previous, known, same_scope=same_scope)
    # A renamed term may now need a context argument. Only the editor can choose it.
    changed_signatures = {
        current.alias for _, _, item, current in rows
        if current and {current.cst_type, item['cst_type']} == {CstType.TERM, CstType.FUNCTION}
    }
    managed = {row.result_id for row in previous}
    local = [
        row.pk for row in known.values()
        if changed_signatures and row.pk not in managed
        and changed_signatures.intersection(extract_globals(row.definition_formal))
    ]
    before = _formal_rows(schema) if local else []
    retained = {current.pk for _, _, _, current in rows if current}
    # An unreadable domain can temporarily hide its constraint and the only use
    # of the accessor. Deleting either would also destroy downstream references.
    unresolved = set(projection.get('unresolvedDomains', [])) if same_scope else set()
    placeholders = [
        row.result_id for row in previous if row.result_id in known and row.result_id not in retained
        and ((row.role in ('domain', 'sharedDomain') and row.origin_id in unresolved)
             or (row.role == 'accessor' and unresolved))
    ]
    retained.update(placeholders)
    removed = [row.result_id for row in previous if row.result_id in known and row.result_id not in retained]
    aliases = _allocate_aliases(rows, set(schema.cache.by_alias))
    renamed = {
        current.alias: aliases[item['alias']] for _, _, item, current in rows
        if current and current.alias != aliases[item['alias']]
    }
    if removed:
        propagation.before_delete_cst(result.pk, removed)
        schema.delete_cst(removed)
    if renamed:
        schema.apply_mapping(renamed, change_aliases=True)

    updates, changed_rows = _prepare_updates(rows, aliases, renamed)

    # Remove stale inputs before checking the order of the refreshed definitions.
    placeholder_changed = False
    for pk in placeholders:
        if known[pk].definition_formal != DELETED_ALIAS:
            data = {'definition_formal': DELETED_ALIAS}
            old_data = schema.update_cst(pk, data)
            propagation.after_update_cst(schema.pk, pk, data, old_data)
            placeholder_changed = True
    changed_shape = bool(removed or renamed)
    current_ids, changed = _write_updates(schema, updates, propagation, changed_shape, relativization.source_id)
    if local:
        check = {'before': before, 'after': _formal_rows(schema), 'local': local}
        broken = run_relativization(relativization.source_id, check, 'projection')
        if broken:
            names = ', '.join(known[pk].alias for pk in broken)
            raise ValidationError({'projection': f'Adjust local formulas before changing context dependence: {names}.'})
    new_rows = []
    for proposal, old, _, current in rows:
        if old is None or current is None:
            new_rows.append(correspondence(proposal, current_ids[proposal['id']], relativization.pk))
    store_correspondence(relativization.operation_id, new_rows)
    RelativizationRow.objects.bulk_update(changed_rows, ['role', 'text_overrides'])
    attributes = [
        [current_ids[row['container']], current_ids[row['attribute']]] for row in projection['attribution']
    ]
    changed = _apply_attributions(result.pk, relativization.attribution, attributes, propagation) or changed
    return attributes, changed or changed_shape or placeholder_changed


def _write_updates(
    schema: RSFormCached, updates: list[tuple[dict, Constituenta | None, dict]], propagation: PropagationFacade,
    changed_shape: bool, source_id: int,
) -> tuple[dict[int, int], bool]:
    created: list[Constituenta] = []
    existing: list[tuple[Constituenta, dict]] = []
    current_ids = {}
    for proposal, current, item in updates:
        if current is None:
            current = Constituenta.objects.create(
                schema_id=schema.pk, order=len(schema.cache.constituents) + len(created),
                **{name: item[name] for name in ('alias', 'cst_type', *MUTABLE_FIELDS)}
            )
            created.append(current)
        else:
            existing.append((current, item))
        current_ids[proposal['id']] = current.pk

    schema.cache.insert_multi(created)
    changes: list[tuple[int, CstType | None, dict, dict]] = []
    for current, item in existing:
        new_type = None
        if current.cst_type != item['cst_type']:
            new_type = CstType(item['cst_type'])
            current.cst_type = new_type
            current.save(update_fields=['cst_type'])
        modifications = {name: item[name] for name in MUTABLE_FIELDS if getattr(current, name) != item[name]}
        if 'term_raw' in modifications:
            # Updating a term without forms clears them in RSFormCached.
            modifications['term_forms'] = item['term_forms']
        if modifications or new_type is not None:
            old_data = schema.update_cst(current.pk, modifications) if modifications else {}
            changes.append((current.pk, new_type, modifications, old_data))

    # Check the final expressions, including local references rewritten by alias changes.
    projected = [(proposal, current_ids[proposal['id']]) for proposal, _, _ in updates]
    order_changed = apply_projection_order(schema, source_id, projected, {row.pk for row in created})
    if created or changed_shape:
        schema.resolve_all_text()
    created.sort(key=lambda row: row.order)
    propagation.after_create_cst(created)
    for cst_id, new_type, modifications, old_data in changes:
        if new_type is not None:
            propagation.after_change_cst_type(schema.pk, cst_id, new_type)
        if modifications:
            propagation.after_update_cst(schema.pk, cst_id, modifications, old_data)
    return current_ids, bool(created or changes or order_changed)


def _apply_attributions(source_id: int, old_pairs: list[list[int]], pairs: list[list[int]],
                        propagation: PropagationFacade) -> bool:
    old = {tuple(pair) for pair in old_pairs}
    new = {tuple(pair) for pair in pairs}
    changed = False
    for container, attribute in sorted(old - new):
        row = Attribution.objects.filter(container_id=container, attribute_id=attribute).first()
        if row:
            propagation.before_delete_attribution(source_id, [row])
            row.delete()
            changed = True
    created = []
    for container, attribute in sorted(new - old):
        row, added = Attribution.objects.get_or_create(container_id=container, attribute_id=attribute)
        if added:
            created.append(row)
    if created:
        propagation.after_create_attribution(source_id, created)
    return changed or bool(created)
