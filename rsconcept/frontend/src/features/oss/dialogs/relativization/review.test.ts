import { describe, expect, it } from 'vitest';

import { type RelativizationDraftDTO } from '../../backend/types';

import { isReviewed, prepareReview } from './review';

function draft(signature: string, name: string, saved?: string): RelativizationDraftDTO {
  const before = { term_raw: 'Old', definition_raw: 'Compute', convention: '' };
  return {
    revision: signature,
    attribution: [],
    unmatched: [],
    items: [
      {
        id: 1,
        alias: 'F1',
        cst_type: 'function',
        definition_formal: '[c∈S1] card(c)',
        crucial: false,
        value_is_property: false,
        typification_manual: '',
        term_forms: [],
        term_resolved: '',
        definition_resolved: '',
        ...before,
        term_raw: name
      }
    ],
    proposals: [
      {
        id: 1,
        origin: 17,
        role: 'computed',
        signature,
        component: null,
        coordinates: [],
        missing: [],
        ambiguous: [],
        before,
        sourceAlias: 'D1',
        beforeType: 'Z',
        afterType: '[ℬ(X1)]→Z',
        inKernel: true,
        changed: true,
        formalInvalid: false
      }
    ],
    prior: saved ? [{ id: 1, fields: { term_raw: saved }, suggested: before, stillCurrent: signature === 'first' }] : []
  };
}

describe('reviewing regenerated text', () => {
  it.each(['Mine', 'New', 'Third'])('retains the chosen wording %s across another identical preview', chosen => {
    const [first] = prepareReview(draft('first', 'Old', 'Confirmed'), []);
    expect(isReviewed(first)).toBe(true);
    first.fields.term_raw = 'Mine';
    const next = draft('second', 'New', 'Confirmed');
    const [conflict] = prepareReview(next, [first]);
    expect(conflict.conflicts).toEqual(['term_raw']);
    expect(conflict.fields.term_raw).toBe('Mine');
    expect(isReviewed(conflict)).toBe(false);
    expect(prepareReview(next, [conflict])[0].conflicts).toEqual(['term_raw']);
    const resolved = { ...conflict, conflicts: [], visited: true, fields: { ...conflict.fields, term_raw: chosen } };
    const [again] = prepareReview(next, [resolved]);
    expect(again.fields.term_raw).toBe(chosen);
    expect(isReviewed(again)).toBe(true);
  });
  it('requires resolving saved edits outside the kernel without demanding optional fields', () => {
    const next = draft('second', 'New', 'Confirmed');
    next.proposals[0].inKernel = false;
    next.proposals[0].ambiguous = ['X1'];
    const [row] = prepareReview(next, []);
    expect(row.requiresReview).toBe(true);
    row.visited = true;
    expect(isReviewed(row)).toBe(false);
    row.conflicts = [];
    row.fields.definition_raw = '';
    expect(isReviewed(row)).toBe(true);
    next.prior = [];
    expect(prepareReview(next, [row])[0].requiresReview).toBe(false);
  });
  it('remaps a manual reference before another term reuses the old function alias', () => {
    const first = draft('first', 'Size');
    first.items.push({ ...first.items[0], id: 2, alias: 'F2' });
    first.proposals.push({ ...first.proposals[0], id: 2, origin: 18, sourceAlias: 'D2' });
    const previous = prepareReview(first, []);
    previous[0].fields.term_raw = 'Custom size';
    previous[1].fields.definition_raw = 'See @{F1|sing,nomn}';

    const next = structuredClone(first);
    next.items[0].alias = 'D1';
    next.items[0].cst_type = 'term';
    next.items[1].alias = 'F1';
    next.proposals[0].role = 'preserved';
    next.proposals[0].signature = 'second';
    next.proposals[1].signature = 'updated';
    const [size, dependent] = prepareReview(next, previous);
    expect(size.fields.term_raw).toBe('Custom size');
    expect(size.conflicts).toEqual(['term_raw']);
    expect(dependent.fields.definition_raw).toBe('See @{D1|sing,nomn}');
    expect(dependent.conflicts).toEqual(['definition_raw']);
  });
  it('does not approve an equal-typed replacement path', () => {
    const [first] = prepareReview(draft('first', 'Old', 'Confirmed'), []);
    const [changed] = prepareReview(draft('differentPath', 'Old', 'Confirmed'), [first]);
    expect(changed.conflicts).toEqual(['term_raw']);
    expect(changed.visited).toBe(false);
  });
});
