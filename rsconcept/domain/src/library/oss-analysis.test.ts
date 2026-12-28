import { describe, expect, it } from 'vitest';

import { Graph } from '../graph';

import { type Operation, type OperationSchema, OperationType } from './oss';
import { analyzeConnectivity, analyzeDefinition, analyzeInheritance, analyzePlacement } from './oss-analysis';
import { type Constituenta, CstType, type RSForm } from './rsform';
import { buildFormalDependencyGraph } from './rsform-api';

function form(id: number, definitions: string[], parents: number[] = []) {
  const items = definitions.map((line, i) => {
    const [alias, definition_formal = ''] = line.split(':');
    const types: Record<string, CstType> = {
      X: CstType.BASE,
      S: CstType.STRUCTURED,
      D: CstType.TERM,
      A: CstType.AXIOM,
      C: CstType.CONSTANT
    };
    return {
      id: id * 10 + i + 1,
      schema: id,
      alias,
      cst_type: types[alias[0]],
      definition_formal,
      is_inherited: !!parents[i],
      analysis: { success: true }
    } as Constituenta;
  });
  return {
    id,
    items,
    graph: buildFormalDependencyGraph(items),
    cstByID: new Map(items.map(c => [c.id, c])),
    cstByAlias: new Map(items.map(c => [c.alias, c])),
    inheritance: parents.map((parent, i) => ({
      parent,
      parent_source: Math.floor(parent / 10),
      child: items[i].id,
      child_source: id
    }))
  } as RSForm;
}
function setup() {
  const forms = [
    form(1, ['X1']),
    form(2, ['X1']),
    form(3, ['X1']),
    form(4, ['X1', 'X2'], [11, 21]),
    form(5, ['X1', 'X2', 'X3'], [41, 42, 31]),
    form(6, ['X1'])
  ];
  const graph = new Graph([
    [1, 4],
    [2, 4],
    [4, 5],
    [3, 5],
    [5, 7],
    [6, 7]
  ]);
  const ops = [1, 2, 3, 4, 5, 6, 7].map(
    id =>
      ({
        id,
        result: id,
        operation_type: graph.at(id)!.inputs.length ? 'synthesis' : 'input',
        arguments: graph.at(id)!.inputs,
        substitutions: []
      }) as unknown as Operation
  );
  const oss = { extendedGraph: graph, operationByID: new Map(ops.map(op => [op.id, op])) } as OperationSchema;
  function run(root: RSForm) {
    return analyzePlacement(oss, ops[root.id - 1], root, forms).rows;
  }
  return { ops, forms, run, oss };
}

describe('definition analysis without an OSS', () => {
  it('follows suppliers into the core but excludes consumers and unrelated axioms', () => {
    const schema = form(1, ['X1', 'X2', 'D1:X1×X1', 'A1:card(D1)>0', 'D2:card(D1)', 'D3:D2+1', 'D4:X2×']);
    schema.items[6].analysis.success = false;
    const result = analyzeDefinition(schema, schema.items[5]);
    expect(result.chain.map(c => c.alias)).toEqual(['X1', 'D1', 'D2', 'D3']);
    expect(result.support.map(c => c.alias)).toEqual(['X1', 'D1']);
    expect(analyzeDefinition(schema, schema.items[6]).support).toEqual([schema.items[1]]);
  });
  it('ignores manual types and does not count the target as its own support', () => {
    const schema = form(1, ['X2', 'X1', 'S1:ℬ(X1)']);
    schema.items[2].typification_manual = 'ℬ(X1×X2)';
    const { chain, support } = analyzeDefinition(schema, schema.items[2]);
    expect(support.map(c => c.alias)).toEqual(['X1']);
    expect(chain.map(c => c.alias)).toEqual(['X1', 'S1']);
    expect(analyzeDefinition(schema, schema.items[0]).support).toEqual([]);
  });
});

describe('formal connectivity', () => {
  it('counts isolated primitives but not constant expressions', () => {
    const schema = form(1, ['X1', 'X2', 'D1:42']);
    expect(analyzeConnectivity(schema).components).toHaveLength(2);
    const view = analyzeConnectivity(form(1, ['X1', 'X2', 'D1:card(X1)', 'D2:card(X2)', 'A1:D1=D2', 'D3:D2+1']));
    expect([...view.overview].sort()).toEqual([11, 12, 13, 14, 15]);
    expect(view.components[0].members).toContain(16);
    expect(analyzeConnectivity(schema).defect).toBe(true);
    expect(analyzeConnectivity(form(1, ['C1', 'D1:42'])).defect).toBe(false);
  });
  it.each(['A1:card(X1)=card(X2)', 'S1:ℬ(X1×X2)'])('accepts a single formal bridge %s', bridge => {
    expect(analyzeConnectivity(form(1, ['X1', 'X2', bridge])).defect).toBe(false);
  });
  it('keeps components separate despite a syntax error and a manual type referencing both', () => {
    const schema = form(1, ['X1', 'X2', 'D1:X1×']);
    schema.items[2].analysis.success = false;
    schema.items[2].typification_manual = 'ℬ(X1×X2)';
    schema.items[2].is_type_mismatch = true;
    const result = analyzeConnectivity(schema);
    expect(result.defect).toBe(true);
    expect(result.components.map(c => c.members)).toEqual([[11, 13], [12]]);
  });
  it('uses both references in a malformed bridge', () => {
    const schema = form(1, ['X1', 'X2', 'D1:(X1×X2']);
    schema.items[2].analysis.success = false;
    expect(analyzeConnectivity(schema).defect).toBe(false);
  });
});

describe('inheritance', () => {
  it('traces an item through a changed intermediate definition to its own source', () => {
    const { forms, ops, oss } = setup();
    forms[0] = form(1, ['X1', 'D1:X1×']);
    forms[0].items[1].analysis.success = false;
    forms[3] = form(4, ['D2:other text'], [12]);
    forms[3].items[0].is_type_mismatch = true;
    const schema = form(5, ['D3:different text'], [41]);
    const { origins } = analyzeInheritance(oss, ops[4], schema, forms);
    expect(origins.get(51)).toEqual([{ op: ops[0], item: forms[0].items[1] }]);
    expect(analyzePlacement(oss, ops[4], schema, forms).origins).toEqual(origins);
  });
});

describe('first expressibility', () => {
  it('uses graph edges regardless of syntax errors, properties and manual types', () => {
    const { run, forms } = setup();
    forms[0].items[0].analysis.success = false;
    forms[0].items[0].value_is_property = true;
    const schema = form(4, ['X1', 'X2', 'D1:opaque text', 'D2:D1+'], [11, 21]);
    schema.graph.addEdge(41, 43);
    schema.items[2].typification_manual = 'ℬ(X2)';
    schema.items[2].is_type_mismatch = true;
    schema.items[3].analysis.success = false;
    expect(run(schema)[1]).toMatchObject({ places: [1], sources: [[1]], late: true });
  });
  it.each([
    ['X1', 1, false, false],
    ['X1×X2', 4, false, false],
    ['X1×X2×X3', 5, true, false],
    ['X1×X3', 5, false, true]
  ] as const)('places the full chain using %s', (expression, place, full, order) => {
    const { run } = setup();
    const rows = run(form(5, ['X1', 'X2', 'X3', 'D1:' + expression, 'D2:card(D1)'], [41, 42, 31]));
    expect(rows[1]).toMatchObject({ places: [place], late: place !== 5, full, order });
    expect(rows[1].chain.map(c => c.alias)).toContain('D1');
  });
  it('reports both properties when an earlier operation still includes an unnecessary source', () => {
    expect(setup().run(form(7, ['X1', 'X2', 'X3', 'X4', 'D1:X1×X3'], [51, 52, 53, 61]))[0]).toMatchObject({
      places: [5],
      late: true,
      order: true,
      sources: [[1, 3]]
    });
  });
  it('preserves alternatives introduced by an identification', () => {
    const { run, ops } = setup();
    const root = ops[3];
    if (root.operation_type !== OperationType.SYNTHESIS) throw new Error();
    root.substitutions.push({
      operation: 4,
      original: 21,
      substitution: 11,
      original_schema: 2,
      original_alias: 'X1',
      original_term: '',
      substitution_schema: 1,
      substitution_alias: 'X1',
      substitution_term: ''
    });
    expect(run(form(4, ['X1', 'D1:card(X1)'], [11]))[0]).toMatchObject({
      places: [1, 2],
      sources: [[1], [2]],
      full: false,
      late: true
    });
  });
  it('follows identifications across categories and requires the full dependency chain', () => {
    const { forms, ops, oss } = setup();
    const root = ops[4];
    if (root.operation_type !== OperationType.SYNTHESIS) throw new Error();
    forms[0] = form(1, ['X1', 'S1:ℬ(X1)']);
    forms[2] = form(3, ['X1', 'S1:ℬ(X1)']);
    forms[3] = form(4, ['X1', 'X2', 'S1:ℬ(X1)'], [11, 21, 12]);
    root.substitutions.push({
      operation: 5,
      original: 41,
      substitution: 32,
      original_schema: 4,
      original_alias: 'X1',
      original_term: '',
      substitution_schema: 3,
      substitution_alias: 'S1',
      substitution_term: ''
    });
    const schema = form(
      5,
      ['X1', 'X2', 'S1:ℬ(X1)', 'S2:ℬ(S1)', 'D1:card(S1)', 'D2:card(S2)', 'D3:D2+card(X2)'],
      [31, 42, 32, 43]
    );
    const { origins, rows } = analyzePlacement(oss, root, schema, forms);
    expect(
      origins
        .get(53)
        ?.map(o => o.item.id)
        .sort()
    ).toEqual([11, 32]);
    const [direct, dependent, complete] = rows;
    expect(direct).toMatchObject({ places: [3], sources: [[3]], late: true });
    expect(dependent).toMatchObject({ places: [5], sources: [[1, 3]], order: true });
    expect(complete).toMatchObject({ places: [5], sources: [[1, 2, 3]], full: true });
  });
  it('keeps copies in distinct branches separate', () => {
    const { run, ops, forms, oss } = setup();
    const branch = ops[3];
    if (branch.operation_type !== OperationType.SYNTHESIS) throw new Error();
    branch.arguments.push(3);
    oss.extendedGraph.addEdge(3, 4);
    forms[3] = form(4, ['X1', 'X2', 'X3'], [11, 21, 31]);
    const [row] = run(form(5, ['X1', 'X2', 'D1:X1×X2'], [43, 31]));
    expect(row.places).toEqual([5]);
    expect(row).toMatchObject({ sources: [], reason: 'copies', full: false, order: false });
  });
  it('keeps a replica on the displayed path while tracing its original schema', () => {
    const { ops, forms, oss } = setup();
    const root = ops[3];
    if (root.operation_type !== OperationType.SYNTHESIS) throw new Error();
    oss.operationByID.set(8, { ...ops[0], id: 8, operation_type: OperationType.REPLICA, target: 1 });
    root.arguments = [8, 2];
    oss.extendedGraph.addEdge(1, 8);
    oss.extendedGraph.addEdge(8, 4);
    const schema = form(4, ['X1', 'X2', 'D1:card(X1)'], [11, 21]);
    const { routes, rows } = analyzePlacement(oss, root, schema, forms);
    expect(routes.find(r => r.op.id === 1)?.path).toEqual([4, 8, 1]);
    expect(rows[0]).toMatchObject({ places: [1], sources: [[1]] });
  });
  it('stops at local concepts, inaccessible schemas and relativization', () => {
    const { run, forms, ops } = setup();
    const local = run(form(5, ['X1', 'D1:card(X1)'])).at(-1)!;
    expect(local).toMatchObject({ places: [5], reason: 'local', full: false });
    const schema = form(5, ['X1', 'D1:card(X1)'], [31]);
    ops[2].operation_type = OperationType.RELATIVIZATION;
    expect(run(schema)[0].reason).toBe('projection');
    forms.pop();
    forms.splice(2, 1);
    expect(run(schema)[0]).toMatchObject({ places: [], reason: 'missing', full: false });
  });
});
