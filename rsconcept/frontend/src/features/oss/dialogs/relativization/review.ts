import { applyEntityReferenceMapping } from '@rsconcept/domain/cctext/language-api';

import { type RelativizationDraftDTO } from '../../backend/types';

type Proposal = RelativizationDraftDTO['proposals'][number];
export type TextField = keyof Proposal['before'];
export const textFields: TextField[] = ['term_raw', 'definition_raw', 'convention'];

export interface ReviewRow {
  proposal: Proposal;
  item: RelativizationDraftDTO['items'][number];
  fields: Proposal['before'];
  requiresReview: boolean;
  visited: boolean;
  expanded?: boolean;
  clarified: boolean;
  conflicts: TextField[];
  persisted?: Partial<Proposal['before']>;
  previous?: Partial<Proposal['before']>;
}

// Match correspondence_key in apps/oss/relativization.py. Generated rows keep their own roles.
const mainRoles = new Set<Proposal['role']>(['preserved', 'computed', 'callable', 'condition']);

export function matchKey(row: Proposal) {
  return [row.origin, mainRoles.has(row.role) ? 'main' : row.role].join('/');
}

export function prepareReview(draft: RelativizationDraftDTO, previous: ReviewRow[]): ReviewRow[] {
  const oldRows = new Map(previous.map(row => [matchKey(row.proposal), row]));
  const items = new Map(draft.items.map(item => [item.id, item]));
  const prior = new Map(draft.prior.map(row => [row.id, row]));
  const mapping: Record<string, string> = {};
  for (const proposal of draft.proposals) {
    const old = oldRows.get(matchKey(proposal));
    if (old) mapping[old.item.alias] = items.get(proposal.id)!.alias;
  }
  return draft.proposals.map(proposal => {
    const item = items.get(proposal.id)!;
    const old = oldRows.get(matchKey(proposal));
    const persisted = prior.get(proposal.id);
    const conflicts: TextField[] = [];
    const fields = { term_raw: item.term_raw, definition_raw: item.definition_raw, convention: item.convention };
    const sameProposal = old?.proposal.signature === proposal.signature;
    for (const field of textFields) {
      const confirmed = persisted?.fields[field];
      const remap = (value: string) => applyEntityReferenceMapping(value, mapping);
      const local = old && remap(old.fields[field]);
      const saved = old?.persisted?.[field];
      const edited = old && local !== remap(saved ?? old.item[field]);
      if (confirmed !== undefined) fields[field] = confirmed;
      if (edited && local !== undefined) fields[field] = local;
      const concurrent = old && (saved === undefined ? confirmed !== undefined : remap(saved) !== confirmed);
      if (
        old?.conflicts.includes(field) ||
        (edited && (!sameProposal || concurrent) && fields[field] !== (confirmed ?? item[field])) ||
        ((!sameProposal || concurrent) &&
          !edited &&
          confirmed !== undefined &&
          !persisted?.stillCurrent &&
          confirmed !== item[field])
      )
        conflicts.push(field);
    }
    const unchanged =
      sameProposal &&
      !conflicts.length &&
      textFields.every(field => old && applyEntityReferenceMapping(old.fields[field], mapping) === fields[field]);
    return {
      proposal,
      item,
      fields,
      conflicts,
      persisted: persisted?.fields,
      previous: persisted?.suggested,
      requiresReview:
        proposal.inKernel || (!!persisted && !persisted.stillCurrent && Object.keys(persisted.fields).length > 0),
      visited: old ? unchanged && old.visited : (persisted?.stillCurrent ?? false),
      clarified: old ? unchanged && old.clarified : (persisted?.stillCurrent ?? false)
    };
  });
}

export function isReviewed(row: ReviewRow) {
  const { proposal } = row;
  if (!proposal.inKernel) return row.visited && row.conflicts.length === 0;
  if (
    (proposal.basis || (row.item.cst_type === 'function' && proposal.changed)) &&
    (!row.fields.term_raw.trim() || !row.fields.definition_raw.trim())
  )
    return false;
  return (
    row.visited &&
    row.conflicts.length === 0 &&
    (!(proposal.ambiguous.length || proposal.missing.length || proposal.evidence?.reason) || row.clarified) &&
    proposal.missing.every(field => !!row.fields[field].trim())
  );
}
