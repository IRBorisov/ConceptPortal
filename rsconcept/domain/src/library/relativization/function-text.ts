import { type AstNode, getNodeText, visitAstDFS } from '../../parsing';
import { TokenID, TypeID } from '../../rslang';
import { parseRSLangExpression } from '../../rslang/api';
import { type Constituenta, CstType } from '../rsform';

import { type TransformedConstituent } from './engine';
import { type ComponentOrigin, type ProjectionOptions } from './index';
import { type ProposalFields } from './proposal-text';

export interface Evidence {
  parameters: { name: string; domain: string; inBody: boolean; selects: string[] }[];
  calls: { name: string; args: string[] }[];
  reason?: 'name' | 'component' | 'parameter' | 'meaning';
  subject: string;
}

function mentions(node: AstNode, name: string) {
  let found = false;
  visitAstDFS(node, child => {
    if (child.typeID === TokenID.ID_LOCAL && getNodeText(child) === name) found = true;
  });
  return found;
}

function inspect(root: AstNode, subject: string, text: (node: AstNode) => string): Evidence {
  const args = root.typeID === TokenID.NT_FUNC_DEFINITION ? root.children[0].children : [];
  const parameters = args.map((arg, index) => {
    const name = getNodeText(arg.children[0]);
    return {
      name,
      domain: text(arg.children[1]),
      inBody: mentions(root.children[1], name),
      selects: args
        .slice(index + 1)
        .filter(next => mentions(next.children[1], name))
        .map(next => getNodeText(next.children[0]))
    };
  });
  const calls: Evidence['calls'] = [];
  visitAstDFS(root, node => {
    if (node.typeID === TokenID.NT_FUNC_CALL)
      calls.push({ name: getNodeText(node.children[0]), args: node.children.slice(1).map(child => text(child)) });
  });
  return { parameters, calls, subject };
}

// Templates describe the operation when no verified subject-specific wording is available.
const generic = {
  ru: {
    fallback: 'Значение функции',
    choose: 'В контексте «{context}» аргументы выбирают в порядке объявления.',
    card: 'Подсчитывает элементы множества',
    intersection: 'Выбирает общие элементы множеств',
    reduction: 'Объединяет множества из',
    projection: 'Выбирает компоненту',
    call: 'Возвращает результат вызова',
    other: 'Вычисляет значение выражения',
    singleton: 'Допустим единственный аргумент'
  },
  en: {
    fallback: 'Function value',
    choose: 'In the selected context “{context}”, choose arguments in declaration order.',
    card: 'Counts the elements of',
    intersection: 'Selects the elements common to',
    reduction: 'Takes the union of the sets in',
    projection: 'Selects the component',
    call: 'Returns the value of the call',
    other: 'Evaluates the expression',
    singleton: 'The only admissible argument satisfies'
  },
  fr: {
    fallback: 'Valeur de la fonction',
    choose: 'Dans le contexte « {context} », choisir les arguments dans l’ordre de déclaration.',
    card: 'Compte les éléments de',
    intersection: 'Sélectionne les éléments communs à',
    reduction: 'Réunit les ensembles de',
    projection: 'Sélectionne la composante',
    call: 'Renvoie le résultat de l’appel',
    other: 'Calcule la valeur de',
    singleton: 'Le seul argument admissible vérifie'
  }
};

// The counted variable must range over sets of individuals along the selected context path.
function inspectCount(
  computed: Constituenta,
  parameters: Evidence['parameters'],
  projected: Map<string, TransformedConstituent>
) {
  const type = computed.effectiveType;
  if (type?.typeID !== TypeID.function || !computed.analysis.success) return null;
  const counted = type.args.at(-1)?.type;
  if (counted?.typeID !== TypeID.collection || counted.base.typeID !== TypeID.basic) return null;
  const first = projected.get(parameters[0].domain);
  const direct = first?.role === 'axis' && parameters.every((p, i) => !i || p.domain === parameters[i - 1].name);
  return { direct, origin: projected.get(counted.base.baseID)?.origin };
}

function isStationPath(target: Constituenta, path: readonly number[], originals: Map<string, Constituenta>) {
  const type = target.effectiveType;
  if (type?.typeID !== TypeID.collection || type.base.typeID !== TypeID.tuple) return false;
  const factors = type.base.factors;
  const station = factors[0];
  if (factors.length !== 3 || station.typeID !== TypeID.basic || path[0] !== 0) return false;
  if (!/станци/iu.test(originals.get(station.baseID)?.term_raw ?? '')) return false;
  return (
    factors
      .slice(1)
      .every(
        t => t.typeID === TypeID.collection && t.base.typeID === TypeID.basic && t.base.baseID === station.baseID
      ) &&
    ((path.length === 2 && [1, 2, 3].includes(path[1])) ||
      (path.length === 3 && [2, 3].includes(path[1]) && path[2] === 0))
  );
}

/** Read the actual projected tree. The text layer never allocates or removes parameters. */
export function describeFunction(
  row: TransformedConstituent,
  computed: Constituenta,
  proposal: ProposalFields,
  source: ProposalFields,
  component: ComponentOrigin | null,
  options: ProjectionOptions,
  originals: Map<string, Constituenta>,
  projected: Map<string, TransformedConstituent>,
  blocked?: string[]
): Evidence | undefined {
  if (!['condition', 'family', 'callable', 'accessor'].includes(row.role)) return;
  const root = parseRSLangExpression(row.definition_formal);
  if (!root || root.hasError) return;
  const { locale, contextName } = options;
  const context = contextName.toLowerCase();
  const subject = source.term_raw.trim();
  const text = (node: AstNode) => row.definition_formal.slice(node.from, node.to);
  const evidence = inspect(root, subject, text);
  const { parameters } = evidence;
  const body = parameters.length ? root.children[1] : root;
  const target = [...originals.values()].find(item => item.id === options.target)!;
  const term = (item?: Constituenta) => (item?.term_resolved || item?.term_raw || '').toLowerCase();
  const write = (name: string, definition: string, convention = source.convention) => {
    Object.assign(proposal, { term_raw: name, definition_raw: definition, convention });
    return evidence;
  };
  if (row.role === 'condition') {
    const comparison = root.children.at(-1);
    if (
      locale === 'ru' &&
      context === 'смена' &&
      /квалифицированн/iu.test(subject) &&
      comparison?.typeID === TokenID.NOTEQUAL &&
      comparison.children[1].typeID === TokenID.LIT_EMPTYSET
    ) {
      const left = comparison.children[0];
      const callee = left.typeID === TokenID.NT_FUNC_CALL ? projected.get(text(left.children[0])) : undefined;
      if (
        callee?.role !== 'family' ||
        !/квалифицирован/iu.test(term([...originals.values()].find(item => item.id === callee.origin)))
      ) {
        evidence.reason = 'meaning';
        return evidence;
      }
      return write(
        'Наличие квалифицированного работника в каждой смене',
        'В каждой смене есть хотя бы один квалифицированный участник.'
      );
    }
    return evidence;
  }
  if (row.role === 'accessor') {
    if (locale === 'ru' && context === 'смена')
      return write(
        'Извлечение значения для заданной смены',
        'Для заданной смены и отношения выбирает значение, сопоставленное этой смене.',
        'Для смены нужна ровно одна пара. Пустой набор во второй компоненте допустим. При отсутствии пары или нескольких значениях извлечение не определено.'
      );
    return evidence;
  }
  const words = generic[locale];
  const selected = text(body.children[0] ?? body);
  const countContext = body.typeID === TokenID.CARD && selected === parameters.at(-1)?.name;
  const isShift = /смен/iu.test(subject) || /смен/iu.test(term(target));
  const count = countContext && parameters.length ? inspectCount(computed, parameters, projected) : null;
  if (count) {
    const individuals = term([...originals.values()].find(item => item.id === count.origin));
    if (
      parameters.length === 1 &&
      count.direct &&
      locale === 'en' &&
      context === 'shift' &&
      /worker/i.test(individuals)
    )
      return write('Number of workers in the selected shift', 'Counts the workers in the selected shift.');
    if (
      parameters.length === 1 &&
      count.direct &&
      locale === 'fr' &&
      context === 'équipe' &&
      /travailleur/i.test(individuals)
    )
      return write('Nombre de travailleurs dans l’équipe choisie', 'Compte les travailleurs de l’équipe choisie.');
    if (
      locale === 'ru' &&
      /вершин/iu.test(term(target)) &&
      target.cst_type === CstType.BASE &&
      (parameters.length === 1 || (blocked?.length && parameters[1]))
    ) {
      const equality = blocked?.length ? parameters[1].name + '=' + parameters[0].name + '.' : '';
      if (equality) evidence.reason = 'parameter';
      return write(
        'Число вершин в заданном наборе',
        'Определяет число вершин в выбранном наборе.',
        equality || source.convention
      );
    }
    if (locale === 'ru' && isShift && /работник/iu.test(individuals)) {
      if (count.direct && parameters.length === 1 && context === 'смена')
        return write('Численность смены', 'Для заданной смены определяет число работников в её составе.');
      if (count.direct && parameters.length === 2 && context === 'план')
        return write(
          'Численность смены из заданного плана',
          'В заданном плане выбирают смену и определяют число её участников.'
        );
      if (count.direct && parameters.length === 3 && context === 'подборка планов' && /план/iu.test(subject))
        return write(
          'Численность смены из выбранного плана',
          'В подборке выбирают план, в нём смену и считают её участников.'
        );
      if (parameters.length === 2 && parameters[0].selects.length && /распределени/iu.test(context))
        return write(
          'Численность смены, допустимой при заданном распределении',
          'По распределению определяют множество смен, выбирают смену и считают её участников.'
        );
    }
  }
  if (locale === 'ru' && body.typeID === TokenID.SET_INTERSECTION && isShift && /квалифицирован/iu.test(subject)) {
    const extraction = body.children.some(child => child.typeID === TokenID.NT_FUNC_CALL);
    const qualification = body.children.some(child => {
      const value = child.typeID === TokenID.NT_FUNC_CALL ? child.children.at(-1)! : child;
      const origin = projected.get(text(value))?.origin;
      const input = [...originals.values()].find(item => item.id === origin);
      return (
        /квалифицирован/iu.test(term(input)) ||
        (text(value) === parameters[0].name && /квалифицирован/iu.test(term(target)))
      );
    });
    if (!qualification) {
      evidence.reason = 'meaning';
      return write(subject, words.intersection + ' ' + body.children.map(text).join(', ') + '.');
    }
    if (context === 'смена') {
      const name = 'Квалифицированные работники заданной смены';
      return extraction
        ? write(
            name,
            'Выделяет участников заданной смены, входящих в набор квалифицированных работников, сопоставленный этой смене.',
            'Для разных смен наборы могут различаться.'
          )
        : write(
            name,
            'Для заданной смены определяет множество её участников, входящих в общее множество квалифицированных работников.',
            'Квалификация определяется одинаково для всех смен.'
          );
    }
    if (extraction && /распределени/iu.test(context))
      return write(
        'Квалифицированные участники смены при заданном распределении',
        'В распределении находят набор для выбранной смены, затем выделяют участников смены из этого набора.',
        'Для разных смен наборы могут различаться.'
      );
    if (!extraction && /набор/iu.test(context))
      return write(
        'Участники смены из заданного набора квалифицированных работников',
        'Из состава смены выделяют работников заданного набора.',
        'Набор один для всех смен.'
      );
  }
  const lastDomain = root.children[0].children.at(-1)?.children[1];
  const domainSource =
    lastDomain?.typeID === TokenID.NT_FUNC_CALL ? projected.get(text(lastDomain.children[0]))?.origin : undefined;
  if (
    locale === 'ru' &&
    body.typeID === TokenID.NT_ENUMERATION &&
    body.children.length === 1 &&
    getNodeText(body.children[0]) === parameters.at(-1)?.name &&
    [...originals.values()].some(
      item => item.id === domainSource && /квалифицирован/iu.test(term(item)) && /смен/iu.test(term(item))
    )
  ) {
    const choice = parameters.length === 3 ? 'Для заданного распределения и смены' : 'Для заданной смены';
    return write(
      'Одноэлементное множество из выбранного квалифицированного участника смены',
      choice + ' выбирают квалифицированного участника. Результат — множество, содержащее только этого работника.',
      'При отсутствии квалифицированных участников выбрать работника нельзя.'
    );
  }
  if (
    component &&
    locale === 'ru' &&
    context === 'схема пересадок' &&
    component.scope === 'context' &&
    isStationPath(target, component.path, originals)
  ) {
    const reduced = body.typeID === TokenID.REDUCE;
    const position = component.path[1];
    if (!subject) {
      evidence.reason = 'component';
      const location = ['', 'в первой', 'во второй', 'в третьей'][position];
      const neutral = location
        ? (reduced || position === 1 ? 'Станции' : 'Наборы станций') + ' ' + location + ' компоненте троек'
        : 'Значения компоненты ' + position;
      return write(neutral, 'Для выбранной схемы пересадок определяет результат по компоненте ' + position + '.');
    }
    return write(
      subject[0].toUpperCase() + subject.slice(1) + ' в заданной схеме пересадок',
      reduced
        ? 'Объединяет все наборы ' +
            subject.toLowerCase().replace(/^станции/u, 'станций') +
            ' в выбранной схеме пересадок.'
        : 'Из каждой тройки выбранной схемы пересадок берёт компоненту ' + position + '.',
      source.convention || (reduced ? 'Станция, встречающаяся в нескольких наборах, входит в результат один раз.' : '')
    );
  }
  evidence.reason = !subject ? (component ? 'component' : 'name') : blocked?.length ? 'parameter' : 'meaning';
  const operands = body.children.map(text);
  const operation = () => {
    switch (body.typeID) {
      case TokenID.CARD:
        return words.card + ' ' + operands[0];
      case TokenID.SET_INTERSECTION:
        return words.intersection + ' ' + operands.join(', ');
      case TokenID.REDUCE:
        return words.reduction + ' ' + operands[0];
      case TokenID.BIGPR:
      case TokenID.SMALLPR:
        return words.projection + ' ' + text(body);
      case TokenID.NT_FUNC_CALL:
        return words.call + ' ' + text(body);
      default:
        return words.other + ' ' + text(body);
    }
  };
  const description = words.choose.replace('{context}', () => contextName) + ' ' + operation() + '.';
  if (blocked?.length && parameters[1]) {
    const equality = parameters[1].name + '=' + parameters[0].name;
    return write(subject || words.fallback, description, words.singleton + ' ' + equality + '.');
  }
  return write(subject || words.fallback, [source.definition_raw, description].filter(Boolean).join('\n\n'));
}
