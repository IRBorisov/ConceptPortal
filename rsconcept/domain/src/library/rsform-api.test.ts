import { describe, expect, it } from 'vitest';

import { Graph } from '../graph';
import { RSErrorCode } from '../rslang/error';
import { RSLangAnalyzer } from '../rslang/semantic/analyzer';

import { RSDiagnosticCode } from './diagnostics';
import { type Constituenta, CstType, type RSForm } from './rsform';
import {
  analyzeSchemaConstituents,
  applyMappingToConstituents,
  buildFormalDependencyGraph,
  findCstByStructure,
  getAnalysisFor,
  normalizeExpression,
  validateAliasFormat
} from './rsform-api';

const emptySchema = {} as RSForm;

describe('validateAliasFormat', () => {
  it('accepts alias with type prefix and numeric suffix', () => {
    expect(validateAliasFormat('X1', CstType.BASE)).toBe(true);
    expect(validateAliasFormat('D12', CstType.TERM)).toBe(true);
  });

  it('rejects alias with wrong prefix for type', () => {
    expect(validateAliasFormat('D1', CstType.BASE)).toBe(false);
  });

  it('rejects alias without numeric suffix', () => {
    expect(validateAliasFormat('X', CstType.BASE)).toBe(false);
    expect(validateAliasFormat('XA', CstType.BASE)).toBe(false);
  });

  it('rejects duplicate-looking aliases with non-digit suffix', () => {
    expect(validateAliasFormat('X1a', CstType.BASE)).toBe(false);
  });
});

describe('getAnalysisFor', () => {
  it('rejects formal definition for basic sets with params', () => {
    const result = getAnalysisFor('Z', CstType.BASE, emptySchema, 'X1');
    expect(result.success).toBe(false);
    expect(result.errors[0]).toMatchObject({
      code: RSErrorCode.definitionNotAllowed,
      from: 0,
      to: 1,
      params: [CstType.BASE, 'X1']
    });
  });

  it('rejects formal definition for constants with params', () => {
    const result = getAnalysisFor('X1', CstType.CONSTANT, emptySchema, 'C1');
    expect(result.success).toBe(false);
    expect(result.errors[0]).toMatchObject({
      code: RSErrorCode.definitionNotAllowed,
      from: 0,
      to: 2,
      params: [CstType.CONSTANT, 'C1']
    });
  });

  it('upgrades to dependency cycle for unsaved draft that closes a cycle', () => {
    // Saved graph: F3 → P1 only (P1 does not yet reference F3).
    // Draft for P1 introduces F3, closing F3 ↔ P1 before Save.
    const analyzer = new RSLangAnalyzer();
    analyzer.addBase('X1');
    // F3 is untyped in the analyzer (as after a failed cycle parse), so P1's call fails.
    const items = [
      {
        id: 1,
        alias: 'X1',
        cst_type: CstType.BASE,
        definition_formal: '',
        diagnostics: []
      },
      {
        id: 2,
        alias: 'F3',
        cst_type: CstType.FUNCTION,
        definition_formal: '[σ∈X1] P1[σ]',
        diagnostics: []
      },
      {
        id: 3,
        alias: 'P1',
        cst_type: CstType.PREDICATE,
        definition_formal: '[σ∈X1] σ=σ',
        diagnostics: []
      }
    ] as unknown as Constituenta[];
    const graph = new Graph([
      [1, 2],
      [1, 3],
      [3, 2] // P1 → F3 from saved F3 definition
    ]);
    const schema = {
      items,
      graph,
      analyzer,
      cstByAlias: new Map(items.map(item => [item.alias, item])),
      cstByID: new Map(items.map(item => [item.id, item]))
    } as unknown as RSForm;

    const draft = '[σ∈X1] F3[σ]=F3[σ]';
    const result = getAnalysisFor(draft, CstType.PREDICATE, schema, 'P1');
    const cycleError = result.errors.find(error => error.code === RSDiagnosticCode.schemaDependencyCycle);
    expect(cycleError).toBeDefined();
    expect(cycleError!.params?.[0]).toContain('F3');
    expect(cycleError!.params?.[0]).toContain('P1');
  });
});

describe('applyMappingToConstituents', () => {
  it('updates formal expressions and terminological references', () => {
    const items = [
      {
        alias: 'X3',
        definition_formal: 'X1 = X2',
        typification_manual: 'ℬ(X1)',
        convention: 'X1 / @{X2|sing}',
        term_raw: '@{X1|sing}',
        definition_raw: '@{X2|sing}'
      }
    ];

    applyMappingToConstituents(items, { X1: 'X3', X2: 'X4' }, false);

    expect(items[0].definition_formal).toBe('X3 = X4');
    expect(items[0].typification_manual).toBe('ℬ(X3)');
    expect(items[0].term_raw).toBe('@{X3|sing}');
    expect(items[0].definition_raw).toBe('@{X4|sing}');
    expect(items[0].convention).toBe('X1 / @{X4|sing}');
  });

  it('updates aliases when changeAliases is true', () => {
    const items = [
      {
        alias: 'X1',
        definition_formal: 'X1',
        typification_manual: '',
        term_raw: '',
        definition_raw: ''
      }
    ];

    applyMappingToConstituents(items, { X1: 'X3' }, true);

    expect(items[0].alias).toBe('X3');
    expect(items[0].definition_formal).toBe('X3');
  });
});

describe('normalizeExpression', () => {
  it('normalizes spacing in derived definitions', () => {
    expect(normalizeExpression('1 = 2', CstType.TERM)).toBe('1=2');
  });

  it('returns null for basic sets', () => {
    expect(normalizeExpression('ℬ(X1)', CstType.STRUCTURED)).toBeNull();
  });
});

describe('findCstByStructure', () => {
  function makeProjectionChainSchema() {
    const s1 = { id: 1, alias: 'S1' };
    const d1 = { id: 2, alias: 'D1', spawner: 1, spawner_path: [0, 1] };
    const d2 = { id: 3, alias: 'D2', spawner: 2, spawner_path: [2] };
    const d3 = { id: 4, alias: 'D3', spawner: 3, spawner_path: [1] };
    const d4 = { id: 5, alias: 'D4', spawner: 4, spawner_path: [2] };
    const schema = {
      items: [s1, d1, d2, d3, d4],
      cstByID: new Map([
        [1, s1],
        [2, d1],
        [3, d2],
        [4, d3],
        [5, d4]
      ])
    } as unknown as RSForm;
    return { schema, s1, d1, d2, d3, d4 };
  }

  it('resolves chain of relative projection paths to root target', () => {
    const { schema, s1, d2 } = makeProjectionChainSchema();

    expect(findCstByStructure(schema, s1, [0, 1, 2] as never)).toBe(d2);
  });

  it('resolves a four-step projection chain from the root structure', () => {
    const { schema, s1, d1, d2, d3, d4 } = makeProjectionChainSchema();

    expect(findCstByStructure(schema, s1, [0, 1] as never)).toBe(d1);
    expect(findCstByStructure(schema, s1, [0, 1, 2] as never)).toBe(d2);
    expect(findCstByStructure(schema, s1, [0, 1, 2, 1] as never)).toBe(d3);
    expect(findCstByStructure(schema, s1, [0, 1, 2, 1, 2] as never)).toBe(d4);
    expect(findCstByStructure(schema, s1, [0, 1, 2, 2] as never)).toBeNull();
  });
});

describe('analyzeSchemaConstituents', () => {
  function makeItem(id: number, alias: string, cst_type: CstType, definition_formal: string) {
    return { id, alias, cst_type, definition_formal, typification_manual: '' } as Constituenta;
  }

  it('links nested reductions to a spawner with ID zero', () => {
    const source = makeItem(0, 'S1', CstType.STRUCTURED, 'ℬ(Z×ℬ(Z×Z))');
    const projection = makeItem(1, 'D1', CstType.TERM, 'Pr2(S1)');
    const reduction = makeItem(2, 'D2', CstType.TERM, 'red(D1)');
    const items = [source, projection, reduction];
    const schema = {
      items,
      graph: buildFormalDependencyGraph(items),
      cstByID: new Map(items.map(cst => [cst.id, cst])),
      cstByAlias: new Map(items.map(cst => [cst.alias, cst])),
      analyzer: new RSLangAnalyzer()
    };

    analyzeSchemaConstituents(schema);
    expect(projection).toMatchObject({ spawner: 0, spawner_alias: 'S1', spawner_path: [0, 2] });
    expect(reduction).toMatchObject({ spawner: 0, spawner_alias: 'S1', spawner_path: [0, 2, 0] });
    expect(source.spawn).toEqual([1, 2]);
    expect(source.spawn_alias).toEqual(['D1', 'D2']);

    analyzeSchemaConstituents(schema);
    expect(source.spawn).toEqual([1, 2]);
    expect(source.spawn_alias).toEqual(['D1', 'D2']);
  });
});
