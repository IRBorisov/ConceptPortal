export const rows = ['one', 'full', 'apart', 'equal', 'subset', 'overlap'] as const;
export type Property = (typeof rows)[number];
export type Side = 0 | 1;
export type Choice = 'free' | 'forbid' | 'require';
export type Answers = Partial<Record<number, Choice>>;
export const properties = rows.flatMap((property, row) =>
  ([0, 1] as const).map(side => ({ property, side, index: 2 * row + side }))
);
export type Question = (typeof properties)[number];

// Each mask records which comparisons occur among distinct nonempty images:
// disjoint, equal, strictly nested, overlapping. A fifth bit means minimum
// positive degree >= 2. Apply the same constraints to the transposed matrix.
function possible(a: number, b: number) {
  const multiple = a & 16;
  // A row of size >= 2 gives intersecting columns. Without partial overlap,
  // a minimal nonempty row meets only supersets, so its columns are identical.
  if (multiple) return !!(b & 14) && !!(b & 2 || a & 8);
  // All active degrees are one, or there is both a singleton and a larger set.
  if (!(b & 14)) return true;
  // A singleton and a larger row are either disjoint or strictly nested.
  if (!(a & 5)) return false;
  // Without nesting, the singleton's column is disjoint from every other
  // column. If it has size >= 2, there must be duplicate singleton rows.
  if (!(a & 4) && (!(b & 1) || (b & 16 && !(a & 2)))) return false;
  // Without disjoint rows the singleton's column contains every active row,
  // so any incomparable columns force a strict inclusion into this column.
  return !!(a & 1) || !(b & 9) || !!(b & 4);
}

interface Profile {
  yes: number;
  no: number;
  comparable: number;
}
function catalogue() {
  const profiles: Profile[] = [];
  for (let x = 0; x < 32; x++)
    for (let y = 0; y < 32; y++) {
      // Incomparability (a 2x2 permutation matrix) and intersecting unequal
      // images (a 2x2 matrix with three ones) are invariant under transpose.
      // concrete.test.ts supplies a finite nonempty witness for every survivor.
      if (!!(x & 9) !== !!(y & 9) || !!(x & 12) !== !!(y & 12) || !possible(x, y) || !possible(y, x)) continue;
      for (let full = 0; full < 4; full++) {
        const masks = [x, y];
        let yes = 0,
          no = 0;
        for (const { side, index } of properties) {
          const a = masks[side] & 15,
            b = masks[1 - side];
          const bit = 1 << index,
            type = 1 << ((index >> 1) - 2);
          if (index < 2) {
            if (!(b & 14)) yes |= bit;
            if (masks[side] & 16) no |= bit;
          } else if (index < 4) {
            if (full & (1 << side)) yes |= bit;
            else no |= bit;
          } else {
            if (!(a & ~type)) yes |= bit;
            if (!(a & type)) no |= bit;
          }
        }
        profiles.push({ yes, no, comparable: Number(!!(x & 15)) + 2 * Number(!!(y & 15)) });
      }
    }
  return profiles;
}
export const profiles: readonly Readonly<Profile>[] = catalogue();
export const profileCount = profiles.length;

function matches(answers: Answers, skip = -1) {
  let yes = 0,
    no = 0,
    sides = 0;
  for (const { index, side } of properties) {
    const v = answers[index];
    if (index === skip || !v || v === 'free') continue;
    if (v === 'require') yes |= 1 << index;
    else no |= 1 << index;
    if (index >= 4) sides |= 1 << side;
  }
  const pool = profiles.filter(p => (p.yes & yes) === yes && (p.no & no) === no);
  return { pool, sides };
}
export function analyzeAnswers(answers: Answers) {
  const base = matches(answers);
  const cells = properties.map(question => {
    const { index, side } = question;
    const value = answers[index];
    const { pool, sides } = value ? matches(answers, index) : base;
    const bit = 1 << index,
      needed = index >= 4 ? sides | (1 << side) : sides;
    const all = pool.every(p => p.yes & bit),
      none = pool.every(p => p.no & bit);
    const inactive = all && none;
    const implied: Choice | undefined = inactive ? undefined : all ? 'require' : none ? 'forbid' : undefined;
    const can = (field: 'yes' | 'no') => pool.some(p => p[field] & bit && (p.comparable & needed) === needed);
    const source = value ? 'author' : implied || inactive ? 'derived' : 'open';
    return { ...question, value, implied, inactive, source, canRequire: can('yes'), canForbid: can('no') };
  });
  return { cells, valid: base.pool.some(p => (p.comparable & base.sides) === base.sides) };
}

// For an inferred cell, keep one sufficient set of explicit answers.
// Drop redundant premises one at a time so equivalent ones cannot both disappear.
export function inferencePremises(answers: Answers, index: number, implied: 'require' | 'forbid') {
  const core = { ...answers };
  const field = implied === 'require' ? 'yes' : 'no';
  for (const q of properties) {
    if (!core[q.index] || core[q.index] === 'free') continue;
    if (matches(core, q.index).pool.every(p => p[field] & (1 << index))) delete core[q.index];
  }
  return properties.filter(q => core[q.index] && core[q.index] !== 'free');
}

// Remove one consequence at a time to retain a premise of each equivalence.
export function independentAnswers(answers: Answers) {
  const core = { ...answers };
  for (const { index } of [...properties].reverse()) {
    const choice = core[index];
    if (!choice || choice === 'free') continue;
    const { pool } = matches(core, index);
    if (pool.every(p => p[choice === 'require' ? 'yes' : 'no'] & (1 << index))) delete core[index];
  }
  return properties.filter(q => core[q.index] && core[q.index] !== 'free');
}
