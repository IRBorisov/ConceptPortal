import { type AxiomRole, type RelativizationRole } from './engine';

export type TextLocale = 'en' | 'ru' | 'fr';

export interface ProposalFields {
  term_raw: string;
  definition_raw: string;
  convention: string;
}

interface TextInput {
  contextName: string;
  subject: string;
  isSet: boolean;
}

type Description = (input: { context: string; subject: string; isSet: boolean }) => string;

interface TextTemplates {
  quote: (name: string) => string;
  contextLabel: string;
  accessorName: string;
  accessorConvention: string;
  descriptions: Record<'carrier' | 'axis' | 'relation' | 'accessor', Description>;
}

const text: Record<TextLocale, TextTemplates> = {
  ru: {
    quote: name => `«${name}»`,
    contextLabel: 'контекст',
    accessorName: 'Дерелятивизатор',
    accessorConvention:
      'Дерелятивизатор получает контекст и отношение. Если контексту сопоставлено ровно одно значение, функция возвращает его. ' +
      'Значением может быть пустое множество. Если пары нет или значений несколько, извлечение не определено',
    descriptions: {
      carrier: ({ context }) => `Общее множество, из которого выбираются подмножества для контекстов вида ${context}`,
      axis: ({ context, subject, isSet }) =>
        `Каждый контекст ${context} выбирают из множества допустимых ${
          isSet
            ? `подмножеств ${subject ? `множества ${subject}` : 'базисного множества'}`
            : `значений структуры${subject ? ` ${subject}` : ''}`
        }`,
      relation: ({ context, subject, isSet }) =>
        `Пары вида (контекст ${context}, ${
          isSet
            ? `подмножество ${subject ? `множества ${subject}` : 'общего множества'}`
            : `соответствующее значение${subject ? ` ${subject}` : ''}`
        })`,
      accessor: ({ context }) => `Извлекает значение, сопоставленное заданному контексту вида ${context}`
    }
  },
  en: {
    quote: name => `“${name}”`,
    contextLabel: 'context',
    accessorName: 'Derelativizer',
    accessorConvention:
      'The derelativizer takes a context and a relation and returns the unique value for that context. ' +
      'The value can be the empty set. If the pair is missing or there are multiple values, extraction is undefined',
    descriptions: {
      carrier: ({ context }) => `Common set from which subsets are selected for contexts of type ${context}`,
      axis: ({ context, subject, isSet }) =>
        `Each context ${context} is selected from the admissible ${
          isSet ? `subsets of ${subject || 'the base set'}` : `values of the structure${subject ? ` ${subject}` : ''}`
        }`,
      relation: ({ context, subject, isSet }) =>
        `Pairs of the form (context of type ${context}, ${
          isSet ? `subset of ${subject || 'the common set'}` : `corresponding value${subject ? ` of ${subject}` : ''}`
        })`,
      accessor: ({ context }) => `Retrieves the value associated with the given context of type ${context}`
    }
  },
  fr: {
    quote: name => `« ${name} »`,
    contextLabel: 'contexte',
    accessorName: 'Fonction de dérélativisation',
    accessorConvention:
      'La fonction de dérélativisation prend un contexte et une relation et renvoie l’unique valeur pour ce contexte. ' +
      'La valeur peut être l’ensemble vide. Si le couple manque ou si plusieurs valeurs existent, l’extraction est indéfinie',
    descriptions: {
      carrier: ({ context }) =>
        `Ensemble commun dans lequel sont choisis les sous-ensembles pour les contextes de type ${context}`,
      axis: ({ context, subject, isSet }) =>
        `Chaque contexte ${context} est choisi parmi ${
          isSet
            ? `les sous-ensembles admissibles de ${subject || 'l’ensemble de base'}`
            : `les valeurs admissibles de la structure${subject ? ` ${subject}` : ''}`
        }`,
      relation: ({ context, subject, isSet }) =>
        `Couples de la forme (contexte de type ${context}, ${
          isSet
            ? `sous-ensemble de ${subject || 'l’ensemble commun'}`
            : `valeur correspondante${subject ? ` de ${subject}` : ''}`
        })`,
      accessor: ({ context }) => `Extrait la valeur associée au contexte donné de type ${context}`
    }
  }
};

function paragraphs(first: string, second: string): string {
  return first && second ? `${first}\n\n${second}` : first || second;
}

export function proposeText(
  role: Exclude<RelativizationRole, AxiomRole>,
  original: ProposalFields,
  { contextName, subject, isSet }: TextInput,
  locale: TextLocale
): ProposalFields {
  if (role === 'preserved') return original;

  const templates = text[locale];
  const context = templates.quote(contextName);
  const term = original.term_raw.trim();
  const suffix = role === 'axis' ? contextName : `${templates.contextLabel} ${context}`;
  const term_raw = term ? `${term} (${suffix})` : role === 'axis' ? contextName : '';
  if (role === 'family' || role === 'callable' || role === 'condition' || role === 'predicate') {
    return { ...original, term_raw };
  }

  const description = templates.descriptions[role]({
    context,
    subject: subject ? templates.quote(subject) : '',
    isSet
  });
  if (role === 'carrier') return { term_raw: original.term_raw, definition_raw: '', convention: description };
  if (role === 'accessor') {
    return {
      term_raw: `${templates.accessorName} (${contextName})`,
      definition_raw: description,
      convention: templates.accessorConvention
    };
  }

  return { ...original, term_raw, convention: paragraphs(description, original.convention) };
}
