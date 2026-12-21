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
  descriptions: Record<Exclude<RelativizationRole, 'preserved' | AxiomRole>, Description>;
}

const text: Record<TextLocale, TextTemplates> = {
  ru: {
    quote: name => `«${name}»`,
    contextLabel: 'контекст',
    accessorName: 'Дерелятивизатор',
    accessorConvention:
      'Извлечение определено, если выбранному элементу сопоставлено ровно одно значение. Это может быть пустое множество',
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
      family: ({ subject }) => subject,
      callable: ({ context }) => `Первый аргумент — контекст вида ${context}`,
      condition: ({ context }) => `Условие выполняется для каждого контекста вида ${context}`,
      predicate: ({ context }) => `Проверяет условие для заданного контекста вида ${context}`,
      accessor: ({ context }) => `Извлекает значение, сопоставленное заданному контексту вида ${context}`
    }
  },
  en: {
    quote: name => `“${name}”`,
    contextLabel: 'context',
    accessorName: 'Derelativizer',
    accessorConvention:
      'Extraction is defined when exactly one value is associated with the selected member. The value may be an empty set',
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
      family: ({ subject }) => subject,
      callable: ({ context }) => `The first argument is a context of type ${context}`,
      condition: ({ context }) => `The condition holds for every context of type ${context}`,
      predicate: ({ context }) => `Checks the condition for the given context of type ${context}`,
      accessor: ({ context }) => `Retrieves the value associated with the given context of type ${context}`
    }
  },
  fr: {
    quote: name => `« ${name} »`,
    contextLabel: 'contexte',
    accessorName: 'Fonction de dérélativisation',
    accessorConvention:
      'L’extraction est définie si une seule valeur est associée au membre choisi. Cette valeur peut être un ensemble vide',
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
      family: ({ subject }) => subject,
      callable: ({ context }) => `Le premier argument est un contexte de type ${context}`,
      condition: ({ context }) => `La condition est satisfaite pour chaque contexte de type ${context}`,
      predicate: ({ context }) => `Vérifie la condition pour le contexte donné de type ${context}`,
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

  const term = original.term_raw.trim();
  const suffix = role === 'axis' ? contextName : `${templates.contextLabel} ${context}`;
  const term_raw = term ? `${term} (${suffix})` : role === 'axis' ? contextName : '';
  if (role === 'axis' || role === 'relation') {
    return { ...original, term_raw, convention: paragraphs(description, original.convention) };
  }
  return { ...original, term_raw, definition_raw: paragraphs(description, original.definition_raw) };
}
