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
    local: 'в данном контексте',
    shared: 'общее значение',
    context: 'контекст',
    subsets: '«все подмножества»',
    product: '«декартово произведение»',
    sharedRestriction: (name: string) =>
      `Родовая структура ${name} включена в список исключений релятивизации, поэтому её значение общее для всех контекстов. ` +
      'Её область определения зависит от контекста. Аксиома требует, чтобы общее значение было определено в каждом контексте',
    localRestriction: (name: string) =>
      `При релятивизации формальное определение родовой структуры ${name} больше не выражает все исходные ограничения. ` +
      'Аксиома восстанавливает их для каждого контекста',
    unique: (name: string, context: string) => ({
      definition_raw: `Для каждого допустимого контекста ${context} сущность ${name} единственна`,
      convention:
        `Сущность ${name} не входит в список исключений релятивизации, поэтому её значение задают отдельно для каждого контекста. ` +
        'Аксиома гарантирует, что по контексту можно однозначно определить это значение'
    }),
    domain: (name: string, context: string, bound: string, subset: boolean) =>
      `В каждом контексте ${context} сущность ${name} является ${subset ? 'подмножеством' : 'элементом'} множества ${bound}`
  },
  en: {
    quote: (s: string) => '“' + s + '”',
    local: 'in this context',
    shared: 'shared value',
    context: 'context',
    subsets: 'subsets of',
    product: 'Cartesian product of',
    sharedRestriction: (name: string) =>
      `The generic structure ${name} is excluded from relativization, so it has one shared value across all contexts. ` +
      'Its domain depends on the context, so the axiom requires the shared value to be defined in every context',
    localRestriction: (name: string) =>
      `After relativization, the formal definition of the generic structure ${name} no longer captures all the original constraints. ` +
      'The axiom restores them for each context',
    unique: (name: string, context: string) => ({
      definition_raw: `For every admissible context ${context}, the entity ${name} is unique`,
      convention:
        `The entity ${name} is not excluded from relativization, so its value is specified separately for each context. ` +
        'The axiom ensures that each context uniquely determines this value'
    }),
    domain: (name: string, context: string, bound: string, subset: boolean) =>
      `In each context ${context}, ${name} is ${subset ? 'a subset' : 'an element'} of ${bound}`
  },
  fr: {
    quote: (s: string) => '« ' + s + ' »',
    local: 'dans ce contexte',
    shared: 'valeur commune',
    context: 'contexte',
    subsets: 'sous-ensembles de',
    product: 'produit cartésien de',
    sharedRestriction: (name: string) =>
      `La structure générique ${name} est exclue de la relativisation. Sa valeur est donc commune à tous les contextes. ` +
      'Son domaine dépend du contexte, et l’axiome impose que la valeur commune soit définie dans chaque contexte',
    localRestriction: (name: string) =>
      `Après la relativisation, la définition formelle de la structure générique ${name} ne traduit plus toutes les contraintes initiales. ` +
      'L’axiome les rétablit pour chaque contexte',
    unique: (name: string, context: string) => ({
      definition_raw: `Pour chaque contexte admissible ${context}, l’entité ${name} est unique`,
      convention:
        `L’entité ${name} ne figure pas dans la liste des exclusions de la relativisation. Sa valeur est donc définie pour chaque contexte. ` +
        'L’axiome garantit que chaque contexte détermine cette valeur de manière unique'
    }),
    domain: (name: string, context: string, bound: string, subset: boolean) =>
      `Dans chaque contexte ${context}, ${name} est un ${subset ? 'sous-ensemble' : 'élément'} de ${bound}`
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
