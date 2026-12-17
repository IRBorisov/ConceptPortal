import { z } from 'zod';

import { globalTx } from '@/i18n';
import { OperationType, type OssLayout } from '@rsconcept/domain/library';

import { schemaLibraryItem } from '@/features/library';
import { schemaRelativizationInput } from '@/features/relativization';
import { schemaSubstituteConstituents } from '@/features/rsform';
import { schemaAttribution, schemaConstituentaBasics } from '@/features/rsform/backend/types';

import { limits } from '@/utils/constants';

/** Represents backend data for {@link OperationSchema}. */
export type OperationSchemaDTO = z.infer<typeof schemaOperationSchema>;

/** Represents {@link OperationSchema} layout for data transfer. */
export type IOssLayoutDTO = z.infer<typeof schemaOssLayoutData>;

/** Represents {@link Block} data, used in Create action. */
export type CreateBlockDTO = z.infer<typeof schemaCreateBlock>;

/** Represents data response when creating {@link Block}. */
export type BlockCreatedResponse = z.infer<typeof schemaBlockCreatedResponse>;

/** Represents {@link Block} data, used in Update action. */
export type UpdateBlockDTO = z.infer<typeof schemaUpdateBlock>;

/** Represents {@link Block} data, used in Delete action. */
export type DeleteBlockDTO = z.infer<typeof schemaDeleteBlock>;

/** Represents data, used to move {@link OssItem} to another parent. */
export type MoveItemsDTO = z.infer<typeof schemaMoveItems>;

/** Represents {@link Operation} data, used in Create action. */
export type CreateSchemaDTO = z.infer<typeof schemaCreateSchema>;
export type CreateReplicaDTO = z.infer<typeof schemaCreateReplica>;

export type RelativizationParametersDTO = z.infer<typeof schemaOssRelativizationInput>;
export type RelativizationDraftDTO = z.infer<typeof schemaRelativizationDraft>;
export type CreateRelativizationDTO = z.infer<typeof schemaCreateRelativization>;
export type CreateSynthesisDTO = z.infer<typeof schemaCreateSynthesis>;
export type ImportSchemaDTO = z.infer<typeof schemaImportSchema>;
export type CloneSchemaDTO = z.infer<typeof schemaCloneSchema>;

/** Represents data response when creating {@link Operation}. */
export type OperationCreatedResponse = z.infer<typeof schemaOperationCreatedResponse>;

/** Represents {@link Operation} data, used in Update action. */
export type UpdateOperationDTO = z.infer<typeof schemaUpdateOperation>;

/** Represents {@link Operation} data, used in Delete action. */
export type DeleteOperationDTO = z.infer<typeof schemaDeleteOperation>;

/** Represents {@link Operation} reference type data, used in Delete action. */
export type DeleteReplicaDTO = z.infer<typeof schemaDeleteReplica>;

/** Represents target {@link Operation}. */
export interface TargetOperation {
  layout: OssLayout;
  target: number;
}

/** Represents data response when creating {@link RSForm} for Input {@link Operation}. */
export type InputCreatedResponse = z.infer<typeof schemaInputCreatedResponse>;

/** Represents {@link Operation} data, used in setInput action. */
export type UpdateInputDTO = z.infer<typeof schemaUpdateInput>;

/** Represents data, used relocating {@link Constituenta}s between {@link LibraryItem}s. */
export type RelocateConstituentsDTO = z.infer<typeof schemaRelocateConstituents>;

/** Represents {@link Constituenta} reference. */
export type ConstituentaReference = z.infer<typeof schemaConstituentaReference>;

// ====== Schemas ======
export const schemaOperationType = z.enum(Object.values(OperationType) as [OperationType, ...OperationType[]]);

const schemaRelativizationConstituent = z.strictObject({
  alias: z.string(),
  term: z.string()
});

const schemaRelativizationParameters = z.strictObject({
  needs_review: z.boolean().optional(),
  source: z.strictObject({ id: z.number(), alias: z.string(), title: z.string() }),
  target: schemaRelativizationConstituent,
  excluded: z.array(schemaRelativizationConstituent),
  parameters: z
    .strictObject({
      target: z.number(),
      excluded: z.array(z.number()),
      locale: z.enum(['ru', 'en', 'fr']),
      context_name: z.string()
    })
    .optional()
});

export const schemaOperation = z.strictObject({
  id: z.number(),
  operation_type: schemaOperationType,
  oss: z.number(),
  alias: z.string(),
  title: z.string(),
  description: z.string(),
  parent: z.number().nullable(),
  is_import: z.boolean(),
  has_additions: z.boolean(),
  result: z.number().nullable(),
  relativization: schemaRelativizationParameters.nullable().optional()
});

const schemaOperationData = schemaOperation
  .pick({
    parent: true
  })
  .extend({
    alias: z
      .string()
      .max(limits.len_alias, `${globalTx('tx.general.symbol.count.limit')} (${limits.len_alias})`)
      .nonempty(globalTx('tx.general.field.required')),
    title: z.string().max(limits.len_title, `${globalTx('tx.general.symbol.count.limit')} (${limits.len_title})`),
    description: z
      .string()
      .max(limits.len_description, `${globalTx('tx.general.symbol.count.limit')} (${limits.len_description})`)
  });

const schemaBlockData = schemaOperationData.omit({ alias: true }).extend({
  title: z
    .string()
    .max(limits.len_alias, `${globalTx('tx.general.symbol.count.limit')} (${limits.len_alias})`)
    .nonempty(globalTx('tx.general.field.required'))
});

export const schemaBlock = z.strictObject({
  id: z.number(),
  oss: z.number(),
  title: z.string(),
  description: z.string(),
  parent: z.number().nullable()
});

const schemaReplica = z.strictObject({
  original: z.number(),
  replica: z.number()
});

export const schemaPosition = z.strictObject({
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number()
});

export const schemaCstSubstituteInfo = schemaSubstituteConstituents.extend({
  operation: z.number(),
  original_schema: z.number(),
  original_alias: z.string(),
  original_term: z.string(),
  substitution_schema: z.number(),
  substitution_alias: z.string(),
  substitution_term: z.string()
});

export const schemaNodePosition = schemaPosition.extend({
  nodeID: z.string()
});

export const schemaOssLayout = z.array(schemaNodePosition);

export const schemaOssLayoutData = z.strictObject({
  data: schemaOssLayout
});

export const schemaOperationSchema = schemaLibraryItem.extend({
  editors: z.number().array(),
  operations: z.array(schemaOperation),
  blocks: z.array(schemaBlock),
  replicas: z.array(schemaReplica),
  layout: schemaOssLayout,
  arguments: z
    .object({
      operation: z.number(),
      argument: z.number()
    })
    .array(),
  substitutions: z.array(schemaCstSubstituteInfo)
});

export const schemaCreateBlock = z.strictObject({
  layout: schemaOssLayout,
  item_data: schemaBlockData,
  position: schemaPosition,
  children_operations: z.array(z.number()),
  children_blocks: z.array(z.number())
});

export const schemaBlockCreatedResponse = z.strictObject({
  new_block: z.number(),
  oss: schemaOperationSchema
});

export const schemaUpdateBlock = z.strictObject({
  target: z.number(),
  layout: schemaOssLayout,
  item_data: schemaBlockData
});

export const schemaDeleteBlock = z.strictObject({
  target: z.number(),
  layout: schemaOssLayout
});

export const schemaCreateSchema = z.strictObject({
  layout: schemaOssLayout,
  item_data: schemaOperationData,
  position: schemaPosition
});

export const schemaCreateReplica = z.strictObject({
  target: z.number(),
  layout: schemaOssLayout,
  position: schemaPosition
});

export const schemaCloneSchema = z.strictObject({
  layout: schemaOssLayout,
  source_operation: z.number(),
  position: schemaPosition
});

const schemaOssRelativizationInput = schemaRelativizationInput.extend({
  existing_operation: z.number().optional(),
  source_operation: z.number()
});

const schemaRelativizationText = z.strictObject({
  term_raw: z.string(),
  definition_raw: z.string(),
  convention: z.string()
});
const schemaScope = z.enum(['context', 'value']);

export const schemaRelativizationDraft = z.strictObject({
  items: z.array(schemaConstituentaBasics),
  attribution: z.array(schemaAttribution),
  revision: z.string(),
  unmatched: z.array(schemaRelativizationText).default([]),
  prior: z.array(
    z.strictObject({
      id: z.number(),
      fields: schemaRelativizationText.partial(),
      stillCurrent: z.boolean(),
      suggested: schemaRelativizationText.partial()
    })
  ),
  proposals: z.array(
    z.strictObject({
      id: z.number(),
      origin: z.number().nullable(),
      role: z.enum([
        'preserved',
        'carrier',
        'axis',
        'relation',
        'computed',
        'predicate',
        'callable',
        'condition',
        'accessor',
        'uniqueness',
        'domain',
        'sharedDomain'
      ]),
      signature: z.string(),
      evidence: z
        .strictObject({
          parameters: z.array(
            z.strictObject({ name: z.string(), domain: z.string(), inBody: z.boolean(), selects: z.array(z.string()) })
          ),
          calls: z.array(z.strictObject({ name: z.string(), args: z.array(z.string()) })),
          subject: z.string(),
          reason: z.enum(['name', 'component', 'parameter', 'meaning']).optional()
        })
        .optional(),
      basis: z.string().optional(),
      sourceAlias: z.string().nullable(),
      before: schemaRelativizationText,
      beforeType: z.string(),
      afterType: z.string(),
      component: z
        .strictObject({
          source: z.string(),
          path: z.array(z.number()),
          scope: schemaScope,
          term: z.string()
        })
        .nullable(),
      coordinates: z.array(z.strictObject({ path: z.array(z.number()), scope: schemaScope, label: z.string() })),
      ambiguous: z.array(z.string()),
      missing: z.array(z.enum(['term_raw', 'definition_raw', 'convention'])),
      inKernel: z.boolean(),
      changed: z.boolean(),
      retainedParameterCalls: z.array(z.string()).optional(),
      formalInvalid: z.boolean()
    })
  )
});

export const schemaCreateRelativization = schemaOssRelativizationInput.extend({
  layout: schemaOssLayout,
  item_data: schemaOperationData,
  position: schemaPosition,
  revision: z.string(),
  reviewed: z.array(z.number()),
  acknowledged: z.boolean(),
  edits: z.array(schemaRelativizationText.extend({ id: z.number(), clarified: z.boolean() }))
});

export const schemaCreateSynthesis = z.strictObject({
  layout: schemaOssLayout,
  item_data: schemaOperationData,
  position: schemaPosition,
  arguments: z.array(z.number()),
  substitutions: z.array(schemaSubstituteConstituents)
});

export const schemaImportSchema = z.strictObject({
  layout: schemaOssLayout,
  item_data: schemaOperationData,
  position: schemaPosition,
  source: z.number(),
  clone_source: z.boolean()
});

export const schemaOperationCreatedResponse = z.strictObject({
  new_operation: z.number(),
  oss: schemaOperationSchema
});

export const schemaUpdateOperation = z.strictObject({
  target: z.number(),
  layout: schemaOssLayout,
  item_data: schemaOperationData,
  arguments: z.array(z.number()),
  substitutions: z.array(schemaSubstituteConstituents)
});

export const schemaDeleteOperation = z.strictObject({
  target: z.number(),
  layout: schemaOssLayout,
  keep_constituents: z.boolean(),
  delete_schema: z.boolean()
});

export const schemaDeleteReplica = z.strictObject({
  target: z.number(),
  layout: schemaOssLayout,
  keep_constituents: z.boolean(),
  keep_connections: z.boolean()
});

export const schemaMoveItems = z.strictObject({
  layout: schemaOssLayout,
  operations: z.array(z.number()),
  blocks: z.array(z.number()),
  destination: z.number().nullable()
});

export const schemaUpdateInput = z.strictObject({
  target: z.number(),
  layout: schemaOssLayout,
  input: z.number().nullable()
});

export const schemaInputCreatedResponse = z.strictObject({
  new_schema: schemaLibraryItem,
  oss: schemaOperationSchema
});

export const schemaRelocateConstituents = z.strictObject({
  destination: z.number().nullable(),
  items: z.array(z.number()).refine(data => data.length > 0)
});

export const schemaConstituentaReference = z.strictObject({
  id: z.number(),
  schema: z.number()
});
