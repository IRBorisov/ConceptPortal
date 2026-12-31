import { describe, expect, it } from 'vitest';

import { CstType } from '@rsconcept/domain/library';

import fixture from '../../../sandbox/models/starter-bundles/starter-bundle.ru.json';
import { loadRSForm } from '../../backend/rsform-loader';
import { schemaRSForm } from '../../backend/types';

import { analyzeAnswers, type Answers, independentAnswers, profileCount, properties } from './answers';
import { buildRelation, initialPair, previewAxioms, rolesFor, rolesInComponent } from './relation';

const free: Answers = Object.fromEntries(properties.map(q => [q.index, 'free']));
function schema() {
  const data = schemaRSForm.parse(fixture.schema);
  data.items = data.items.slice(0, 9);
  return data;
}

describe('Link disconnected components', () => {
  it('ignores isolated expressions outside the formal components reported by the portal', () => {
    const dto = schema();
    dto.items.push({ ...dto.items.find(c => c.alias === 'D1')!, alias: 'D4', id: 500001, definition_formal: '{1}' });
    const s = loadRSForm(dto);
    expect(s.cstByAlias.get('D4')!.analysis.success).toBe(true);
    expect(rolesFor(s).some(r => r.item.alias === 'D4')).toBe(false);
  });
  it('keeps each selector in its own component and honors the selected roles', () => {
    const dto = schema();
    dto.items.push({ ...dto.items.find(c => c.alias === 'X2')!, alias: 'X3', id: 500001 });
    const s = loadRSForm(dto);
    const roles = rolesFor(s);
    const [x1, x2, x3, d1] = ['X1', 'X2', 'X3', 'D1'].map(alias => s.cstByAlias.get(alias)!.id);
    expect(initialPair(roles, [])).toEqual([x1, x2]);
    expect(initialPair(roles, [d1])).toEqual([d1, x2]);
    expect(initialPair(roles, [x2])).toEqual([x2, x1]);
    expect(initialPair(roles, [x3, d1])).toEqual([x3, d1]);
    expect(initialPair(roles, [d1, x3])).toEqual([d1, x3]);
    expect(initialPair(roles, [d1, x1])).toEqual([d1, x2]);
    expect(rolesInComponent(roles, x2).map(r => r.item.id)).toEqual([x2]);
    expect(rolesInComponent(roles, x3).map(r => r.item.id)).toEqual([x3]);
    expect(rolesInComponent(roles, d1).map(r => r.item.alias)).toEqual(['X1', 'S1', 'D1', 'D2', 'D3']);
    expect(rolesInComponent(roles, -1)).toEqual([]);
    expect(() => buildRelation(s, [x1, d1], free, 'R', 'r')).toThrow();
    expect(s.items).toHaveLength(10);
  });
  it('previews the complete creation batch, including shared helpers just once', () => {
    const s = loadRSForm(schema());
    const ids: [number, number] = [s.cstByAlias.get('X1')!.id, s.cstByAlias.get('X2')!.id];
    const answers: Answers = { ...free, 0: 'forbid', 2: 'forbid', 3: 'require', 4: 'require' };
    const preview = previewAxioms({ schema: s, ids, answers, term: 'R', convention: 'r' });
    const saved = buildRelation(s, ids, answers, 'R', 'r').items;
    expect(preview.map(c => c.alias)).toEqual(saved.map(c => c.alias));
    expect(preview.map(c => c.definition_formal)).toEqual(saved.map(c => c.definition_formal));
    expect(preview.filter(c => c.cst_type === CstType.TERM)).toHaveLength(4);
    expect(preview.filter(c => c.cst_type === CstType.FUNCTION)).toHaveLength(1);
    expect(preview.filter(c => c.cst_type === CstType.STATEMENT)).toHaveLength(1);
    expect(preview.every(c => c.term_resolved && !c.term_resolved.includes('@{'))).toBe(true);
  });
  it('distinguishes universal prohibitions from mixed degrees', () => {
    expect(profileCount).toBe(1052);
    const { cells } = analyzeAnswers({ 0: 'require' });
    expect(cells[5].implied).toBe('require');
    expect(cells[8].implied).toBe('forbid');
    expect(cells[8].canRequire).toBe(false);
    expect(analyzeAnswers({ 0: 'require', 8: 'require' }).valid).toBe(false);
    expect(analyzeAnswers({ 0: 'require', 6: 'require' }).cells[5].inactive).toBe(true);
    expect(independentAnswers({ 0: 'require', 5: 'require' })).toHaveLength(1);
  });
  it('uses the current component boundaries and validates each formula before insertion', () => {
    const dto = schema();
    const s = loadRSForm(dto);
    const pair: [number, number] = [s.cstByAlias.get('D1')!.id, s.cstByAlias.get('X2')!.id];
    expect(new Set(rolesFor(s).map(r => r.group)).size).toBe(2);
    for (const { index } of properties)
      for (const v of ['require', 'forbid'] as const) {
        const batch = buildRelation(s, pair, { ...free, [index]: v }, 'R', 'r');
        const preview = previewAxioms({
          schema: s,
          ids: pair,
          answers: { ...free, [index]: v },
          term: '',
          convention: ''
        }).find(c => c.cst_type === CstType.AXIOM)!;
        const saved = batch.items.find(i => i.cst_type === CstType.AXIOM)!;
        expect(preview.definition_formal).toEqual(saved.definition_formal);
        expect(saved.definition_raw).toContain('@{D1|}');
        expect(preview.definition_resolved).toContain('компетенции');
        expect(preview.definition_resolved).not.toContain('@{');
        expect(batch.items[0].definition_formal).toBe('ℬ(D1 × X2)');
        expect(batch.items.filter(i => i.cst_type === CstType.AXIOM)).toHaveLength(1);
        const added = batch.items.map((item, i) => ({
          ...item,
          id: 500000 + i,
          term_resolved: item.term_raw,
          definition_resolved: ''
        }));
        const next = loadRSForm({ ...dto, items: [...dto.items, ...added] });
        expect(new Set(rolesFor(next).map(r => r.group)).size).toBe(1);
        expect(next.items.slice(-added.length).every(c => c.analysis.success)).toBe(true);
        expect(() => buildRelation(next, pair, free, 'R', 'r')).toThrow();
      }
    const draft = previewAxioms({ schema: s, ids: pair, answers: free, term: '', convention: '' });
    expect(draft.map(c => c.cst_type)).toEqual([CstType.STRUCTURED, CstType.TERM, CstType.TERM, CstType.STATEMENT]);
    expect(s.items).toHaveLength(9);
    expect(() => buildRelation(s, pair, {}, 'R', 'r')).toThrow();
    expect(() => buildRelation(s, pair, free, 'R', '')).toThrow();
    expect(buildRelation(s, pair, free, 'R', 'r').items).toHaveLength(4);
  });
});
