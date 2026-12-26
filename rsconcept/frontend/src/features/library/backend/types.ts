import { z } from 'zod';

import { globalTx } from '@/i18n';
import { AccessPolicy, type LibraryItem, LibraryItemType } from '@rsconcept/domain/library';

import { limits } from '@/utils/constants';

import { validateLocation } from '../models/utils';

/** Represents {@link LibraryItem} data loaded for both OSS and RSForm. */
export interface LibraryItemData extends LibraryItem {
  editors: number[];
}

/** Represents update data for renaming Location. */
export interface RenameLocationDTO {
  target: string;
  new_location: string;
}

/** Represents library item version extended information. */
export type VersionInfoDTO = z.infer<typeof schemaVersionExInfo>;

/** Represents data, used for cloning {@link RSForm}. */
export type CloneLibraryItemDTO = z.infer<typeof schemaCloneLibraryItem>;

/** Represents data, used for creating {@link RSForm}. */
export type CreateLibraryItemDTO = z.infer<typeof schemaCreateLibraryItem>;
export type CreateRSFormFromDataDTO = z.infer<typeof schemaCreateRSFormFromData>;
export type CreateRSModelFromSandboxDTO = z.infer<typeof schemaCreateRSModelFromSandbox>;

/** Represents update data for editing {@link LibraryItem}. */
export type UpdateLibraryItemDTO = z.infer<typeof schemaUpdateLibraryItem>;

/** Create version metadata in persistent storage. */
export type CreateVersionDTO = z.infer<typeof schemaCreateVersion>;

/** Represents version data, intended to update version metadata in persistent storage. */
export type UpdateVersionDTO = z.infer<typeof schemaUpdateVersion>;

// ======= SCHEMAS =========
export const schemaLibraryItemType = z.enum(Object.values(LibraryItemType) as [LibraryItemType, ...LibraryItemType[]]);
export const schemaAccessPolicy = z.enum(Object.values(AccessPolicy) as [AccessPolicy, ...AccessPolicy[]]);

export const schemaLibraryItem = z.strictObject({
  id: z.number(),
  item_type: schemaLibraryItemType,

  alias: z.string().nonempty(),
  title: z.string(),
  description: z.string(),

  visible: z.boolean(),
  read_only: z.boolean(),
  location: z.string(),
  access_policy: schemaAccessPolicy,

  time_create: z.iso.datetime({ offset: true }),
  time_update: z.iso.datetime({ offset: true }),
  owner: z.number().nullable()
});

export const schemaLibraryItemArray = z.array(schemaLibraryItem);

const schemaInputLibraryItem = schemaLibraryItem
  .pick({
    item_type: true,
    visible: true,
    read_only: true,
    access_policy: true
  })
  .extend({
    alias: z
      .string()
      .max(limits.len_alias, `${globalTx('tx.general.symbol.count.limit')} (${limits.len_alias})`)
      .nonempty(globalTx('tx.general.field.required')),
    title: z
      .string()
      .max(limits.len_title, `${globalTx('tx.general.symbol.count.limit')} (${limits.len_title})`)
      .nonempty(globalTx('tx.general.field.required')),
    description: z
      .string()
      .max(limits.len_description, `${globalTx('tx.general.symbol.count.limit')} (${limits.len_description})`),
    location: z.string().refine(data => validateLocation(data), { message: globalTx('tx.lib.location.validate') })
  });

export const schemaCloneLibraryItem = z.strictObject({
  items: z.array(z.number()),
  item_data: schemaInputLibraryItem.omit({ item_type: true, read_only: true })
});

export const schemaSandboxItemData = schemaInputLibraryItem.omit({ item_type: true });

export const schemaSandboxRSFormData = z.strictObject({
  items: z.array(z.any()),
  attribution: z.array(z.any()).optional()
});

export const schemaSandboxRSModelData = z.strictObject({
  items: z.array(z.any())
});

export const schemaCreateRSFormFromData = z.strictObject({
  item_data: schemaSandboxItemData,
  schema_data: schemaSandboxRSFormData
});

export const schemaCreateRSModelFromSandbox = z.strictObject({
  item_data: schemaSandboxItemData,
  schema_data: schemaSandboxRSFormData,
  model_data: schemaSandboxRSModelData
});

export const schemaCreateLibraryItem = schemaInputLibraryItem
  .extend({
    alias: z
      .string()
      .max(limits.len_alias, `${globalTx('tx.general.symbol.count.limit')} (${limits.len_alias})`)
      .optional(),
    title: z
      .string()
      .max(limits.len_title, `${globalTx('tx.general.symbol.count.limit')} (${limits.len_title})`)
      .optional(),
    description: z
      .string()
      .max(limits.len_description, `${globalTx('tx.general.symbol.count.limit')} (${limits.len_description})`)
      .optional(),
    schema: z.number().optional()
  })
  .refine(data => !!data.alias, {
    path: ['alias'],
    message: globalTx('tx.general.field.required')
  })
  .refine(data => !!data.title, {
    path: ['title'],
    message: globalTx('tx.general.field.required')
  })
  .refine(data => data.item_type !== LibraryItemType.RSMODEL || !!data.schema, {
    path: ['schema'],
    message: globalTx('tx.general.field.required')
  });

export const schemaUpdateLibraryItem = schemaInputLibraryItem
  .omit({
    location: true,
    access_policy: true,
    visible: true,
    read_only: true
  })
  .extend({
    id: z.number()
  });

export const schemaVersionInfo = z.strictObject({
  id: z.number(),
  version: z.string(),
  description: z.string(),
  time_create: z.iso.datetime({ offset: true })
});

const schemaVersionInput = z.strictObject({
  version: z
    .string()
    .max(limits.len_alias, `${globalTx('tx.general.symbol.count.limit')} (${limits.len_alias})`)
    .nonempty(globalTx('tx.general.field.required')),
  description: z
    .string()
    .max(limits.len_description, `${globalTx('tx.general.symbol.count.limit')} (${limits.len_description})`)
});

export const schemaVersionExInfo = schemaVersionInfo.extend({
  item: z.number()
});

export const schemaUpdateVersion = schemaVersionInput.extend({
  id: z.number()
});

export const schemaCreateVersion = schemaVersionInput.extend({
  items: z.array(z.number())
});

export const schemaContextSearchResponse = z.object({
  ids: z.array(z.number()),
  hidden_oss_schema_ids: z.array(z.number()).optional(),
  snippets: z.record(z.string(), z.string()).optional()
});

export type ContextSearchResponse = z.infer<typeof schemaContextSearchResponse>;

export const schemaPersonalLibrary = z.object({
  favorites: z.array(z.number()),
  recent: z.array(z.number())
});
export type PersonalLibrary = z.infer<typeof schemaPersonalLibrary>;
