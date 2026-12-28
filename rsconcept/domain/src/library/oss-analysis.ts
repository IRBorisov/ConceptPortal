import { applyAliasMapping, extractGlobals } from '../rslang/api';

import { isBaseSet } from './rsform-api/cst-type';
import { type Operation, type OperationSchema, OperationType } from './oss';
import { type Constituenta, CstType, type RSForm } from './rsform';

function primitive(c: Constituenta) {
  return isBaseSet(c.cst_type) || c.cst_type === CstType.STRUCTURED;
}

function invalid(c: Constituenta) {
  return c.cst_type !== CstType.NOMINAL && (!c.analysis.success || c.is_type_mismatch);
}

/** Synchronous entry points exhaust the same steps as interruptible clients. */
function complete<T>(steps: Generator<unknown, T>) {
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/** Include explicit type references without changing the graph used for evaluation. */
function* dependencies(schema: RSForm) {
  const inputs = new Map<number, number[]>();
  for (const c of schema.items) {
    const ids = new Set(schema.graph.at(c.id)?.inputs);
    if (c.typification_manual) {
      for (const alias of extractGlobals(c.typification_manual)) {
        const id = schema.cstByAlias.get(alias)?.id;
        if (id !== undefined && id !== c.id) ids.add(id);
      }
    }
    inputs.set(c.id, Array.from(ids));
    if (inputs.size % 128 === 0) yield;
  }
  return inputs;
}

export interface FormalComponent {
  members: number[];
  concepts: Constituenta[];
}

export function analyzeConnectivity(schema: RSForm) {
  return complete(connectivitySteps(schema));
}

/** Yield at traversal checkpoints so the UI can interrupt large schemas. */
export function* connectivitySteps(schema: RSForm) {
  const inputs = yield* dependencies(schema);
  const neighbors = new Map<number, number[]>();
  for (const [id, ids] of inputs) neighbors.set(id, [...ids]);
  for (const [id, ids] of inputs) for (const input of ids) neighbors.get(input)?.push(id);
  const components: FormalComponent[] = [];
  // Keep one formal path from every primitive to the component root for a readable overview.
  const overview = new Set<number>();
  const parent = new Map<number, number>();
  const seen = new Set<number>();
  let processed = 0;
  for (const item of schema.items) {
    if (!primitive(item) || seen.has(item.id)) continue;
    const members = [item.id];
    const concepts: Constituenta[] = [];
    seen.add(item.id);
    for (const id of members) {
      if (++processed % 128 === 0) yield { done: processed, total: schema.items.length, connectivity: true };
      const c = schema.cstByID.get(id)!;
      if (primitive(c)) {
        concepts.push(c);
        let step: number | undefined = id;
        while (step !== undefined && !overview.has(step)) {
          overview.add(step);
          step = parent.get(step);
        }
      }
      for (const other of neighbors.get(id) ?? []) {
        if (seen.has(other)) continue;
        parent.set(other, id);
        seen.add(other);
        members.push(other);
      }
    }
    components.push({ members, concepts });
  }
  const errors = schema.items.filter(invalid);
  return { components, inputs, overview, errors, defect: errors.length ? null : components.length > 1 };
}

export type PlacementLimit =
  'copies' | 'missing' | 'invalid' | 'local' | 'projection' | 'limit' | 'mapping' | 'noFormula' | 'noSources';
export interface Placement {
  item: Constituenta;
  chain: Constituenta[];
  required: Constituenta[];
  support: Constituenta[];
  places: number[];
  sources: number[][];
  late: boolean;
  full: boolean;
  order: boolean;
  reason?: PlacementLimit;
}

interface Route {
  op: Operation;
  path: number[];
  // Keys are IDs in the selected result, values are their preimages on one inheritance path.
  copies: Map<number, Constituenta[]>;
}

const maxAlternatives = 512;

function subset(a: number[], b: number[]) {
  return a.every(id => b.includes(id));
}

function addMinimal(sets: number[][], candidate: number[]) {
  if (sets.some(s => subset(s, candidate))) return;
  for (let i = sets.length - 1; i >= 0; --i) if (subset(candidate, sets[i])) sets.splice(i, 1);
  sets.push(candidate);
}

/** Inclusion-minimal covers. Never silently truncate the set of alternatives. */
function* covers(choices: number[][]) {
  let sets: number[][] = [[]];
  for (const options of choices) {
    const next: number[][] = [];
    for (const set of sets) {
      if (sets.length > 32) yield;
      const candidates = options.some(id => set.includes(id)) ? [set] : options.map(id => [...set, id]);
      for (const candidate of candidates) {
        addMinimal(next, candidate);
        if (next.length > maxAlternatives) return null;
      }
    }
    sets = next;
  }
  return sets;
}

export function placementOperations(oss: OperationSchema, root: number) {
  return [root, ...oss.extendedGraph.expandAllInputs([root])]
    .map(id => oss.operationByID.get(id)!)
    .filter(op => op.operation_type !== OperationType.REPLICA);
}

/** Walk each branch separately. A common ancestor in a diamond cannot supply two different copies at once. */
function* trace(oss: OperationSchema, root: Operation, schema: RSForm, forms: Map<number, RSForm>) {
  // Specialized bases still translate references in inherited formulas, but cannot supply the structure.
  const routes: (Route & { bindings: Map<number, number> })[] = [
    { op: root, path: [root.id], copies: new Map(schema.items.map(c => [c.id, [c]])), bindings: new Map() }
  ];
  const blocked = new Map<number, PlacementLimit>();
  let failure: PlacementLimit | undefined;
  for (const route of routes) {
    yield;
    const { op, copies, path, bindings } = route;
    if (op.operation_type !== OperationType.SYNTHESIS) continue;
    if (!op.arguments.length) failure = 'missing';
    const current = forms.get(op.result!)!;
    const parentByChild = new Map(
      current.inheritance.filter(h => h.child_source === current.id).map(h => [h.child, h.parent])
    );
    const originals = new Map<number, number[]>();
    for (const sub of op.substitutions) {
      const group = originals.get(sub.substitution) ?? [];
      group.push(sub.original);
      originals.set(sub.substitution, group);
    }
    const children = new Map<number, number>();
    const specialized = new Set<number>();
    for (const [child, id] of bindings) {
      const parent = parentByChild.get(child);
      if (parent === undefined) continue;
      for (const base of [parent, ...(originals.get(parent) ?? [])]) {
        children.set(base, id);
        specialized.add(base);
      }
    }
    for (const [id, items] of copies) {
      for (const c of items) {
        const parent = parentByChild.get(c.id);
        if (parent === undefined) {
          if (c.is_inherited) blocked.set(id, 'missing');
          continue;
        }
        children.set(parent, id);
        for (const original of originals.get(parent) ?? []) {
          children.set(original, id);
          if (c.cst_type === CstType.STRUCTURED) specialized.add(original);
        }
      }
    }
    for (const arg of op.arguments) {
      const input = oss.operationByID.get(arg);
      const prev = input?.operation_type === OperationType.REPLICA ? oss.operationByID.get(input.target) : input;
      const source = prev?.result ? forms.get(prev.result) : null;
      if (!prev || !source || path.includes(prev.id)) {
        failure = 'missing';
        continue;
      }
      if (routes.length >= maxAlternatives) return { routes, blocked, failure: 'limit' as const };
      const aliases: Record<string, string> = {};
      for (const c of source.items) {
        const id = children.get(c.id);
        if (id !== undefined) aliases[c.alias] = schema.cstByID.get(id)!.alias;
      }
      const mapped = new Map<number, Constituenta[]>();
      const nextBindings = new Map<number, number>();
      for (const c of source.items) {
        const id = children.get(c.id);
        if (id === undefined) continue;
        const target = schema.cstByID.get(id)!;
        if (invalid(c)) {
          blocked.set(id, 'invalid');
          continue;
        }
        if (specialized.has(c.id) && c.cst_type === CstType.BASE && target.cst_type === CstType.STRUCTURED) {
          nextBindings.set(c.id, id);
          continue;
        }
        const refs = source.graph.at(c.id)!.inputs;
        if (
          c.cst_type !== target.cst_type ||
          c.value_is_property !== target.value_is_property ||
          refs.some(ref => !children.has(ref)) ||
          applyAliasMapping(c.definition_formal, aliases).replace(/\s+/g, '') !==
            target.definition_formal.replace(/\s+/g, '')
        ) {
          blocked.set(id, 'mapping');
          continue;
        }
        const group = mapped.get(id) ?? [];
        if (group.length && primitive(c)) blocked.set(id, 'mapping');
        group.push(c);
        mapped.set(id, group);
      }
      // Keep the displayed argument node as well as the operation that owns its schema.
      const hops = arg === prev.id ? [prev.id] : [arg, prev.id];
      routes.push({ op: prev, path: [...path, ...hops], copies: mapped, bindings: nextBindings });
    }
  }
  return { routes, blocked, failure };
}

function definitionIndex(schema: RSForm, inputs = complete(dependencies(schema))) {
  let graph = schema.graph;
  for (const c of schema.items) {
    if (!c.typification_manual) continue;
    if (graph === schema.graph) graph = schema.graph.clone();
    for (const parent of inputs.get(c.id) ?? []) graph.addEdge(parent, c.id);
  }
  const rank = new Map(graph.topologicalOrder().map((id, i) => [id, i]));
  function closure(ids: number[]) {
    const visited = new Set(ids);
    for (const id of visited) for (const parent of inputs.get(id) ?? []) visited.add(parent);
    return visited;
  }
  const core = closure(schema.items.filter(c => primitive(c) || c.cst_type === CstType.AXIOM).map(c => c.id));
  function definition(item: Constituenta) {
    const ids = closure([item.id]);
    const chain = Array.from(ids, id => schema.cstByID.get(id)!).sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
    const support = chain.filter(c => c !== item && core.has(c.id));
    return { chain, support };
  }
  return { inputs, definition };
}

/** Follow formal dependencies within a single schema, including explicit types. */
export function analyzeDefinition(schema: RSForm, item: Constituenta) {
  const { inputs, definition } = definitionIndex(schema);
  const { chain, support } = definition(item);
  return { chain, support, inputs, errors: chain.filter(invalid) };
}

export function analyzePlacement(oss: OperationSchema, root: Operation, schema: RSForm, ancestors: RSForm[]) {
  return complete(placementSteps(oss, root, schema, ancestors));
}

/** Yield completed row counts and checkpoints within expensive branch searches. */
export function* placementSteps(oss: OperationSchema, root: Operation, schema: RSForm, ancestors: RSForm[]) {
  const forms = new Map([...ancestors, schema].map(form => [form.id, form]));
  const { routes, blocked, failure } = yield* trace(oss, root, schema, forms);
  const { inputs, definition } = definitionIndex(schema, yield* dependencies(schema));
  const sources = routes.filter(r => r.op.operation_type === OperationType.INPUT);
  const allSources = new Set(sources.map(r => r.op.id));
  const predecessors = new Map(routes.map(r => [r.op.id, oss.extendedGraph.expandAllInputs([r.op.id])]));
  function* evaluate(item: Constituenta): Generator<void, Placement> {
    const { chain, support } = definition(item);
    const needs = chain.filter(primitive);
    const result: Placement = {
      item,
      chain,
      support,
      required: needs,
      places: [],
      sources: [],
      late: false,
      full: false,
      order: false
    };
    function stop(reason: PlacementLimit) {
      result.reason = reason;
      return result;
    }
    if (primitive(item) || item.cst_type === CstType.NOMINAL || !item.definition_formal) return stop('noFormula');
    if (chain.some(invalid)) return stop('invalid');
    if (!needs.length) return stop('noSources');
    if (failure) return stop(failure);
    // Reintroducing derived suppliers in topological order is safe under an injective
    // renaming of the entire primitive signature. The definition is never rewritten.
    const issue = chain.map(c => blocked.get(c.id)).find(Boolean);
    if (issue) return stop(issue);
    const candidates = routes.filter(r => needs.every(c => r.copies.get(c.id)?.length === 1));
    const places = new Set(candidates.map(r => r.op.id));
    result.places = [...places].filter(id => !predecessors.get(id)!.some(parent => places.has(parent)));
    result.late = result.places.some(id => id !== root.id);
    // A given source can reach this result through several incompatible copies.
    const choices = needs.map(c => sources.flatMap((r, index) => (r.copies.has(c.id) ? [index] : [])));

    if (routes.some(r => r.op.operation_type === OperationType.RELATIVIZATION && needs.some(c => r.copies.has(c.id))))
      return stop('projection');
    if (choices.some(options => options.length === 0))
      return stop(
        needs.some(c =>
          routes.some(r =>
            r.copies.get(c.id)?.some(copy => !copy.is_inherited && r.op.operation_type === OperationType.SYNTHESIS)
          )
        )
          ? 'local'
          : 'missing'
      );
    const routesNeeded = yield* covers(choices);
    if (!routesNeeded) return stop('limit');
    const sets = result.sources;
    for (const cover of routesNeeded) {
      const ids = cover.map(index => sources[index].op.id);
      // A set of operation IDs can only represent one occurrence of each source.
      if (new Set(ids).size === ids.length)
        addMinimal(
          sets,
          ids.sort((a, b) => a - b)
        );
    }
    if (!sets.length) return stop('copies');
    if (root.operation_type !== OperationType.SYNTHESIS) return result;
    if (sets.every(s => s.length === allSources.size)) {
      result.full = !result.late;
      return result;
    }
    // A proper subset of the inputs of the *first* feasible operation is required.
    // Only reassociate independent branches with simple base identifications.
    for (const id of result.places) {
      const before = predecessors.get(id)!;
      const leaves = before.filter(op => allSources.has(op));
      if (!sets.some(set => set.length < leaves.length && subset(set, leaves))) continue;
      const region = routes.filter(r => r.op.id === id || before.includes(r.op.id));
      const safe =
        new Set(region.map(r => r.op.id)).size === region.length &&
        region.every(
          ({ op }) =>
            op.operation_type === OperationType.INPUT ||
            (op.operation_type === OperationType.SYNTHESIS &&
              !op.is_consolidation &&
              op.substitutions.every(
                s => /^[XC]\d+$/.test(s.original_alias) && s.substitution_alias.startsWith(s.original_alias[0])
              ) &&
              (op.id === id || forms.get(op.result!)!.items.every(c => c.is_inherited)))
        );
      if (!safe) return stop('mapping');
      result.order = true;
    }
    return result;
  }
  const items = schema.items.filter(c => !c.is_inherited && !c.is_projected);
  const rows: Placement[] = [];
  for (const item of items) {
    yield { done: rows.length, total: items.length };
    rows.push(yield* evaluate(item));
  }
  return { rows, routes, inputs };
}
