/**
 * Module: API for OperationSystem.
 */

import { Graph } from '../graph';
import { type AliasMapping, applyAliasMapping, applyTypificationMapping, isSetTypification } from '../rslang/api';
import { labelType } from '../rslang/labels';
import { extractBases } from '../rslang/semantic/typification-api';

import { formatDependencyCycle } from './diagnostics';
import { type LibraryItem } from './library';
import { NodeType, type OperationSchema, type SubstitutionErrorDescription, SubstitutionErrorType } from './oss';
import { type Constituenta, CstClass, CstType, type RSForm, type Substitution } from './rsform';
import { type FormalOrderFields } from './rsform-api';

export {
  analyzeConnectivity,
  analyzeDefinition,
  analyzeInheritance,
  analyzePlacement,
  connectivitySteps,
  type Placement,
  type PlacementLimit,
  placementOperations,
  placementSteps
} from './oss-analysis';

const STARTING_SUB_INDEX = 900; // max semantic index for starting substitution

export function constructNodeID(type: NodeType, itemID: number): string {
  return type === NodeType.OPERATION ? 'o' + String(itemID) : 'b' + String(itemID);
}

/** Sorts library items relevant for the specified {@link OperationSchema}. */
export function sortItemsForOSS(oss: OperationSchema, items: readonly LibraryItem[]): LibraryItem[] {
  const result = items.filter(item => item.location === oss.location);
  for (const item of items) {
    if (item.visible && item.owner === oss.owner && !result.includes(item)) {
      result.push(item);
    }
  }
  for (const item of items) {
    if (item.visible && !result.includes(item)) {
      result.push(item);
    }
  }
  for (const item of items) {
    if (!result.includes(item)) {
      result.push(item);
    }
  }
  return result;
}

type CrossMapping = Map<number, AliasMapping>;

/** Validator for Substitution table. */
export class SubstitutionValidator {
  public errors: SubstitutionErrorDescription[] = [];
  public readonly functionStructureWarnings = new Set<Substitution>();
  public suggestions: Substitution[] = [];

  private schemas: RSForm[];
  private substitutions: Substitution[];
  private constituents = new Set<number>();
  private originals = new Set<number>();
  private mapping: CrossMapping = new Map();

  private cstByID = new Map<number, Constituenta>();
  private schemaByID = new Map<number, RSForm>();
  private schemaByCst = new Map<number, RSForm>();

  constructor(schemas: RSForm[], substitutions: Substitution[]) {
    this.schemas = schemas;
    this.substitutions = substitutions;
    if (schemas.length === 0) {
      return;
    }

    for (const schema of schemas) {
      this.schemaByID.set(schema.id, schema);
      this.mapping.set(schema.id, {});
      for (const item of schema.items) {
        this.cstByID.set(item.id, item);
        this.schemaByCst.set(item.id, schema);
      }
    }
    if (substitutions.length === 0) {
      return;
    }
    let index = STARTING_SUB_INDEX;
    for (const item of substitutions) {
      this.constituents.add(item.original);
      this.constituents.add(item.substitution);
      this.originals.add(item.original);
      const original = this.cstByID.get(item.original);
      const substitution = this.cstByID.get(item.substitution);
      if (!original || !substitution) {
        return;
      }
      index++;
      const newAlias = `${substitution.alias[0]}${index}`;
      this.mapping.get(original.schema)![original.alias] = newAlias;
      this.mapping.get(substitution.schema)![substitution.alias] = newAlias;
    }
  }

  public validate({ allowFunctionStructure = false } = {}): boolean {
    this.errors = [];
    this.functionStructureWarnings.clear();
    this.suggestions = [];
    this.calculateSuggestions();
    if (this.substitutions.length === 0) {
      return true;
    }
    if (!this.checkTypes(allowFunctionStructure)) {
      return false;
    }
    if (!this.checkTypificationCycles()) {
      return false;
    }
    if (!this.checkDefinitionCycles()) {
      return false;
    }
    if (!this.checkSubstitutions()) {
      return false;
    }
    return true;
  }

  private calculateSuggestions(): void {
    const candidates = new Map<number, string>();
    const minors = new Set<number>();
    const schemaByCst = new Map<number, RSForm>();
    for (const schema of this.schemas) {
      for (const cst of schema.items) {
        if (this.originals.has(cst.id)) {
          continue;
        }
        if (cst.cst_class === CstClass.BASIC || cst.definition_formal.length === 0) {
          continue;
        }
        const inputs = schema.graph.at(cst.id)!.inputs;
        if (inputs.some(id => !this.constituents.has(id))) {
          continue;
        }
        if (inputs.some(id => this.originals.has(id))) {
          minors.add(cst.id);
        }
        candidates.set(
          cst.id,
          applyAliasMapping(cst.definition_formal, this.mapping.get(schema.id)!).replace(/\s+/g, '')
        );
        schemaByCst.set(cst.id, schema);
      }
    }
    for (const [key1, value1] of candidates) {
      for (const [key2, value2] of candidates) {
        if (key1 >= key2) {
          continue;
        }
        if (schemaByCst.get(key1) === schemaByCst.get(key2)) {
          continue;
        }
        if (value1 != value2) {
          continue;
        }
        if (minors.has(key2)) {
          this.suggestions.push({
            original: key2,
            substitution: key1
          });
        } else {
          this.suggestions.push({
            original: key1,
            substitution: key2
          });
        }
      }
    }
  }

  private checkTypes(allowFunctionStructure: boolean): boolean {
    for (const item of this.substitutions) {
      const original = this.cstByID.get(item.original);
      const substitution = this.cstByID.get(item.substitution);
      if (!original || !substitution) {
        return this.reportError(SubstitutionErrorType.invalidIDs, []);
      }
      if (
        substitution.analysis &&
        original.analysis &&
        (!original.analysis.success || !substitution.analysis.success)
      ) {
        return this.reportError(SubstitutionErrorType.incorrectCst, [substitution.alias, original.alias]);
      }
      if (
        allowFunctionStructure &&
        ((original.cst_type === CstType.FUNCTION && substitution.cst_type === CstType.STRUCTURED) ||
          (original.cst_type === CstType.STRUCTURED && substitution.cst_type === CstType.FUNCTION))
      ) {
        this.functionStructureWarnings.add(item);
        continue;
      }
      switch (substitution.cst_type) {
        case CstType.NOMINAL: {
          if (original.cst_type !== CstType.NOMINAL) {
            return this.reportError(SubstitutionErrorType.invalidNominal, [substitution.alias, original.alias]);
          }
          break;
        }
        case CstType.BASE: {
          if (
            original.cst_type !== CstType.BASE &&
            original.cst_type !== CstType.CONSTANT &&
            original.cst_type !== CstType.NOMINAL
          ) {
            return this.reportError(SubstitutionErrorType.invalidBasic, [substitution.alias, original.alias]);
          }
          break;
        }

        case CstType.CONSTANT: {
          if (original.cst_type !== CstType.CONSTANT) {
            return this.reportError(SubstitutionErrorType.invalidConstant, [substitution.alias, original.alias]);
          }
          break;
        }

        case CstType.AXIOM:
        case CstType.STATEMENT: {
          if (original.cst_type !== CstType.AXIOM && original.cst_type !== CstType.STATEMENT) {
            return this.reportError(SubstitutionErrorType.invalidClasses, [substitution.alias, original.alias]);
          }
          break;
        }

        case CstType.FUNCTION: {
          if (original.cst_type !== CstType.FUNCTION) {
            return this.reportError(SubstitutionErrorType.invalidClasses, [substitution.alias, original.alias]);
          }
          break;
        }
        case CstType.PREDICATE: {
          if (original.cst_type !== CstType.PREDICATE) {
            return this.reportError(SubstitutionErrorType.invalidClasses, [substitution.alias, original.alias]);
          }
          break;
        }

        case CstType.TERM:
        case CstType.STRUCTURED: {
          if (
            original.cst_type !== CstType.TERM &&
            original.cst_type !== CstType.STRUCTURED &&
            original.cst_type !== CstType.BASE
          ) {
            return this.reportError(SubstitutionErrorType.invalidClasses, [substitution.alias, original.alias]);
          }
          break;
        }
      }
    }
    return true;
  }

  /**
   * Detect cycles among base/constant sets implied by typifications of non-base
   * constituents under the substitution table.
   */
  private checkTypificationCycles(): boolean {
    const graph = new Graph();
    for (const schema of this.schemas) {
      for (const cst of schema.items) {
        if (cst.cst_type === CstType.BASE || cst.cst_type === CstType.CONSTANT) {
          graph.addNode(cst.id);
        }
      }
    }
    for (const item of this.substitutions) {
      const original = this.cstByID.get(item.original)!;
      const substitution = this.cstByID.get(item.substitution)!;
      for (const cst of [original, substitution]) {
        if (cst.cst_type === CstType.BASE || cst.cst_type === CstType.CONSTANT) {
          continue;
        }
        graph.addNode(cst.id);
        if (cst.effectiveType === null) {
          continue;
        }
        const parents = extractBases(cst.effectiveType);
        if (parents.size === 0) {
          continue;
        }
        const schema = this.schemaByID.get(cst.schema)!;
        for (const alias of parents) {
          const parent = schema.cstByAlias.get(alias);
          if (parent) {
            graph.addEdge(parent.id, cst.id);
          }
        }
      }
      graph.addEdge(substitution.id, original.id);
    }
    const cycle = graph.findCycle();
    if (cycle !== null) {
      const cycleMsg = cycle
        .map(id => {
          const cst = this.cstByID.get(id)!;
          const schema = this.schemaByID.get(cst.schema)!;
          return `[${schema.alias}]-${cst.alias}`;
        })
        .join(', ');
      return this.reportError(SubstitutionErrorType.typificationCycle, [cycleMsg]);
    }
    return true;
  }

  /**
   * Detect logical cycles in formal definitions after applying the substitution table
   * (e.g. D16 := F2[D15] with identification D15 → D16 yields D16 := F2[D16]).
   */
  private checkDefinitionCycles(): boolean {
    const graph = new Graph();
    for (const schema of this.schemas) {
      for (const [id, node] of schema.graph.nodes) {
        graph.addNode(id);
        for (const output of node.outputs) {
          graph.addEdge(id, output);
        }
      }
    }

    const deleted = new Map<number, number>();
    for (const item of this.substitutions) {
      deleted.set(item.original, item.substitution);
    }
    const resolve = (id: number): number => deleted.get(id) ?? id;

    const result = new Graph();
    for (const id of graph.nodes.keys()) {
      if (!deleted.has(id)) {
        result.addNode(id);
      }
    }
    for (const substitutionId of deleted.values()) {
      result.addNode(substitutionId);
    }

    for (const [id, node] of graph.nodes) {
      for (const output of node.outputs) {
        if (deleted.has(output)) {
          continue;
        }
        result.addEdge(resolve(id), output);
      }
    }

    const cycle = result.findCycle();
    if (cycle !== null) {
      const aliases = cycle.map(id => {
        const cst = this.cstByID.get(id);
        if (!cst) {
          return String(id);
        }
        if (this.schemas.length > 1) {
          const schema = this.schemaByID.get(cst.schema);
          return schema ? `[${schema.alias}]-${cst.alias}` : cst.alias;
        }
        return cst.alias;
      });
      return this.reportError(SubstitutionErrorType.definitionCycle, [formatDependencyCycle(aliases)]);
    }
    return true;
  }

  private checkSubstitutions(): boolean {
    const baseMappings = this.prepareBaseMappings();
    const typeMappings = this.calculateSubstituteMappings(baseMappings);
    if (typeMappings === null) {
      return false;
    }
    for (const item of this.substitutions) {
      if (this.functionStructureWarnings.has(item)) {
        continue;
      }
      const original = this.cstByID.get(item.original)!;
      if (
        original.cst_type === CstType.BASE ||
        original.cst_type === CstType.CONSTANT ||
        original.cst_type === CstType.NOMINAL
      ) {
        continue;
      }
      const substitution = this.cstByID.get(item.substitution)!;
      if (original.cst_type === substitution.cst_type && original.cst_class !== CstClass.BASIC) {
        if (!this.checkEqual(original, substitution)) {
          this.reportError(SubstitutionErrorType.unequalExpressions, [substitution.alias, original.alias]);
          // Note: do not interrupt the validation process. Only warn about the problem.
        }
      }

      if (original.analysis.success !== substitution.analysis.success) {
        return this.reportError(SubstitutionErrorType.unequalTypification, [substitution.alias, original.alias]);
      }
      if (!original.analysis.success || !substitution.analysis.success) {
        continue;
      }

      const originalType = applyTypificationMapping(
        applyAliasMapping(labelType(original.effectiveType), baseMappings.get(original.schema)!),
        typeMappings
      );
      const substitutionType = applyTypificationMapping(
        applyAliasMapping(labelType(substitution.effectiveType), baseMappings.get(substitution.schema)!),
        typeMappings
      );
      if (originalType !== substitutionType) {
        return this.reportError(SubstitutionErrorType.unequalTypification, [substitution.alias, original.alias]);
      }
    }
    return true;
  }

  private prepareBaseMappings(): CrossMapping {
    const result: CrossMapping = new Map();
    let baseCount = 0;
    let constCount = 0;
    for (const schema of this.schemas) {
      const mapping: AliasMapping = {};
      for (const cst of schema.items) {
        if (cst.cst_type === CstType.BASE) {
          baseCount++;
          mapping[cst.alias] = `X${baseCount}`;
        } else if (cst.cst_type === CstType.CONSTANT) {
          constCount++;
          mapping[cst.alias] = `C${constCount}`;
        }
        result.set(schema.id, mapping);
      }
    }
    return result;
  }

  private calculateSubstituteMappings(baseMappings: CrossMapping): AliasMapping | null {
    const result: AliasMapping = {};
    const processed = new Set<string>();
    for (const item of this.substitutions) {
      const original = this.cstByID.get(item.original)!;
      if (original.cst_type !== CstType.BASE && original.cst_type !== CstType.CONSTANT) {
        continue;
      }
      const originalAlias = baseMappings.get(original.schema)![original.alias];

      const substitution = this.cstByID.get(item.substitution)!;
      let substitutionText = '';
      if (substitution.cst_type === original.cst_type || !substitution.effectiveType) {
        substitutionText = baseMappings.get(substitution.schema)![substitution.alias];
      } else {
        const typeText = labelType(substitution.effectiveType);
        substitutionText = applyAliasMapping(typeText, baseMappings.get(substitution.schema)!);
        substitutionText = applyTypificationMapping(substitutionText, result);
        if (!isSetTypification(substitutionText)) {
          this.reportError(SubstitutionErrorType.baseSubstitutionNotSet, [substitution.alias, typeText]);
          return null;
        }
        if (substitutionText.includes('×') || substitutionText.startsWith('ℬℬ')) {
          substitutionText = substitutionText.slice(1);
        } else {
          substitutionText = substitutionText.slice(2, -1);
        }
      }
      for (const prevAlias of processed) {
        result[prevAlias] = applyTypificationMapping(result[prevAlias], { [originalAlias]: substitutionText });
      }
      result[originalAlias] = substitutionText;
      processed.add(originalAlias);
    }
    return result;
  }

  private checkEqual(
    left: FormalOrderFields & { schema: number },
    right: FormalOrderFields & { schema: number }
  ): boolean {
    const schema1 = this.schemaByID.get(left.schema)!;
    const inputs1 = schema1.graph.at(left.id)!.inputs;
    if (inputs1.some(id => !this.constituents.has(id))) {
      return false;
    }
    const schema2 = this.schemaByID.get(right.schema)!;
    const inputs2 = schema2.graph.at(right.id)!.inputs;
    if (inputs2.some(id => !this.constituents.has(id))) {
      return false;
    }
    const expression1 = applyAliasMapping(left.definition_formal, this.mapping.get(schema1.id)!);
    const expression2 = applyAliasMapping(right.definition_formal, this.mapping.get(schema2.id)!);
    return expression1.replace(/\s+/g, '') === expression2.replace(/\s+/g, '');
  }

  private reportError(code: SubstitutionErrorType, params: string[]): boolean {
    this.errors.push({
      code,
      params
    });
    return false;
  }
}

/** Filter relocate candidates from gives schema. */
export function getRelocateCandidates(
  source: number,
  destination: number,
  schema: RSForm,
  oss: OperationSchema
): Constituenta[] {
  const destinationSchema = oss.operationByID.get(destination)?.result;
  if (!destinationSchema) {
    return [];
  }
  const node = oss.graph.at(source);
  if (!node) {
    return [];
  }

  if (node.outputs.includes(destination)) {
    return schema.items;
  }

  const addedCst = schema.items.filter(item => !item.is_inherited).map(cst => cst.id);

  const unreachableBases: number[] = [];
  for (const cst of schema.items.filter(item => item.is_inherited)) {
    if (cst.parent_schema == destinationSchema) {
      continue;
    }
    const parent = schema.inheritance.find(item => item.child === cst.id && item.child_source === cst.schema)?.parent;
    if (parent) {
      const original = oss.substitutions.find(sub => sub.substitution === parent)?.original;
      if (original) {
        continue;
      }
    }
    unreachableBases.push(cst.id);
  }
  const unreachable = schema.graph.expandAllOutputs(unreachableBases);
  return schema.items.filter(
    cst => cst.parent_schema === destinationSchema || (addedCst.includes(cst.id) && !unreachable.includes(cst.id))
  );
}
