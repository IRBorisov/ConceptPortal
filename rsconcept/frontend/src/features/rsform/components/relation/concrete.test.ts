import { expect, it } from 'vitest';

import { CstType } from '@rsconcept/domain/library';
import { RSEngine } from '@rsconcept/domain/library/rsengine';
import { tuple } from '@rsconcept/domain/rslang/eval/value';

import { schemaRSModel } from '../../../rsmodel/backend/types';
import fixture from '../../../sandbox/models/starter-bundles/starter-bundle.ru.json';
import { loadRSForm } from '../../backend/rsform-loader';
import { schemaRSForm } from '../../backend/types';

import { analyzeAnswers, type Answers, independentAnswers, profiles, properties } from './answers';
import { previewAxioms } from './relation';

// Row i is a bit set of the partners of i. These larger examples cover the
// comparison patterns missing from the exhaustive 5 x 5 enumeration.
const larger = [
  [18, 18, 18, 32, 32, 20, 20],
  [48, 72, 72, 2, 2, 50, 32],
  [10, 4, 9, 50, 50, 50],
  [10, 10, 16, 1, 73, 6, 68],
  [1, 32, 1, 128, 228, 228, 4, 4],
  [84, 84, 24, 24, 24, 1, 1],
  [5, 1, 72, 18, 4, 76, 72],
  [107, 107, 7, 62, 85, 109, 120],
  [332, 332, 169, 135, 443, 125, 274, 482, 487],
  [152, 1, 1, 1, 6, 6, 12, 1, 148],
  [33, 24, 32, 16, 8, 1],
  [93, 195, 195, 172, 178, 101, 213, 91],
  [296, 296, 162, 4, 4, 4, 163, 163, 32],
  [11, 19, 33, 18, 56, 11],
  [182, 155, 158, 204, 53, 217, 75, 98],
  [7, 37, 14, 14, 25, 50],
  [389, 157, 239, 239, 239, 209, 56, 478, 492],
  [18, 18, 9, 20, 40, 40],
  [33, 33, 10, 10, 18, 18],
  [20, 9, 33, 33, 33, 33, 33, 99],
  [1, 1, 264, 264, 1, 8, 10, 10, 1],
  [298, 216, 341, 182, 342, 289, 406, 143, 241],
  [419, 350, 192, 23, 107, 377, 412, 13, 428],
  [3, 5, 26, 32],
  [35, 37, 58, 60],
  [3, 3, 5, 6, 24, 7],
  [7, 96, 103, 24],
  [5, 240, 50, 48, 56],
  [96, 3, 28, 31, 3],
  [33, 18, 10, 5],
  [93, 195, 195, 172, 178, 101, 213, 91, 50],
  [192, 196, 56, 3, 455, 196, 3],
  [39, 43, 49, 26, 20],
  [182, 155, 158, 204, 53, 217, 75, 98, 11],
  [19, 45, 15, 28, 48, 34],
  [7, 37, 14, 14, 25, 50, 3],
  [63, 156, 415, 478, 226, 348, 444, 447, 385],
  [4, 3, 8, 52, 11, 48],
  [18, 18, 18, 18, 9, 9, 20, 20, 40, 40, 40, 40],
  [3, 60, 12, 48, 3],
  [20, 20, 9, 9, 33, 33, 33, 33, 33, 33, 33, 33, 33, 33, 99, 99],
  [275, 192, 236, 12],
  [419, 350, 192, 23, 107, 377, 412, 13, 428, 419],
  [231, 406, 105, 137, 465, 312, 231, 94],
  [192, 192, 196, 196, 56, 56, 3, 3, 455, 455, 196, 196, 3, 3],
  [39, 43, 49, 26, 20, 14],
  [4, 3, 8, 52, 11, 48, 1],
  [48, 15, 192, 3888, 207, 3840],
  [697, 539, 458, 498, 106, 817, 54, 837, 867],
  [82, 18, 9, 20, 40, 40],
  [4, 3, 8, 52, 11, 48, 1, 16],
  [82, 82, 18, 18, 9, 9, 20, 20, 40, 40, 40, 40],
  [82, 18, 9, 20, 168, 40],
  [48, 15, 192, 3888, 207, 3840, 3]
];

function transpose(rows: number[]) {
  const columns: number[] = [];
  for (let bit = 1; bit <= Math.max(...rows); bit *= 2) {
    const column = rows.reduce((mask, row, i) => (row & bit ? mask | (1 << i) : mask), 0);
    if (column) columns.push(column);
  }
  return columns;
}

// Evaluate the universal predicates directly, including vacuous pair comparisons.
function evaluate(images: number[], side: number) {
  let yes = 1,
    no = 1;
  const pairs = new Set<number>();
  for (const [i, a] of images.entries()) {
    if ((a & (a - 1)) === 0) no = 0;
    else yes = 0;
    for (let j = 0; j < i; j++) {
      const b = images[j];
      const common = a & b;
      pairs.add(!common ? 4 : a === b ? 6 : common === a || common === b ? 8 : 10);
    }
  }
  for (const index of [4, 6, 8, 10]) {
    if (!pairs.has(index)) no |= 1 << index;
    if (!pairs.size || (pairs.size === 1 && pairs.has(index))) yes |= 1 << index;
  }
  return { yes: yes << side, no: no << side, comparable: Number(images.length > 1) << side };
}

function concreteProfiles() {
  const found = new Map<string, ReturnType<typeof evaluate>>();
  function record(rows: number[]) {
    const a = evaluate(rows, 0),
      b = evaluate(transpose(rows), 1);
    const p = { yes: a.yes | b.yes, no: a.no | b.no, comparable: a.comparable | b.comparable };
    found.set(JSON.stringify(p), p);
  }
  // Ignore permutations of rows. Inactive rows and columns affect only fullness.
  const rows: number[] = [];
  function enumerate(first: number) {
    if (rows.length) record(rows);
    if (rows.length === 5) return;
    for (let i = first; i < 32; i++) {
      rows.push(i);
      enumerate(i);
      rows.pop();
    }
  }
  enumerate(1);
  larger.forEach(record);
  return [...found.values()].flatMap(p =>
    [0, 4, 8, 12].map(full => ({
      ...p,
      yes: p.yes | full,
      no: p.no | (12 ^ full)
    }))
  );
}

it('matches concrete nonempty relations in both directions, including both fullness flags', () => {
  const concrete = concreteProfiles();
  expect(concrete.map(p => JSON.stringify(p)).sort()).toEqual(profiles.map(p => JSON.stringify(p)).sort());
  expect(concrete.length).toBe(profiles.length);
  // Check all signed single and double premises against actual witnesses.
  for (const a of properties)
    for (const b of properties.slice(a.index)) {
      for (const first of ['require', 'forbid'] as const)
        for (const second of ['require', 'forbid'] as const) {
          const answers: Answers = { [a.index]: first, [b.index]: second };
          const holds = (p: (typeof concrete)[number], i: number) =>
            !!(p[answers[i] === 'require' ? 'yes' : 'no'] & (1 << i));
          const pool = concrete.filter(p => holds(p, a.index) && holds(p, b.index));
          const allowed = (p: (typeof concrete)[number], q: typeof a) =>
            q.index < 4 || !!(p.comparable & (1 << q.side));
          const analysis = analyzeAnswers(answers);
          expect(analysis.valid).toBe(pool.some(p => allowed(p, a) && allowed(p, b)));
          if (!analysis.valid) continue;
          const core = independentAnswers(answers);
          expect(concrete.filter(p => core.every(q => holds(p, q.index))).length).toBe(pool.length);
          for (const cell of analysis.cells) {
            if (cell.value) continue;
            const yes = pool.every(p => p.yes & (1 << cell.index)),
              no = pool.every(p => p.no & (1 << cell.index));
            expect(cell.inactive).toBe(yes && no);
            expect(cell.implied).toBe(yes === no ? undefined : yes ? 'require' : 'forbid');
          }
        }
    }
}, 15000);

it('evaluates every generated axiom on all 512 relations between two three-element sets', () => {
  const dto = schemaRSForm.parse(fixture.schema);
  dto.items = dto.items.slice(0, 2);
  const schema = loadRSForm(dto);
  const ids: [number, number] = [dto.items[0].id, dto.items[1].id];
  const model = schemaRSModel.parse(fixture.model);
  const bindings = ids.map(id => ({ id, type: 'basic', value: { 1: 'a', 2: 'b', 3: 'c' } }));
  const free = Object.fromEntries(properties.map(q => [q.index, 'free']));
  for (const { index, side, property } of properties) {
    for (const choice of ['require', 'forbid'] as const) {
      const draft = previewAxioms({ schema, ids, answers: { ...free, [index]: choice }, term: 'R', convention: 'r' });
      const linked = loadRSForm({ ...dto, items: [...dto.items, ...draft] });
      const axiom = draft.find(item => item.cst_type === CstType.AXIOM)!;
      const engine = new RSEngine(model.id, {
        setCstValue: () => Promise.resolve(),
        clearValues: () => Promise.resolve()
      });
      for (let matrix = 0; matrix < 512; matrix++) {
        const rows = [matrix & 7, (matrix >> 3) & 7, (matrix >> 6) & 7];
        const images = side ? transpose(rows) : rows.filter(Boolean);
        const pairs = rows.flatMap((row, i) => [1, 2, 3].filter(j => row & (1 << (j - 1))).map(j => tuple([i + 1, j])));
        const expected =
          property === 'full'
            ? (images.length === 3) === (choice === 'require')
            : !!(evaluate(images, side)[choice === 'require' ? 'yes' : 'no'] & (1 << index));
        engine.loadData(linked, {
          ...model,
          items: [...bindings, { id: draft[0].id, type: 'shape:ℬ(*×*)', value: pairs }]
        });
        engine.recalculateAll();
        expect(engine.getCstValue(axiom.id), JSON.stringify({ index, choice, rows })).toBe(Number(expected));
      }
    }
  }
}, 20000);
