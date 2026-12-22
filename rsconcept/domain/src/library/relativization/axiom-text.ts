import { type AstNode } from '../../parsing';
import { TokenID } from '../../rslang';
import { parseRSLangExpression } from '../../rslang/api';
import { type Constituenta } from '../rsform';

import { type AxiomRole } from './engine';
import { type ProjectionOptions } from './index';
import { type ProposalFields } from './proposal-text';

// Quoted names denote one source value, even when the corresponding
// result term now names a family. Do not inflect an arbitrary quoted term.
const words = {
  ru: {
    quote: (s: string) => '«' + s + '»',
    value: (name: string, shared: boolean) => (shared ? 'общее значение ' : 'значение ') + name,
    context: 'контекст',
    subsets: '«все подмножества»',
    product: '«декартово произведение»',
    sharedRestriction: (name: string) =>
      `Аксиома допустимости общего значения. Родовая структура ${name} исключена из релятивизации. ` +
      'Одно и то же значение должно удовлетворять исходному ограничению в каждом контексте',
    localRestriction: (name: string) =>
      `Аксиома допустимости значения. Типизация родовой структуры ${name} после релятивизации не выражает все исходные ограничения. ` +
      'Аксиома проверяет их в каждом контексте',
    unique: (name: string, context: string) => ({
      definition_raw: `Каждому контексту ${context} соответствует ровно одно значение понятия ${name}`,
      convention:
        `Аксиома существования и единственности. В отношении для понятия ${name} каждому контексту должна соответствовать ровно одна пара. ` +
        'Если значение — множество, оно входит в пару целиком, даже когда оно пусто'
    }),
    domain: (name: string, context: string, bound: string, subset: boolean) =>
      `В каждом контексте ${context} ${name} ${subset ? 'включено в' : 'принадлежит'} ${bound}`
  },
  en: {
    quote: (s: string) => '“' + s + '”',
    value: (name: string, shared: boolean) => (shared ? 'the shared value of ' : 'the value of ') + name,
    context: 'context',
    subsets: 'subsets of',
    product: 'Cartesian product of',
    sharedRestriction: (name: string) =>
      `Shared value constraint axiom. The generic structure ${name} is excluded from relativization. ` +
      'The same value must satisfy the original constraint in every context',
    localRestriction: (name: string) =>
      `Value constraint axiom. The type of the generic structure ${name} no longer captures all the original constraints. ` +
      'This axiom checks them in every context',
    unique: (name: string, context: string) => ({
      definition_raw: `Each context ${context} has exactly one value for ${name}`,
      convention:
        `Existence and uniqueness axiom. The relation for ${name} must contain exactly one pair per context. ` +
        'A set counts as one value, even when empty'
    }),
    domain: (name: string, context: string, bound: string, subset: boolean) =>
      `For every context ${context}, ${name} ${subset ? 'is a subset of' : 'belongs to'} ${bound}`
  },
  fr: {
    quote: (s: string) => '« ' + s + ' »',
    value: (name: string, shared: boolean) => (shared ? 'la valeur commune de ' : 'la valeur de ') + name,
    context: 'contexte',
    subsets: 'sous-ensembles de',
    product: 'produit cartésien de',
    sharedRestriction: (name: string) =>
      `Axiome d’admissibilité de la valeur commune. La structure générique ${name} est exclue de la relativisation. ` +
      'La même valeur doit respecter la contrainte initiale dans chaque contexte',
    localRestriction: (name: string) =>
      `Axiome d’admissibilité de la valeur. Le type de la structure générique ${name} ne traduit plus toutes les contraintes initiales. ` +
      'Cet axiome les vérifie dans chaque contexte',
    unique: (name: string, context: string) => ({
      definition_raw: `À chaque contexte ${context} correspond une seule valeur pour ${name}`,
      convention:
        `Axiome d’existence et d’unicité. La relation pour ${name} doit contenir exactement un couple par contexte. ` +
        'Un ensemble compte comme une seule valeur, même s’il est vide'
    }),
    domain: (name: string, context: string, bound: string, subset: boolean) =>
      `Pour chaque contexte ${context}, ${name} ${subset ? 'est un sous-ensemble de' : 'appartient à'} ${bound}`
  }
};

export function proposeAxiom(
  role: AxiomRole,
  original: Constituenta,
  target: Constituenta,
  options: ProjectionOptions,
  sources: Map<string, Constituenta>,
  transfer: (value: string) => string
): { text: ProposalFields; unnamed: boolean } {
  const w = words[options.locale];
  let unnamed = false;
  function name(item: Constituenta) {
    const term = item.term_resolved.trim() || transfer(item.term_raw).trim();
    if (!term) unnamed = true;
    return w.quote(term || item.alias);
  }
  const context = options.contextName === w.context ? name(target) : w.quote(options.contextName);
  const subject = name(original);
  if (role === 'uniqueness') {
    return { text: { term_raw: '', ...w.unique(subject, context) }, unnamed };
  }

  const ast = parseRSLangExpression(original.definition_formal)!;
  const subset = ast.typeID === TokenID.BOOLEAN;
  const describe = (node: AstNode): string => {
    const literal = original.definition_formal.slice(node.from, node.to);
    const source = sources.get(literal);
    if (source) return name(source);
    const parts = node.children.map(describe).join(', ');
    if (node.typeID === TokenID.DECART) return w.product + ' (' + parts + ')';
    if (node.typeID === TokenID.BOOLEAN) return w.subsets + ' (' + parts + ')';
    return node.typeID === TokenID.NT_ENUMERATION ? '{' + parts + '}' : literal;
  };
  const shared = role === 'sharedDomain';
  const value = w.value(subject, shared);
  const bound = describe(subset ? ast.children[0] : ast);
  return {
    text: {
      term_raw: '',
      definition_raw: w.domain(value, context, bound, subset),
      convention: shared ? w.sharedRestriction(subject) : w.localRestriction(subject)
    },
    unnamed
  };
}
