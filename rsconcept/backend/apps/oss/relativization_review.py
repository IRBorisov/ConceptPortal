''' Bind review decisions to the projected values and their persistent source identities. '''
import json
import re
from hashlib import sha256

from rest_framework.exceptions import ValidationError

from apps.library.models import LibraryItem
from apps.rsform.relativization import TEXT_FIELDS, require_valid_projection
from apps.rsform.utils import replace_entities
from shared.concurrency import Conflict

from .models.Relativization import Relativization
from .relativization import correspondence_key


def digest(value) -> str:
    ''' Stable revision independent of JSON key ordering. '''
    return sha256(json.dumps(value, sort_keys=True).encode()).hexdigest()


def _normalized_expression(expression: str, signatures: dict, identities: dict) -> str:
    locals_: dict[str, int] = {}

    def normalize(match):
        name = match.group()
        if name in identities:
            return signatures.get(name, identities[name])
        if name[0].islower() and len(name.rstrip('0123456789')) == 1:
            return f"#{locals_.setdefault(name, len(locals_))}"
        return name
    return re.sub(r'[^\W\d_]\w*', normalize, expression).replace(' ', '')


def sign_proposals(draft: dict, params: dict) -> None:
    ''' Hash dependency-ordered meanings, ignoring numbering and bound variable spelling. '''
    items = {item['id']: item for item in draft['items']}
    identities = {items[row['id']]['alias']: f"{row['origin']}/{row['role']}" for row in draft['proposals']}
    sources = {row['sourceAlias']: str(row['origin']) for row in draft['proposals'] if row['sourceAlias']}
    signatures: dict[str, str] = {}
    for row in draft['proposals']:
        item = items[row['id']]
        expression = _normalized_expression(item['definition_formal'], signatures, identities)
        component = row.get('component')
        path = [sources.get(component['source']), component['scope'], component['path']] if component else None
        context = [] if row['role'] == 'preserved' else [params['context_name'], params['target'], params['locale']]
        signature = digest([identities[item['alias']], context, expression, path, row['inKernel'],
                            [replace_entities(row['before'][name], sources) for name in TEXT_FIELDS],
                            [replace_entities(item[name], identities) for name in TEXT_FIELDS], item['term_forms']])
        row['signature'] = signatures[item['alias']] = signature


def prepare_review(draft: dict, source: LibraryItem, params: dict, existing: Relativization | None) -> None:
    ''' Compare previously confirmed texts after mapping persistent result identities into draft aliases. '''
    sign_proposals(draft, params)
    known = {
        correspondence_key(row.origin_id, row.role): row
        for row in existing.rows.select_related('result') if row.origin_id or row.role == 'accessor'
    } if existing else {}
    items = {item['id']: item for item in draft['items']}
    matched = {p['id']: known.get(correspondence_key(p['origin'], p['role'])) for p in draft['proposals']}
    aliases = {row.result.alias: items[key]['alias'] for key, row in matched.items() if row}
    retained = {row.pk for row in matched.values() if row}
    draft['unmatched'] = list(existing.unmatched) if existing else []
    for row in known.values():
        if row.pk not in retained and row.text_overrides:
            draft['unmatched'].append({name: getattr(row.result, name) for name in TEXT_FIELDS})
    prior = []
    for proposal in draft['proposals']:
        key = proposal['id']
        old = matched[key]
        if not old:
            continue
        current = old.review.get('signature') == proposal['signature'] and old.review.get('visited', False)
        fields = {field: replace_entities(getattr(old.result, field), aliases)
                  for field in TEXT_FIELDS if field in old.text_overrides}
        prior.append({'id': key, 'fields': fields, 'stillCurrent': current,
                      'suggested': old.review.get('suggested', {})})
        if not current or fields:
            proposal['changed'] = True
    draft['prior'] = prior
    draft['revision'] = digest([
        source.pk, source.time_update.isoformat(), params, draft, existing.pk if existing else None,
    ])


def review_state(proposal: dict, item: dict, visited: bool) -> dict:
    ''' Keep the automatic proposal separate from editor overrides. '''
    return {'suggested': {field: item[field] for field in TEXT_FIELDS},
            'signature': proposal['signature'], 'visited': visited}


def confirm(draft: dict, data: dict) -> None:
    ''' Validate the exact snapshot before applying any user-supplied text. '''
    if draft['revision'] != data['revision']:
        raise Conflict(detail='The projection changed during review.')
    require_valid_projection(draft)
    if draft['unmatched'] and not data['acknowledged']:
        raise ValidationError({'edits': 'Review unmatched texts.'})
    proposals = {row['id']: row for row in draft['proposals']}
    items = {item['id']: item for item in draft['items']}
    reviewed = set(data['reviewed'])
    edits = {row['id']: row for row in data['edits']}
    if (reviewed.difference(proposals) or edits.keys() - proposals.keys()
            or len(edits) != len(data['edits']) or len(reviewed) != len(data['reviewed'])):
        raise ValidationError({'reviewed': 'Unknown or duplicate draft rows.'})
    prior = {row['id']: row for row in draft['prior']}
    for key, proposal in proposals.items():
        item = items[key]
        old = prior.get(key, {})
        required = proposal['inKernel'] and proposal['changed']
        if proposal['inKernel'] and key not in reviewed:
            raise ValidationError({'reviewed': 'Review all new and changed kernel texts.'})
        edit = edits.get(key, {})
        uncertain = proposal['ambiguous'] or proposal['missing'] or proposal.get('evidence', {}).get('reason')
        if required and uncertain and not edit.get('clarified'):
            raise ValidationError({'edits': 'Resolve the required text clarifications.'})
        if old.get('fields') and not old['stillCurrent'] and (not edit or key not in reviewed):
            raise ValidationError({'edits': 'Resolve outstanding manual edits.'})
        proposal['review'] = review_state(proposal, item, key in reviewed)
        overrides = []
        for field in TEXT_FIELDS:
            value = edit.get(field, old.get('fields', {}).get(field, item[field]))
            if value != item[field]:
                overrides.append(field)
                if field == 'term_raw':
                    item['term_forms'] = []
                item[field] = value
        proposal['overrides'] = overrides
        mandatory = proposal['role'] in {'uniqueness', 'domain', 'sharedDomain'} or (
            required and item['cst_type'] == 'function')
        if mandatory and (not item['term_raw'].strip() or not item['definition_raw'].strip()):
            raise ValidationError({'edits': 'Provide a name and a definition.'})
        if required and any(not item[name].strip() for name in proposal['missing']):
            raise ValidationError({'edits': 'Fill the required text fields.'})
