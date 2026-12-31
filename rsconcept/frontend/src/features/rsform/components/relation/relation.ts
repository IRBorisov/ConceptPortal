import { globalTx } from '@/i18n';
import { type Constituenta, CstType, type RSForm } from '@rsconcept/domain/library';
import { analyzeConnectivity } from '@rsconcept/domain/library/oss-api';
import {
  analyzeConstituentType,
  generateAlias,
  resolveConstituentTextChange
} from '@rsconcept/domain/library/rsform-api';
import { RSLangAnalyzer, TypeID } from '@rsconcept/domain/rslang';

import { type CreateConstituentsBatchDTO, schemaCreateConstituentsBatch } from '../../backend/types';

import { analyzeAnswers, type Answers, independentAnswers, type Property, type Side } from './answers';
import { interpretation } from './interpretation';

export interface Role {
  item: Constituenta;
  group: number;
}

export function initialPair(roles: Role[], selection: number[]): [number, number] {
  const byId = new Map(roles.map(r => [r.item.id, r]));
  const selected = selection.map(id => byId.get(id)).filter(r => !!r);
  const first = selected[0] ?? roles[0];
  const second = selected.find(r => r.group !== first.group) ?? roles.find(r => r.group !== first.group);
  if (!second) throw Error('Two distinct components are required');
  return [first.item.id, second.item.id];
}

export function rolesInComponent(roles: Role[], id: number) {
  const group = roles.find(r => r.item.id === id)?.group;
  return roles.filter(r => r.group === group);
}

export function rolesFor(schema: RSForm): Role[] {
  const groups = new Map<number, number>();
  for (const { members } of analyzeConnectivity(schema).components) {
    for (const id of members) groups.set(id, members[0]);
  }
  return schema.items
    .filter(
      c =>
        groups.has(c.id) && c.effectiveType?.typeID === TypeID.collection && c.analysis.success && !c.is_type_mismatch
    )
    .map(item => ({ item, group: groups.get(item.id)! }));
}

export function propertyName(property: Property) {
  const names = {
    one: globalTx('tx.link.one'),
    full: globalTx('tx.link.full'),
    apart: globalTx('tx.link.apart'),
    equal: globalTx('tx.link.equal'),
    subset: globalTx('tx.link.subset'),
    overlap: globalTx('tx.link.overlap')
  };
  return names[property];
}

export function buildRelation(
  schema: RSForm,
  ids: [number, number],
  answers: Answers,
  term: string,
  convention: string
): CreateConstituentsBatchDTO {
  const options = rolesFor(schema);
  const roles = ids.map(id => options.find(r => r.item.id === id));
  const result = analyzeAnswers(answers);
  if (
    !roles[0] ||
    !roles[1] ||
    roles[0].group === roles[1].group ||
    !result.valid ||
    result.cells.some(c => c.source === 'open') ||
    !term.trim() ||
    !convention.trim()
  )
    throw Error('Invalid relation');
  const items: CreateConstituentsBatchDTO['items'] = [];
  const add = (type: CstType, definition: string, name: string, description = '', text = '') => {
    const alias = generateAlias(
      type,
      schema,
      items.map(i => i.alias)
    );
    items.push({
      alias,
      cst_type: type,
      definition_formal: definition,
      term_raw: name,
      convention: description,
      term_forms: [],
      crucial: false,
      definition_raw: text,
      typification_manual: '',
      value_is_property: false
    });
    return alias;
  };
  const concepts = [roles[0].item, roles[1].item];
  const domains = concepts.map(item => item.alias);
  const references = concepts.map(item => (item.term_resolved.trim() ? '@{' + item.alias + '|}' : item.alias));
  const s = add(CstType.STRUCTURED, 'ℬ(' + domains.join(' × ') + ')', term.trim(), convention.trim());
  const projections = references.map((reference, i) =>
    add(CstType.TERM, 'Pr' + (i + 1) + '(' + s + ')', globalTx('tx.link.active') + ' · ' + reference + ' · ' + s)
  );
  add(
    CstType.STATEMENT,
    domains.map((d, i) => '(' + projections[i] + ' ⊆ ' + d + ')').join(' & '),
    globalTx('tx.link.check') + ' · ' + s
  );
  const functions: Partial<Record<Side, string>> = {};
  for (const { index, property, side } of independentAnswers(answers)) {
    const domain = domains[side],
      proj = projections[side],
      v = side ? 'y' : 'x',
      x = v + '1',
      y = v + '2';
    const yes = answers[index] === 'require';
    let axiom: string;
    if (property === 'full') {
      const remainder = add(
        CstType.TERM,
        domain + ' \\ ' + proj,
        globalTx('tx.link.outside') + ' · ' + references[side] + ' · ' + s
      );
      axiom = remainder + (yes ? ' = ∅' : ' ≠ ∅');
    } else {
      const f = (functions[side] ??= add(
        CstType.FUNCTION,
        '[' + x + '∈' + domain + '] Pr' + (2 - side) + '(Fi' + (1 + side) + '[{' + x + '}](' + s + '))',
        (side ? globalTx('tx.link.inverse') : globalTx('tx.link.image')) + ' · ' + s
      ));
      const a = f + '[' + x + ']',
        b = f + '[' + y + ']';
      if (property === 'one') axiom = '∀' + x + '∈' + proj + ' (card(' + a + ')' + (yes ? ' = 1' : ' ≠ 1') + ')';
      else {
        const common = a + ' ∩ ' + b;
        const own = '((' + a + ' \\ ' + b + ') ≠ ∅) & ((' + b + ' \\ ' + a + ') ≠ ∅)';
        const condition = {
          apart: common + (yes ? ' = ∅' : ' ≠ ∅'),
          equal: a + (yes ? ' = ' : ' ≠ ') + b,
          subset: yes ? '(' + a + ' ⊂ ' + b + ') ∨ (' + b + ' ⊂ ' + a + ')' : '(' + a + ' = ' + b + ') ∨ (' + own + ')',
          overlap: yes
            ? '(' + common + ' ≠ ∅) & ' + own
            : '(' + common + ' = ∅) ∨ (' + a + ' ⊆ ' + b + ') ∨ (' + b + ' ⊆ ' + a + ')'
        }[property];
        axiom = '∀' + x + '∈' + proj + ' ∀' + y + '∈(' + proj + ' \\ {' + x + '}) (' + condition + ')';
      }
    }
    add(
      CstType.AXIOM,
      axiom,
      (yes ? globalTx('tx.link.require') : globalTx('tx.link.forbid')) +
        ' · ' +
        propertyName(property) +
        ' · ' +
        references[side] +
        ' · ' +
        s,
      '',
      interpretation(property, yes, references[side], references[1 - side])
    );
  }
  const analyzer = new RSLangAnalyzer();
  for (const id of schema.graph.topologicalOrder()) analyzeConstituentType(schema.cstByID.get(id)!, analyzer);
  for (const item of items) {
    if (!analyzeConstituentType(item, analyzer).parse.success) throw Error(item.alias);
  }
  return schemaCreateConstituentsBatch.parse({ items, insert_after: schema.items.at(-1)?.id ?? null });
}

export interface PreviewInput {
  schema: RSForm;
  ids: [number, number];
  answers: Answers;
  term: string;
  convention: string;
}

export function previewAxioms({ schema, ids, answers, term, convention }: PreviewInput) {
  // Blank header fields must not block inspection. Placeholders are never saved.
  const { items } = buildRelation(schema, ids, answers, term.trim() || '…', convention.trim() || '…');
  const start = schema.items.reduce((m, c) => Math.max(m, c.id), 0) + 1;
  const draft = items.map((item, i) => ({ ...item, id: start + i, term_resolved: '', definition_resolved: '' }));
  const context = schema.items.map(c => ({ ...c }));
  const all = [...context, ...draft];
  for (const row of draft) {
    resolveConstituentTextChange(all, row.id, {
      termChanged: true,
      termRawChanged: true,
      definitionRawChanged: true,
      clearTargetForms: false
    });
  }
  return draft;
}
