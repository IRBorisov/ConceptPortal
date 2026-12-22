import { describe, expect, it } from 'vitest';

import { RSLangAnalyzer } from '../../rslang';
import { set, tuple } from '../../rslang/eval/value';
import { RSEngine } from '../rsengine';
import { type Constituenta, CstType, type RSForm } from '../rsform';
import { analyzeSchemaConstituents, buildFormalDependencyGraph } from '../rsform-api';
import { type RSModel } from '../rsmodel';

import { type ProjectionOptions, projectRelativization, type RelativizationItem } from './index';

function row(
  id: number,
  alias: string,
  cst_type: CstType,
  definition_formal: string,
  term_raw = '',
  fields: Partial<RelativizationItem> = {}
): RelativizationItem {
  return {
    id,
    alias,
    cst_type,
    definition_formal,
    term_raw,
    term_resolved: term_raw,
    convention: '',
    crucial: false,
    value_is_property: false,
    typification_manual: '',
    term_forms: [],
    definition_raw: '',
    definition_resolved: '',
    ...fields
  };
}

function evaluateCondition(items: RelativizationItem[], bindings: RSModel['items'], condition: number) {
  const rows = items.map(item => ({ ...item })) as Constituenta[];
  const schema = {
    id: 1,
    items: rows,
    analyzer: new RSLangAnalyzer(),
    graph: buildFormalDependencyGraph(rows),
    cstByID: new Map(rows.map(item => [item.id, item])),
    cstByAlias: new Map(rows.map(item => [item.alias, item]))
  } as RSForm;
  analyzeSchemaConstituents(schema);
  const engine = new RSEngine(1, {
    setCstValue: () => Promise.resolve(),
    clearValues: () => Promise.resolve()
  });
  engine.loadPlainData(schema, { id: 1, schema: 1, items: bindings } as RSModel);
  const evaluation = engine.calculateCst(condition);
  expect(evaluation.errors).toEqual([]);
  return evaluation.value;
}

describe('relativization projection', () => {
  it('puts the two independent projections in the kernel and traces their distinct paths', () => {
    const items = [
      row(1, 'X1', CstType.BASE, '', 'функции', {
        term_forms: [{ text: 'функций', tags: 'gent,plur' }],
        convention: 'Регулярная потребность.'
      }),
      row(2, 'X2', CstType.BASE, '', 'методы'),
      row(3, 'S1', CstType.STRUCTURED, 'ℬ(X1×ℬ(X1)×ℬ(X1))', 'декомпозиции', { convention: 'Пары вариантов.' }),
      row(4, 'S2', CstType.STRUCTURED, 'ℬ(X1×X2)', 'функционально-методное отношение', {
        definition_raw: 'Методы, пригодные для выполнения функций.',
        convention: 'Одной функции могут соответствовать несколько методов.'
      }),
      row(5, 'D1', CstType.TERM, 'Pr2(S1)', 'альтернативы декомпозиции', { typification_manual: 'ℬℬ(X1)' }),
      row(6, 'D2', CstType.TERM, 'Pr3(S1)', 'альтернативы реализации'),
      row(7, 'D3', CstType.TERM, 'red(D1)', 'декомпозирующие функции'),
      row(8, 'A1', CstType.AXIOM, '∀a∈D1 a≠∅ & ∀b∈D2 b≠∅ & D3≠∅', '', {
        definition_raw: '@{D1 | gent,plur} @{X1|gent,plur}.',
        definition_resolved: 'альтернатив декомпозиции функций.'
      })
    ];

    const result = projectRelativization(
      { items, attribution: [] },
      { target: 4, excluded: [], locale: 'ru', contextName: 'Проекты' }
    )!;
    expect(result.proposals.filter(proposal => proposal.formalInvalid)).toEqual([]);
    expect(result.items.find(item => item.id === 4)).toMatchObject({
      term_raw: 'функционально-методное отношение (Проекты)',
      definition_raw: 'Методы, пригодные для выполнения функций.',
      convention:
        'Каждый контекст «Проекты» выбирают из множества допустимых значений структуры «функционально-методное отношение»\n\n' +
        'Одной функции могут соответствовать несколько методов.'
    });
    expect(result.proposals.find(proposal => proposal.id === 5)).toMatchObject({
      inKernel: true,
      component: { source: 'S1', path: [0, 2], term: 'альтернативы декомпозиции', scope: 'value' }
    });
    expect(result.proposals.find(proposal => proposal.id === 6)).toMatchObject({
      inKernel: true,
      component: { source: 'S1', path: [0, 3], term: 'альтернативы реализации', scope: 'value' }
    });
    expect(result.proposals.find(proposal => proposal.id === 7)?.component?.path).toEqual([0, 2, 0]);
    expect(result.items.find(item => item.id === 5)).toMatchObject({
      term_raw: 'альтернативы декомпозиции',
      convention: '',
      typification_manual: ''
    });
    expect(result.items.find(item => item.id === 1)?.term_forms).toEqual([{ text: 'функций', tags: 'gent,plur' }]);
    expect(result.items.find(item => item.id === 8)?.definition_raw).toContain('@{X1|gent,plur}');
    expect(result.proposals.find(proposal => proposal.id === 8)?.ambiguous).toContain('D1');
    const accessor = result.proposals.find(proposal => proposal.role === 'accessor')!;
    const accessorItem = result.items.find(item => item.id === accessor.id)!;
    expect(accessorItem.term_raw).toBe('Дерелятивизатор (Проекты)');
    expect(accessorItem.convention).toContain('Дерелятивизатор получает контекст и отношение');
    expect(accessorItem.convention).toContain('сопоставлено ровно одно значение');
    expect(result.proposals.some(row => row.role === 'uniqueness')).toBe(true);
    const orderedIDs = result.items.map(item => item.id);
    expect(orderedIDs).toEqual(result.proposals.map(proposal => proposal.id));
    expect(orderedIDs.indexOf(accessor.id)).toBeLessThan(orderedIDs.indexOf(5));
  });

  it('keeps the selected base set, scopes callable domains, and keeps excluded texts', () => {
    const items = [
      row(1, 'X1', CstType.BASE, '', 'vertices', { convention: 'A graph has at least one vertex.' }),
      row(2, 'C1', CstType.CONSTANT, '', 'weights', { convention: 'Natural numbers.' }),
      row(3, 'S4', CstType.STRUCTURED, 'ℬ(X1×X1)', 'edges'),
      row(4, 'F1', CstType.FUNCTION, '[a∈X1] {(a,a)}∩S4', 'loops')
    ];
    const result = projectRelativization(
      { items, attribution: [] },
      { target: 1, excluded: [2], locale: 'en', contextName: 'Graphs' }
    )!;
    const fromTarget = result.proposals.filter(proposal => proposal.origin === 1);
    expect(fromTarget.map(proposal => proposal.role)).toEqual(['carrier', 'axis']);
    expect(result.items.find(item => item.id === fromTarget[0].id)).toMatchObject({
      term_raw: 'vertices',
      convention: 'Common set from which subsets are selected for contexts of type “Graphs”'
    });
    const axis = result.items.find(item => item.id === fromTarget[1].id)!;
    expect(axis.term_raw).toBe('vertices (Graphs)');
    expect(axis.convention).toBe(
      'Each context “Graphs” is selected from the admissible subsets of “vertices”\n\nA graph has at least one vertex.'
    );
    expect(result.items.find(item => item.id === 3)).toMatchObject({
      term_raw: 'edges (context “Graphs”)',
      convention: 'Pairs of the form (context of type “Graphs”, corresponding value of “edges”)'
    });
    expect(result.items.find(item => item.id === 2)?.convention).toBe('Natural numbers.');
    const callable = result.items.find(item => item.id === 4)!;
    expect(callable).toMatchObject({
      term_raw: 'loops',
      definition_raw: '',
      convention: ''
    });
    expect(callable.definition_formal).toMatch(/^\[c∈S2, a∈c\]/);
    expect(result.proposals.filter(proposal => proposal.formalInvalid)).toEqual([]);
    expect(
      projectRelativization(
        { items, attribution: [] },
        { target: 4, excluded: [], locale: 'en', contextName: 'context' }
      )
    ).toBeNull();
  });

  it.each(['ru', 'en', 'fr'] as const)('preserves dependent definitions and comments in %s', locale => {
    const source = [
      row(1, 'X1', CstType.BASE, '', 'работники'),
      row(2, 'S1', CstType.STRUCTURED, 'ℬ(X1)', 'состав смены'),
      row(3, 'D1', CstType.TERM, 'S1∩X1', 'назначенные дежурные', {
        definition_raw: 'Работники по графику.',
        convention: 'График утверждает диспетчер.'
      }),
      row(4, 'F1', CstType.FUNCTION, '[x∈S1] {x}', 'выбор', { definition_raw: 'Выбранный работник.' }),
      row(5, 'A1', CstType.AXIOM, 'D1≠∅', 'наличие дежурных', { definition_raw: 'Есть дежурные.' }),
      row(6, 'T1', CstType.STATEMENT, 'A1 ∨ S1=∅'),
      row(7, 'D2', CstType.TERM, 'card(S1)', 'численность смены', { definition_raw: 'Число работников по графику.' })
    ];
    const result = project(source, [1], 2, 'смена', locale);
    for (const { id, definition_raw, convention } of source.slice(2)) {
      expect(result.get(id)).toMatchObject({ definition_raw, convention });
    }
    const predicate = result.proposals.find(p => p.role === 'predicate')!;
    expect(result.get(predicate.id)).toMatchObject({ definition_raw: 'Есть дежурные.', convention: '' });
  });

  it.each(['@{D7|gent,plur}', '@{D7|}'])('keeps a nameless entity as plain text for review (%s)', reference => {
    const items = [
      row(1, 'X3', CstType.BASE, '', 'vertices'),
      row(2, 'D7', CstType.TERM, 'X3'),
      row(3, 'A1', CstType.AXIOM, 'D7≠∅', '', { definition_raw: reference + ' @{X3|nomn,sing}.' })
    ];
    const result = projectRelativization(
      { items, attribution: [] },
      { target: 1, excluded: [], locale: 'en', contextName: 'context' }
    )!;

    expect(result.items.find(item => item.id === 3)?.definition_raw).toContain('D7 @{X1|nomn,sing}.');
    expect(result.proposals.find(proposal => proposal.id === 3)?.ambiguous).toContain('D7');
  });

  it.each(['ℬ(S4×S5)', 'X1∪', '', 'DEL', 'ℬ(S99)'])('keeps context references for an unresolved focus %s', domain => {
    const source = [
      row(1, 'X1', CstType.BASE, ''),
      row(5, 'S5', CstType.STRUCTURED, 'ℬ(X1)'),
      row(4, 'S4', CstType.STRUCTURED, domain),
      row(6, 'D1', CstType.TERM, 'Pr1(S4)'),
      row(7, 'D2', CstType.TERM, 'card(D1)'),
      row(8, 'A1', CstType.AXIOM, 'D2>0'),
      row(9, 'F1', CstType.FUNCTION, '[x∈S5] (x, S4)')
    ];
    const result = project(source, [], 4);
    expect(result.unresolvedDomains).toContain(4);
    expect(result.get(4).definition_formal).toBe('DEL');
    const axis = result.get(4).alias;
    expect(result.get(5).definition_formal).toBe(`ℬ(${axis}×ℬ(X1))`);
    expect(result.get(6).definition_formal).toBe(`[c∈${axis}] Pr1(c)`);
    expect(result.get(7).definition_formal).toBe(`[c∈${axis}] card(${result.get(6).alias}[c])`);
    expect(result.get(8).definition_formal).toBe(`∀c∈${axis} ${result.get(7).alias}[c]>0`);
    expect(result.get(9).definition_formal).toMatch(/^\[c∈S\d+, x∈F\d+\[c, S1\]\] \(x, c\)$/);
    expect(result.proposals.some(p => p.role === 'uniqueness')).toBe(true);
  });

  it.each(['ℬ(S4×S5)', '', 'X1∪', 'ℬ(S1)'])('keeps a broken structure as a relation for %s', domain => {
    const source = [
      row(1, 'X1', CstType.BASE, ''),
      row(5, 'S5', CstType.STRUCTURED, 'ℬ(X1)'),
      row(4, 'S4', CstType.STRUCTURED, domain),
      row(6, 'D1', CstType.TERM, 'card(S4)')
    ];
    const result = project(source, [1], 5);
    expect(result.get(5).definition_formal).toBe('ℬℬ(X1)');
    expect(result.get(4).definition_formal).toBe('ℬ(S1×DEL)');
    expect(result.proposal(4).role).toBe('relation');
    expect(result.proposal(6).role).toBe('family');
    expect(result.proposals.filter(p => p.origin === 4).map(p => p.role)).toContain('uniqueness');
  });

  it('still rejects a known type conflict when the focus cannot be typed', () => {
    const items = [
      row(1, 'X1', CstType.BASE, ''),
      row(2, 'X2', CstType.BASE, ''),
      row(3, 'S1', CstType.STRUCTURED, 'ℬ(S1×X1)'),
      row(4, 'D1', CstType.TERM, 'X1', '', { typification_manual: 'ℬ(X2)' })
    ];
    const result = projectRelativization(
      { items, attribution: [] },
      { target: 3, excluded: [], locale: 'ru', contextName: 'смена' }
    )!;
    expect(result.proposals.filter(p => p.formalInvalid).map(p => p.origin)).toEqual([4]);
  });

  it('transforms dependents using the manual type of a malformed term', () => {
    const items = [
      row(1, 'X1', CstType.BASE, '', 'vertices'),
      row(2, 'D1', CstType.TERM, 'X1∪', 'incomplete term'),
      row(3, 'D2', CstType.TERM, 'D1', 'dependent term')
    ];
    const options: ProjectionOptions = { target: 1, excluded: [], locale: 'en', contextName: 'context' };
    const typedItems = items.map(item => (item.id === 2 ? { ...item, typification_manual: 'ℬ(X1)' } : item));
    const withoutType = projectRelativization({ items, attribution: [] }, options)!;
    const withType = projectRelativization({ items: typedItems, attribution: [] }, options)!;
    expect(withoutType.proposals.find(proposal => proposal.id === 3)).toMatchObject({
      role: 'preserved',
      afterType: '',
      formalInvalid: false
    });
    expect(withType.proposals.find(proposal => proposal.id === 2)).toMatchObject({
      role: 'preserved',
      afterType: 'ℬ(X1)',
      formalInvalid: false
    });
    expect(withType.items.find(item => item.id === 2)?.definition_formal).toBe('X1∪');
    expect(withType.proposals.find(proposal => proposal.id === 3)?.role).toBe('family');
  });

  it.each([
    { kind: CstType.AXIOM, alias: 'A1' },
    { kind: CstType.STATEMENT, alias: 'T1' }
  ])('evaluates a referenced $kind in the current context', ({ kind, alias }) => {
    const items = [
      row(1, 'X1', CstType.BASE, ''),
      row(2, alias, kind, 'X1≠∅'),
      row(3, 'T2', CstType.STATEMENT, `¬${alias} ∨ X1=∅`)
    ];
    const result = projectRelativization(
      { items, attribution: [] },
      { target: 1, excluded: [], locale: 'en', contextName: 'Batches' }
    )!;
    expect(result.proposals.filter(proposal => proposal.formalInvalid)).toEqual([]);
    const axis = result.proposals.find(proposal => proposal.role === 'axis')!;
    const empty = { id: 1, type: 'basic', value: {} };
    const nonempty = { id: 1, type: 'basic', value: { 1: 'element' } };
    const expected = [empty, nonempty].map(binding => evaluateCondition(items, [binding], 3));
    expect(expected).toEqual([1, 0]);
    expect(evaluateCondition(result.items, [nonempty, { id: axis.id, type: 'shape:ℬℬ(*)', value: [[], [1]] }], 3)).toBe(
      Number(expected.every(Boolean))
    );
  });

  it.each([
    { excluded: [], afterType: 'ℬ(ℬ(X1)×X1)' },
    { excluded: [3], afterType: 'X1' }
  ])('preserves the source domain type of a structure with exclusions $excluded', ({ excluded, afterType }) => {
    const items = [
      row(1, 'X1', CstType.BASE, ''),
      row(2, 'D1', CstType.TERM, 'X1'),
      row(3, 'S1', CstType.STRUCTURED, 'D1')
    ];
    const result = projectRelativization(
      { items, attribution: [] },
      { target: 1, excluded, locale: 'en', contextName: 'Batches' }
    )!;
    expect(result.proposals.find(proposal => proposal.id === 3)).toMatchObject({
      beforeType: 'X1',
      afterType,
      formalInvalid: false
    });
  });
});

function shifts() {
  return [
    row(1, 'X1', CstType.BASE, '', 'работники предприятия'),
    row(2, 'S1', CstType.STRUCTURED, 'ℬ(X1)', 'состав смены'),
    row(3, 'S2', CstType.STRUCTURED, 'ℬ(X1)', 'квалифицированные работники'),
    row(4, 'D1', CstType.TERM, 'S1∩S2', 'квалифицированные работники смены'),
    row(5, 'D2', CstType.TERM, 'card(S1)', 'численность смены'),
    row(6, 'A1', CstType.AXIOM, 'D1≠∅', 'наличие квалифицированного работника в смене')
  ];
}
function project(
  items: RelativizationItem[],
  excluded: number[],
  target = 2,
  contextName = 'смена',
  locale: ProjectionOptions['locale'] = 'ru'
) {
  const result = projectRelativization({ items, attribution: [] }, { target, excluded, locale, contextName })!;
  expect(result.proposals.filter(p => p.formalInvalid).map(p => result.items.find(i => i.id === p.id))).toEqual([]);
  const get = (id: number) => result.items.find(i => i.id === id)!;
  const proposal = (id: number) => result.proposals.find(i => i.id === id)!;
  return { ...result, get, proposal };
}
describe('context values', () => {
  const workers = { id: 1, type: 'basic', value: { 1: 'Иван', 2: 'Пётр', 3: 'Анна', 4: 'Олег', 5: 'Мария' } };
  const qualifiedWorkers = { id: 3, type: 'shape:ℬ(*)', value: [1, 3] };

  it('keeps a tuple over shared sets as the second coordinate of a context pair', () => {
    const source = [
      row(1, 'X1', CstType.BASE, '', 'работники'),
      row(2, 'S1', CstType.STRUCTURED, 'X1×X1', 'пара работников'),
      row(3, 'S2', CstType.STRUCTURED, 'X1×ℬ(X1)', 'руководитель и группа'),
      row(4, 'D1', CstType.TERM, 'pr1(S1)'),
      row(5, 'D2', CstType.TERM, 'pr2(S1)'),
      row(6, 'D3', CstType.TERM, '{D1, D2}'),
      row(7, 'D4', CstType.TERM, 'pr2(S2)')
    ];
    const { items, get, proposal } = project(source, [1]);
    expect(get(3).definition_formal).toBe('ℬ(S1×(X1×ℬ(X1)))');
    expect(proposal(3).afterType).toBe('ℬ((X1×X1)×(X1×ℬ(X1)))');
    expect(get(7).alias).toBe('F4');
    expect(proposal(7).afterType).toBe('[X1×X1] → ℬ(X1)');

    const first = tuple([1, 2]);
    const second = tuple([2, 3]);
    const bindings = [
      workers,
      { id: 2, type: 'shape:ℬ(*×*)', value: [first, second] },
      {
        id: 3,
        type: 'shape:ℬ((*×*)×(*×ℬ(*)))',
        value: [tuple([first, tuple([1, [2, 3]])]), tuple([second, tuple([2, []])])]
      }
    ];
    const groups = row(100, 'D1', CstType.TERM, 'I{(c,v) | c:∈S1; v:=F4[c]}');
    expect(evaluateCondition([...items, groups], bindings, groups.id)).toEqual(
      set([tuple([first, [2, 3]]), tuple([second, []])])
    );
  });

  it('counts each shift and rejects a third shift without a qualified worker', () => {
    const { items, get } = project(shifts(), [1, 3]);
    const groups = [
      [1, 2, 4],
      [3, 5],
      [2, 5]
    ];
    const axis = { id: 2, type: 'shape:ℬℬ(*)', value: set(groups) };
    const model = [workers, qualifiedWorkers, axis];
    const counts = row(100, 'D1', CstType.TERM, `I{(c,v) | c:∈S1; v:=${get(5).alias}[c]}`);
    expect(evaluateCondition([...items, counts], model, counts.id)).toEqual(
      set(groups.map(group => tuple([group, group.length])))
    );
    expect(evaluateCondition(items, model, 6)).toBe(0);
    axis.value = set(groups.slice(0, 2));
    expect(evaluateCondition(items, model, 6)).toBe(1);
  });

  it.each([2, 8])('restricts machine assignments to qualified workers on duty with focus %i', target => {
    const source = [
      ...shifts().slice(0, 4),
      row(7, 'X2', CstType.BASE, '', 'оборудование'),
      row(8, 'S3', CstType.STRUCTURED, 'ℬ(D1×X2)', 'назначения')
    ];
    const { items, proposals } = project(source, [1, 3, 7], target, target === 2 ? 'смена' : 'назначение');
    const domain = proposals.find(p => p.role === 'domain')!.id;
    const shift = [1, 2];
    const equipment = { id: 7, type: 'basic', value: { 1: 'Станок' } };
    for (const worker of [1, 2, 3]) {
      const job = [tuple([worker, 1])];
      const bindings =
        target === 2
          ? [
              { id: 2, type: 'shape:ℬℬ(*)', value: [shift] },
              { id: 8, type: 'shape:ℬ(ℬ(*)×ℬ(*×*))', value: [tuple([shift, job])] }
            ]
          : [
              { id: 8, type: 'shape:ℬℬ(*×*)', value: [job] },
              { id: 2, type: 'shape:ℬ(ℬ(*×*)×ℬ(*))', value: [tuple([job, shift])] }
            ];
      expect(evaluateCondition(items, [workers, qualifiedWorkers, equipment, ...bindings], domain)).toBe(
        Number(worker === 1)
      );
    }
  });

  it('computes multiset support and simplifies only a parameter forced to equal the context', () => {
    const source = [
      row(1, 'X1', CstType.BASE, '', 'элементы'),
      row(2, 'S1', CstType.STRUCTURED, 'ℬ(X1×Z)', 'мультимножество'),
      row(3, 'D1', CstType.TERM, 'D{b∈S1 | pr2(b)>0}'),
      row(4, 'D2', CstType.TERM, 'Pr1(D1)'),
      row(5, 'D3', CstType.TERM, 'card(D2)'),
      row(6, 'F4', CstType.FUNCTION, '[σ∈S1] pr2(σ)'),
      row(7, 'F5', CstType.FUNCTION, '[α∈{S1}] card(I{γ | σ:∈α; γ:=pr1(σ); F4[σ]=1})'),
      row(8, 'F6', CstType.FUNCTION, '[α∈{S1}, β∈α] pr2(β)'),
      row(9, 'F7', CstType.FUNCTION, '[a∈ℬ(S1)] D{b∈a | pr2(b)>0}'),
      row(10, 'A1', CstType.AXIOM, 'D3=2 & F5[S1]=1')
    ];
    const { items, get, proposals } = project(source, [1], 2, 'мультимножество');
    expect(proposals.some(p => p.role === 'accessor')).toBe(false);
    expect(get(7).definition_formal).toBe('[c∈S1] card(I{γ | σ:∈c; γ:=pr1(σ); F4[c, σ]=1})');
    expect(get(8).definition_formal).toBe('[c∈S1, β∈c] pr2(β)');
    expect(get(9).definition_formal).toContain('a∈ℬ(c)');
    expect(get(10).definition_formal).toContain('F5[c]=1');
    const bag = set([tuple([1, 1]), tuple([2, 0]), tuple([3, 2])]);
    expect(evaluateCondition(items, [workers, { id: 2, type: 'shape:ℬℬ(*×Z)', value: [bag] }], 10)).toBe(1);
  });

  it.each([
    [[1, 3], 0],
    [[1], 1],
    [[3], 3],
    [[], 4]
  ] as [number[], number][])('preserves primitive constraints excluding %j', (excluded, count) => {
    const result = project(
      [...shifts(), row(7, 'D3', CstType.TERM, 'card(S2)', 'Число квалифицированных работников предприятия')],
      excluded
    );
    expect(result.proposals.filter(p => p.basis)).toHaveLength(count);
    expect(result.proposal(4)).toMatchObject({
      role: 'family',
      inKernel: true
    });
    expect(result.proposal(4).afterType).toContain('ℬ(X1)');
    expect(result.proposal(5).inKernel).toBe(false);
    if (excluded.includes(3)) expect(result.get(7).cst_type).toBe(CstType.TERM);
    if (count === 3) expect(result.items.map(i => i.definition_formal)).toContain('∀c∈S1 S2⊆F3[c, S3]');
  });
  it('checks restored axioms and function values against both source models', () => {
    const input = shifts();
    const { items, proposals } = project(input, [1]);
    const bindings = [{ id: 1, type: 'basic', value: { 1: 'A', 2: 'B', 3: 'C' } }];
    const groups = [
        [1, 2],
        [2, 3]
      ],
      qualified = [[1], [2]];
    const axis = { id: 2, type: 'shape:ℬℬ(*)', value: groups };
    const relation = { id: 3, type: 'shape:ℬ(ℬ(*)×ℬ(*))', value: groups.map((g, i) => tuple([g, qualified[i]])) };
    const single = proposals.find(p => p.role === 'uniqueness')!.id;
    for (const [index, group] of groups.entries()) {
      const original = [
        ...bindings,
        { id: 2, type: 'shape:ℬ(*)', value: group },
        { id: 3, type: 'shape:ℬ(*)', value: qualified[index] }
      ];
      expect(evaluateCondition(input, original, 6)).toBe(1);
      for (const id of [4, 5]) {
        const observed = row(100, 'D1', CstType.TERM, 'I{(c,v) | c:∈S1; v:=F' + (id - 3) + '[c]}');
        const graph = evaluateCondition([...items, observed], [...bindings, axis, relation], 100);
        expect(graph).toContainEqual(tuple([group, evaluateCondition(input, original, id)!]));
      }
    }
    expect(evaluateCondition(items, [...bindings, axis, relation], 6)).toBe(1);
    for (const [values, expected] of [
      [[], 0],
      [[[]], 1],
      [[[], [2]], 0]
    ] as [number[][], number][]) {
      const value = [relation.value[0], ...values.map(v => tuple([groups[1], v]))];
      expect(evaluateCondition(items, [...bindings, axis, { ...relation, value }], single)).toBe(expected);
    }
  });
  it('distinguishes local and common choices in the text and the axiom', () => {
    const first = project(shifts(), [1, 3]);
    expect(first.get(4)).toMatchObject({
      definition_formal: '[c∈S1] c∩S2',
      term_raw: 'Квалифицированные работники заданной смены',
      convention: 'Квалификация определяется одинаково для всех смен.'
    });
    expect(first.get(5).term_raw).toBe('Численность смены');
    expect(first.get(6).definition_raw).toBe('В каждой смене есть хотя бы один квалифицированный участник.');
    const plan = project(first.items, [1, 3], 2, 'план');
    expect(plan.get(5).term_raw).toBe('Численность смены из заданного плана');
    expect(project(plan.items, [1, 3], 2, 'подборка планов').get(5).term_raw).toBe(
      'Численность смены из выбранного плана'
    );
    expect(project(first.items, [1, 2], 3, 'набор').get(4).term_raw).toContain('из заданного набора');
    const local = project(shifts(), [1]);
    expect(local.get(4).convention).toBe('Для разных смен наборы могут различаться.');
    expect(local.items.find(i => i.alias === 'F3')?.term_raw).toBe('Дерелятивизатор (смена)');
  });
  it.each([[1, 2], [1], [2], []].map(excluded => ({ excluded })))(
    'uses domains independently of arguments: $excluded',
    ({ excluded }) => {
      const first = project(shifts(), [1]);
      const next = project(first.items, excluded, 3, 'распределение');
      const shared = excluded.includes(2);
      expect(next.get(4).definition_formal.replace(/\s/g, '')).toBe(
        shared ? '[c1∈S2,c∈S1]c∩F3[c,c1]' : '[c1∈S2,c∈F4[c1,S1]]c∩F3[c1,c,c1]'
      );
      expect(next.get(5).definition_formal).toBe(shared ? '[c∈S1] card(c)' : '[c1∈S2, c∈F4[c1, S1]] card(c)');
      expect(next.items.find(i => i.alias === 'F3')!.definition_formal.includes('g∈ℬ(F4')).toBe(!shared);
    }
  );
  it('retains a dependent argument domain across two projections', () => {
    const first = project(
      [...shifts(), row(7, 'F4', CstType.FUNCTION, '[x∈D1] {x}'), row(8, 'A2', CstType.AXIOM, '∀x∈D1 F4[x]={x}')],
      [1]
    );
    expect(first.get(7).definition_formal).toBe('[c∈S1, x∈F1[c]] {x}');
    const second = project(first.items, [2], 3, 'распределение');
    expect(second.get(7).definition_formal).toBe('[c1∈S2, c∈S1, x∈F1[c1, c]] {x}');
    expect(second.get(7).term_raw).toContain('Одноэлементное множество');
    expect(second.proposal(7).inKernel).toBe(true);
  });
  it('only reduces a singleton parameter after verifying every call', () => {
    const items = [
      row(1, 'X1', CstType.BASE, '', 'вершины'),
      row(2, 'F1', CstType.FUNCTION, '[α∈{X1}] card(α)'),
      row(3, 'A1', CstType.AXIOM, 'F1[X1]>0')
    ];
    expect(project(items, [], 1, 'набор').get(2).definition_formal).toBe('[c∈S1] card(c)');
    const blocked = project([...items, row(4, 'A2', CstType.AXIOM, 'F1[∅]=0')], [], 1, 'набор');
    expect(blocked.proposal(2).retainedParameterCalls).toEqual(['A2']);
    expect(blocked.get(2).convention).toContain('α=c');
  });
  it('traces distinct components through calls and reductions', () => {
    const items = [
      row(1, 'X1', CstType.BASE, '', 'станции'),
      row(2, 'S1', CstType.STRUCTURED, 'ℬ(X1×ℬ(X1)×ℬ(X1))', 'схема пересадок'),
      row(3, 'D1', CstType.TERM, 'Pr2(S1)', 'Наборы станций отправления'),
      row(4, 'D2', CstType.TERM, 'Pr3(S1)', 'Наборы станций прибытия'),
      row(5, 'D3', CstType.TERM, 'red(D1)', 'Станции отправления'),
      row(6, 'D4', CstType.TERM, 'red(D2)', 'Станции прибытия'),
      row(7, 'A1', CstType.AXIOM, 'D3≠∅')
    ];
    const result = project(items, [1], 2, 'схема пересадок');
    expect([3, 4, 5, 6].map(id => result.proposal(id).component?.path)).toEqual([
      [0, 2],
      [0, 3],
      [0, 2, 0],
      [0, 3, 0]
    ]);
    expect([3, 4, 5, 6].map(id => result.proposal(id).inKernel)).toEqual([true, false, true, false]);
    expect(result.get(5).term_raw).toBe('Станции отправления в заданной схеме пересадок');
    expect(
      project(
        items.map(i => (i.id === 3 ? { ...i, term_raw: '', term_resolved: '' } : i)),
        [1],
        2,
        'схема пересадок'
      ).proposal(3).evidence?.reason
    ).toBe('component');
  });
});

it.each([
  ['en', 'shift', 'workers', 'Number of workers in the selected shift'],
  ['fr', 'équipe', 'travailleurs', 'Nombre de travailleurs dans l’équipe choisie']
] as const)('localizes one invocation in %s', (locale, context, workers, name) => {
  const items = [
    row(1, 'X1', CstType.BASE, '', workers),
    row(2, 'S1', CstType.STRUCTURED, 'ℬ(X1)', workers),
    row(3, 'D1', CstType.TERM, 'card(S1)', workers),
    row(4, 'F4', CstType.FUNCTION, '[a∈S1, b∈ℬ(X1∪{a})] card(b)', workers)
  ];
  const first = project(items, [1], 2, context, locale);
  expect(first.get(3).term_raw).toBe(name);
  expect(first.get(4).term_raw).not.toBe(name);
  expect(first.proposal(4).evidence?.reason).toBe('meaning');
  expect(first.items).toEqual(project(items, [1], 2, context, locale).items);
});
it.each([
  ['ru', 'смена', 'работники', 'Пары работников смены', 'Число пар'],
  ['en', 'shift', 'workers', 'Worker pairs', 'Pair count'],
  ['fr', 'équipe', 'travailleurs', 'Paires de travailleurs', 'Nombre de paires']
] as const)('counts pairs without inferring a headcount in %s', (locale, context, workers, pairs, count) => {
  const items = [
    row(1, 'X1', CstType.BASE, '', workers),
    row(2, 'S1', CstType.STRUCTURED, 'ℬ(X1×X1)', pairs),
    row(3, 'D1', CstType.TERM, 'card(S1)', count)
  ];
  const first = project(items, [1], 2, context, locale);
  expect(first.get(3).definition_formal).toBe('[c∈S1] card(c)');
  for (const result of [first, project(first.items, [1], 2, 'план', locale)]) {
    expect(result.get(3).term_raw).toBe(count);
    expect(result.proposal(3).evidence?.reason).toBe('meaning');
  }
});

it('does not infer station triples from a pair projection', () => {
  const result = project(
    [
      row(1, 'X1', CstType.BASE, '', 'станции'),
      row(2, 'S1', CstType.STRUCTURED, 'ℬ(X1×X1)', 'пары станций'),
      row(3, 'D1', CstType.TERM, 'Pr2(S1)', 'Назначения')
    ],
    [1],
    2,
    'схема пересадок'
  );
  expect(result.get(3).term_raw).toBe('Назначения');
  expect(result.proposal(3).evidence?.reason).toBe('meaning');
});

it('freezes a manual form only where the referenced value becomes a relation', () => {
  const items = shifts();
  items[2].alias = 'S9';
  items[2].term_forms = [{ tags: 'gent,plur', text: 'квалифицированных работников' }];
  items[3].definition_formal = 'S1∩S9';
  items[4].convention = 'Выбор из @{S9|gent,plur}';
  expect(project(items, [1, 3]).get(5).convention).toBe('Выбор из @{S2|gent,plur}');
  const local = project(items, [1]);
  expect(local.get(5).convention).toBe('Выбор из квалифицированных работников');
  expect(local.proposal(5).ambiguous).toEqual(['S9']);
});

it('restores a shared domain through a computed term without weakening common axioms on an empty axis', () => {
  const input = [
    row(1, 'X1', CstType.BASE, '', 'workers'),
    row(2, 'S1', CstType.STRUCTURED, 'ℬ(X1)', 'shift'),
    row(3, 'D1', CstType.TERM, 'S1∩X1', 'participants', { typification_manual: 'ℬ(X1)' }),
    row(4, 'S2', CstType.STRUCTURED, 'ℬ(D1)', 'team'),
    row(5, 'A1', CstType.AXIOM, 'S2≠∅', 'non-empty team'),
    row(6, 'D2', CstType.TERM, 'card(S2)', 'size')
  ];
  const result = project(input, [1, 4], 2, 'shift', 'en');
  const constraint = result.proposals.find(p => p.role === 'sharedDomain')!;
  expect(result.get(constraint.id).definition_formal).toBe('∀c∈S1 S2⊆F1[c]');
  expect(result.get(5).definition_formal).toBe('S2≠∅');
  expect(result.get(6).definition_formal).toBe('card(S2)');
  expect(result.get(3).typification_manual).toBe('');
  expect(input[2].typification_manual).toBe('ℬ(X1)');
  const model = [
    { id: 1, type: 'basic', value: { 1: 'A' } },
    { id: 2, type: 'shape:ℬℬ(*)', value: [] },
    { id: 4, type: 'shape:ℬ(*)', value: [] }
  ];
  expect(evaluateCondition(result.items, model, 5)).toBe(0);
  expect(evaluateCondition(result.items, model, constraint.id)).toBe(1);
});
it('checks local shift and shared qualification restrictions independently', () => {
  const result = project(shifts(), [3]);
  const relation = result.proposals.find(p => p.role === 'relation')!;
  const local = result.proposals.find(p => p.role === 'domain')!;
  const common = result.proposals.find(p => p.role === 'sharedDomain')!;
  for (const worker of [1, 2]) {
    const bindings = [
      { id: 1, type: 'basic', value: { 1: 'A', 2: 'B' } },
      { id: 2, type: 'shape:ℬℬ(*)', value: [[1]] },
      { id: 3, type: 'shape:ℬ(*)', value: [2] },
      { id: relation.id, type: 'shape:ℬ(ℬ(*)×ℬ(*))', value: [tuple([[1], [worker]])] }
    ];
    expect(evaluateCondition(result.items, bindings, local.id)).toBe(Number(worker === 1));
    expect(evaluateCondition(result.items, bindings, common.id)).toBe(Number(worker === 2));
  }
});

it('checks both occurrences of D1 together and leaves the shared X1 to the type of the context', () => {
  const source = [...shifts().slice(0, 4), row(5, 'S3', CstType.STRUCTURED, 'ℬ(ℬ(X1×ℬ(D1))×D1)', 'состав смены')];
  const result = project(source, [1], 5);
  const constraint = result.proposals.find(p => p.origin === 5 && p.role === 'domain')!;
  expect(result.get(constraint.id).definition_formal).toBe('∀c∈S3 (red(Pr2(red(Pr1(c))))∪Pr2(c))⊆F1[c]');
  expect(result.get(constraint.id).convention).toContain('\n\n∀c∈S3 c⊆ℬ(X1×ℬ(F1[c]))×F1[c]');

  for (const [nested, direct, expected] of [
    [[1], 1, 1],
    [[2], 1, 0],
    [[], 2, 0]
  ] as const) {
    const context = [tuple([[tuple([2, [...nested]])], direct])];
    const model = [
      { id: 1, type: 'basic', value: { 1: 'A', 2: 'B' } },
      { id: 2, type: 'shape:ℬ(ℬ(ℬ(*×ℬ(*))×*)×ℬ(*))', value: [tuple([context, [1]])] },
      { id: 3, type: 'shape:ℬ(ℬ(ℬ(*×ℬ(*))×*)×ℬ(*))', value: [tuple([context, [1, 2]])] },
      { id: 5, type: 'shape:ℬℬ(ℬ(*×ℬ(*))×*)', value: [context] }
    ];
    expect(evaluateCondition(result.items, model, constraint.id)).toBe(expected);
  }
});

it('keeps distinct bounds of the same type when a shared tuple loses its original domain', () => {
  const source = [...shifts().slice(0, 4), row(5, 'S3', CstType.STRUCTURED, 'X1×D1×ℬ(D1)×S2×Z')];
  const result = project(source, [1, 3, 5]);
  const constraint = result.proposals.find(p => p.origin === 5 && p.role === 'sharedDomain')!;
  expect(result.get(constraint.id).definition_formal).toBe('∀c∈S1 (({pr2(S3)}∪pr3(S3))⊆F1[c] & pr4(S3)∈S2)');
  expect(result.get(constraint.id).convention).toContain('\n\n∀c∈S1 S3∈X1×F1[c]×ℬ(F1[c])×S2×Z');
});

it('checks nested powersets on actual members even above the powerset limit', () => {
  const items = [
    row(1, 'X1', CstType.BASE, '', 'workers'),
    row(2, 'S1', CstType.STRUCTURED, 'ℬ(X1)', 'shift'),
    row(3, 'S2', CstType.STRUCTURED, 'ℬℬ(S1)', 'teams')
  ];
  const context = Array.from({ length: 19 }, (_, i) => i + 1);
  const workers = Object.fromEntries([...context, 20].map(id => [id, String(id)]));
  for (const shared of [false, true]) {
    const result = project(items, shared ? [1, 3] : [1]);
    const constraint = result.proposals.find(p => p.role === (shared ? 'sharedDomain' : 'domain'))!;
    for (const value of [[], [[]], [[1], [19]], [[20]]]) {
      const model = [
        { id: 1, type: 'basic', value: workers },
        { id: 2, type: 'shape:ℬℬ(*)', value: [context] },
        shared
          ? { id: 3, type: 'shape:ℬℬ(*)', value }
          : { id: 3, type: 'shape:ℬ(ℬ(*)×ℬℬ(*))', value: [tuple([context, value])] }
      ];
      expect(evaluateCondition(result.items, model, constraint.id)).toBe(Number(!value.flat().includes(20)));
    }
  }
});

it.each([
  ['ru', 'смена', 'назначенные дежурные', 'назначенные дежурные (контекст «смена»)'],
  ['fr', 'équipe', 'personnes de garde', 'personnes de garde (contexte « équipe »)']
] as const)('labels dependent terms with the quoted context in %s', (locale, context, term, expected) => {
  const items = [
    row(1, 'X1', CstType.BASE, '', 'X'),
    row(2, 'S1', CstType.STRUCTURED, 'ℬ(X1)', 'Y'),
    row(3, 'S2', CstType.STRUCTURED, 'ℬ(S1)', term)
  ];
  expect(project(items, [1], 2, context, locale).get(3).term_raw).toBe(expected);
  expect(project(items, [1, 3], 2, context, locale).get(3).term_raw).toBe(term);
});

it('explains why relativization adds a uniqueness axiom without copying the source convention', () => {
  const items = [
    row(1, 'X1', CstType.BASE, '', 'работники'),
    row(2, 'S1', CstType.STRUCTURED, 'ℬ(X1)', 'состав смены'),
    row(3, 'S2', CstType.STRUCTURED, 'ℬ(X1)', 'доступные работники', {
      convention: 'Учитываются работники из @{S1|gent,sing}.'
    })
  ];
  const result = project(items, [1]);
  const axiom = result.proposals.find(p => p.role === 'uniqueness')!;
  expect(axiom.missing).toEqual([]);
  expect(axiom.ambiguous).toEqual([]);
  expect(result.get(axiom.id)).toMatchObject({
    term_raw: '',
    term_resolved: '',
    definition_raw: 'Каждому контексту «смена» соответствует ровно одно значение понятия «доступные работники»',
    convention:
      'Аксиома существования и единственности. В отношении для понятия «доступные работники» каждому контексту должна соответствовать ровно одна пара. ' +
      'Если значение — множество, оно входит в пару целиком, даже когда оно пусто'
  });
  const excluded = project(items, [1, 3]);
  expect(excluded.proposals.filter(p => p.origin === 3).map(p => p.role)).toEqual(['preserved']);
});

it.each([
  ['ℬ(S1)', 'состав смены', 'включено в', '⊆'],
  ['S1', 'дежурный', 'принадлежит', '∈']
])('describes the domain of a %s focus using the matching relation', (domain, term, relation, operator) => {
  const result = project(
    [
      row(1, 'X1', CstType.BASE, '', 'работники'),
      row(2, 'S1', CstType.STRUCTURED, 'ℬ(X1)', 'допущенные к работе'),
      row(3, 'S2', CstType.STRUCTURED, domain, term)
    ],
    [1],
    3
  );
  const axiom = result.get(result.proposals.find(p => p.role === 'domain')!.id);
  expect(axiom.definition_formal).toContain(`c${operator}`);
  expect(axiom.definition_raw).toBe(
    `В каждом контексте «смена» значение «${term}» ${relation} «допущенные к работе»`
  );
});

it('explains why an excluded structure still needs a constraint when its domain varies by context', () => {
  const items = [
    row(1, 'X1', CstType.BASE, '', 'работники'),
    row(2, 'S1', CstType.STRUCTURED, 'ℬ(X1)', 'состав смены', { convention: 'Состав утверждён.' }),
    row(3, 'S2', CstType.STRUCTURED, 'ℬ(S1)', 'доступные работники', { convention: 'См. @{S1|nomn,sing}.' })
  ];
  const excluded = project(items, [1, 3]);
  expect(excluded.proposals.some(p => p.role === 'uniqueness')).toBe(false);
  const shared = excluded.proposals.find(p => p.role === 'sharedDomain')!;
  expect(shared.ambiguous).toEqual([]);
  expect(excluded.get(shared.id)).toMatchObject({
    term_raw: '',
    definition_formal: '∀c∈S1 S2⊆c',
    definition_raw:
      'В каждом контексте «смена» общее значение «доступные работники» включено в «состав смены»',
    convention:
      'Аксиома допустимости общего значения. Родовая структура «доступные работники» исключена из релятивизации. ' +
      'Одно и то же значение должно удовлетворять исходному ограничению в каждом контексте'
  });
  const local = project(items, [1]);
  const constraint = local.get(local.proposals.find(p => p.role === 'domain')!.id);
  expect(constraint.term_raw).toBe('');
  expect(constraint.convention).toContain('Аксиома допустимости значения');
  expect(constraint.convention).not.toContain('исключений');
});

it.each([
  ['en', 'shift', 'supervisor', 'Each context “shift” has exactly one value for “supervisor”'],
  ['fr', 'équipe', 'responsable', 'À chaque contexte « équipe » correspond une seule valeur pour « responsable »']
] as const)('uses the same uniqueness rule for individual values in %s', (locale, context, term, definition) => {
  const items = [row(1, 'X1', CstType.BASE, '', 'X'), row(2, 'S1', CstType.STRUCTURED, 'X1', term)];
  const result = project(items, [], 1, context, locale);
  const axiom = result.get(result.proposals.find(p => p.role === 'uniqueness')!.id);
  expect(axiom.term_raw).toBe('');
  expect(axiom.definition_raw).toBe(definition);
  expect(axiom.convention).toContain(term);
  expect(axiom.convention).not.toMatch(/\.$/);
});

it('requires a focus name only if used by the uniqueness text', () => {
  const items = shifts();
  items[1].term_raw = items[1].term_resolved = '';
  const missing = (context: string) =>
    project(items, [1], 2, context).proposals.find(p => p.role === 'uniqueness')!.missing;
  expect(missing('смена')).toEqual([]);
  expect(missing('контекст')).toContain('term_raw');
});

it.each(['S2', 'S2∩S3'])('does not infer shift membership from a local pool %s', expression => {
  const items = shifts();
  items.splice(3, 0, row(7, 'S3', CstType.STRUCTURED, 'ℬ(X1)', 'резерв'));
  items[4].definition_formal = expression;
  const result = project(items, [1]);
  expect(result.get(4).definition_raw).not.toContain('участников заданной смены');
  expect(result.get(6).definition_raw).not.toContain('хотя бы один квалифицированный участник');
  for (const id of [4, 6]) expect(result.proposal(id).evidence?.reason).toBe('meaning');
});

it('recognizes a shift intersected with a local qualified pool in either order', () => {
  const items = shifts();
  items[3].definition_formal = 'S2∩S1';
  const result = project(items, [1]);
  expect(result.get(4).term_raw).toBe('Квалифицированные работники заданной смены');
  expect(result.get(6).definition_raw).toBe('В каждой смене есть хотя бы один квалифицированный участник.');
});

it('does not infer qualified membership from an unrelated nested call', () => {
  const items = shifts();
  items[5].definition_formal = '{card(D1)}≠∅';
  const result = project([...items, row(7, 'F4', CstType.FUNCTION, '[a∈D1, x∈X1∪{a}] {x}')], [1, 3]);
  expect(result.get(6).definition_raw).not.toContain('хотя бы один квалифицированный участник');
  expect(result.proposal(6).evidence?.reason).toBe('meaning');
  expect(result.get(7).term_raw).not.toContain('квалифицированного участника');
  expect(result.proposal(7).evidence?.reason).toBeDefined();
});

it('distinguishes the first component and direct bounds from products of the same projection', () => {
  const result = project(
    [
      row(1, 'X1', CstType.BASE, '', 'станции'),
      row(2, 'S1', CstType.STRUCTURED, 'ℬ(X1×ℬ(X1)×ℬ(X1))', 'схема пересадок'),
      row(3, 'D1', CstType.TERM, 'Pr1(S1)'),
      row(4, 'S2', CstType.STRUCTURED, 'ℬ(D1)'),
      row(5, 'S3', CstType.STRUCTURED, 'ℬ(D1×D1)')
    ],
    [1],
    2,
    'схема пересадок'
  );
  expect(result.get(3).term_raw).toContain('первой компоненте');
  const bound = (id: number) => result.proposals.find(p => p.origin === id && p.role === 'domain')!;
  expect(bound(4).component?.path).toEqual([0, 1]);
  expect(bound(5).component).toBeNull();
});

it.each([false, true])('checks product factors on a 19-element context (shared: %s)', shared => {
  const items = [row(1, 'X1', CstType.BASE, '', 'workers'), row(2, 'S1', CstType.STRUCTURED, 'ℬ(X1×ℬ(X1))', 'teams')];
  const result = project(items, shared ? [2] : [], 1, 'shift', 'en');
  const constraint = result.proposals.find(p => p.role === (shared ? 'sharedDomain' : 'domain'))!;
  const axis = result.proposals.find(p => p.role === 'axis')!;
  const context = Array.from({ length: 19 }, (_, i) => i + 1);
  const workers = Object.fromEntries([...context, 20].map(id => [id, String(id)]));
  for (const [value, expected] of [
    [[], 1],
    [[tuple([1, []]), tuple([2, [19]])], 1],
    [[tuple([20, []])], 0],
    [[tuple([1, [20]])], 0]
  ] as const) {
    const model = [
      { id: 1, type: 'basic', value: workers },
      { id: axis.id, type: 'shape:ℬℬ(*)', value: [context] },
      shared
        ? { id: 2, type: 'shape:ℬ(*×ℬ(*))', value: [...value] }
        : { id: 2, type: 'shape:ℬ(ℬ(*)×ℬ(*×ℬ(*)))', value: [tuple([context, [...value]])] }
    ];
    expect(evaluateCondition(result.items, model, constraint.id)).toBe(expected);
  }
});

it('checks a tuple with a nested set of pairs without expanding its domain', () => {
  const items = [row(1, 'X1', CstType.BASE, '', 'workers'), row(2, 'S1', CstType.STRUCTURED, 'X1×ℬ(X1×ℬ(X1))', 'team')];
  const result = project(items, [2], 1, 'shift', 'en');
  const axis = result.proposals.find(p => p.role === 'axis')!;
  const constraint = result.proposals.find(p => p.role === 'sharedDomain')!;
  const context = Array.from({ length: 19 }, (_, i) => i + 1);
  const workers = Object.fromEntries([...context, 20].map(id => [id, String(id)]));
  for (const id of [19, 20]) {
    const model = [
      { id: 1, type: 'basic', value: workers },
      { id: axis.id, type: 'shape:ℬℬ(*)', value: [context] },
      { id: 2, type: 'shape:*×ℬ(*×ℬ(*))', value: tuple([1, [tuple([2, [id]])]]) }
    ];
    expect(evaluateCondition(result.items, model, constraint.id)).toBe(Number(id === 19));
  }
});
