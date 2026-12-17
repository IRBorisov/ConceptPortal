import { type AstNode } from '../../parsing';
import { TokenID, TypeID } from '../../rslang';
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
    local: 'в данном контексте',
    shared: 'общее значение',
    context: 'контекст',
    subsets: '«все подмножества»',
    product: '«декартово произведение»',
    empty: 'Пустой набор тоже является значением. Отсутствие пары для контекста недопустимо.',
    single: 'Условие относится ко всему значению второй компоненты пары.',
    source: 'Исходное соглашение о понятии ',
    sharedRestriction: 'Общее значение должно удовлетворять ограничению одновременно во всех контекстах.',
    unique: (name: string, context: string, set: boolean) => [
      'Однозначность выбора ' + (set ? 'набора ' : 'значения ') + name + ' в контексте ' + context,
      'Для каждого допустимого контекста ' +
        context +
        ' существует ровно ' +
        (set ? 'один набор ' : 'одно значение ') +
        name +
        '.'
    ],
    domain: (name: string, context: string, bound: string, subset: boolean) => [
      (subset ? 'Включение ' : 'Принадлежность ') + name + (subset ? ' в ' : ' множеству ') + bound,
      'В каждом контексте ' +
        context +
        ' ' +
        name +
        (subset ? ' является подмножеством множества ' : ' является элементом множества ') +
        bound +
        '.'
    ]
  },
  en: {
    quote: (s: string) => '“' + s + '”',
    local: 'in this context',
    shared: 'shared value',
    context: 'context',
    subsets: 'subsets of',
    product: 'Cartesian product of',
    empty: 'The empty set counts as a value. A missing pair for a context is not allowed.',
    single: 'The condition applies to the entire second component of the pair.',
    source: 'Original convention for ',
    sharedRestriction: 'The shared value must satisfy the restriction in all contexts simultaneously.',
    unique: (name: string, context: string, set: boolean) => [
      'Unique ' + (set ? 'set ' : 'value ') + name + ' per context ' + context,
      'For every admissible context ' + context + ' there exists exactly one ' + (set ? 'set ' : 'value ') + name + '.'
    ],
    domain: (name: string, context: string, bound: string, subset: boolean) => [
      (subset ? 'Inclusion of ' : 'Membership of ') + name + ' in ' + bound,
      'In each context ' + context + ', ' + name + (subset ? ' is a subset of ' : ' is an element of ') + bound + '.'
    ]
  },
  fr: {
    quote: (s: string) => '« ' + s + ' »',
    local: 'dans ce contexte',
    shared: 'valeur commune',
    context: 'contexte',
    subsets: 'sous-ensembles de',
    product: 'produit cartésien de',
    empty: 'L’ensemble vide compte comme une valeur. L’absence de couple pour un contexte est interdite.',
    single: 'La condition porte sur la deuxième composante du couple dans son intégralité.',
    source: 'Convention initiale pour ',
    sharedRestriction: 'La valeur commune doit satisfaire la contrainte dans tous les contextes simultanément.',
    unique: (name: string, context: string, set: boolean) => [
      'Unicité de ' + (set ? 'l’ensemble ' : 'la valeur ') + name + ' par contexte ' + context,
      'Pour chaque contexte admissible ' +
        context +
        ', il existe ' +
        (set ? 'un et un seul ensemble ' : 'une et une seule valeur ') +
        name +
        '.'
    ],
    domain: (name: string, context: string, bound: string, subset: boolean) => [
      (subset ? 'Inclusion de ' : 'Appartenance de ') + name + (subset ? ' dans ' : ' à ') + bound,
      'Dans chaque contexte ' +
        context +
        ', ' +
        name +
        (subset ? ' est un sous-ensemble de ' : ' est un élément de ') +
        bound +
        '.'
    ]
  }
};

export function proposeAxiom(
  role: AxiomRole,
  original: Constituenta,
  target: Constituenta,
  options: ProjectionOptions,
  sources: Map<string, Constituenta>,
  localOrigins: Set<number | null>,
  transfer: (value: string) => string
): { text: ProposalFields; unnamed: boolean } {
  const w = words[options.locale];
  const conventions = new Set<string>();
  let unnamed = false;
  function name(item: Constituenta) {
    const term = item.term_resolved.trim() || transfer(item.term_raw).trim();
    if (!term) unnamed = true;
    const label = w.quote(term || item.alias);
    if (item.convention.trim()) conventions.add(w.source + label + '. ' + transfer(item.convention));
    return label;
  }
  const focus = name(target);
  const context = options.contextName === w.context ? focus : w.quote(options.contextName);
  const subject = name(original);
  const set = original.effectiveType?.typeID === TypeID.collection;
  const notes: string[] = [];
  let fields: string[];
  if (role === 'uniqueness') {
    fields = w.unique(subject, context, set);
    notes.push(w.single);
    if (set) notes.push(w.empty);
  } else {
    const ast = parseRSLangExpression(original.definition_formal)!;
    const subset = ast.typeID === TokenID.BOOLEAN;
    const describe = (node: AstNode): string => {
      const literal = original.definition_formal.slice(node.from, node.to);
      const source = sources.get(literal);
      if (source) {
        const label = name(source);
        return localOrigins.has(source.id) ? label + ' (' + w.local + ')' : label;
      }
      const parts = node.children.map(describe).join(', ');
      if (node.typeID === TokenID.DECART) return w.product + ' (' + parts + ')';
      if (node.typeID === TokenID.BOOLEAN) return w.subsets + ' (' + parts + ')';
      return node.typeID === TokenID.NT_ENUMERATION ? '{' + parts + '}' : literal;
    };
    const shared = role === 'sharedDomain';
    const value = subject + (shared ? ' (' + w.shared + ')' : '');
    const domain = subset ? ast.children[0] : ast;
    const bound = describe(domain);
    fields = w.domain(value, context, bound, subset);
    if (shared) notes.push(w.sharedRestriction);
  }
  const [term_raw, definition_raw] = fields;
  return { text: { term_raw, definition_raw, convention: [...notes, ...conventions].join('\n\n') }, unnamed };
}
