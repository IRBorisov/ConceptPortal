import { queryOptions } from '@tanstack/react-query';

import { globalTx } from '@/i18n';
import { type AccessPolicy, type LibraryItem } from '@rsconcept/domain/library';

import {
  type RSFormDTO,
  schemaRSForm,
  schemaVersionCreatedResponse,
  type VersionCreatedResponse
} from '@/features/rsform';

import { axiosDelete, axiosGet, axiosPatch, axiosPost, isAxiosError } from '@/backend/api-transport';
import { DELAYS, KEYS } from '@/backend/configuration';
import { resolveExpectedTimeUpdate } from '@/backend/expected-time-update';

import { type LibraryContextSearchField } from '../models/library-context-search';

import {
  type CloneLibraryItemDTO,
  type ContextSearchResponse,
  type CreateLibraryItemDTO,
  type CreateRSFormFromDataDTO,
  type CreateRSModelFromSandboxDTO,
  type CreateVersionDTO,
  type PersonalLibrary,
  type RenameLocationDTO,
  schemaContextSearchResponse,
  schemaLibraryItem,
  schemaLibraryItemArray,
  schemaPersonalLibrary,
  schemaVersionExInfo,
  type UpdateLibraryItemDTO,
  type UpdateVersionDTO,
  type VersionInfoDTO
} from './types';

function fetchActiveLibrary(signal: AbortSignal): Promise<LibraryItem[]> {
  return axiosGet<LibraryItem[]>({
    schema: schemaLibraryItemArray,
    endpoint: '/api/library/active',
    options: { signal }
  });
}

export const libraryApi = {
  baseKey: KEYS.library,
  libraryListKey: KEYS.composite.libraryList,
  contextSearchKey: [KEYS.library, 'context-search'] as const,
  personalKey: (userID: number | null) => [KEYS.library, 'personal', userID] as const,
  getPersonal: (isAdmin: boolean, signal: AbortSignal) =>
    axiosGet<PersonalLibrary>({
      endpoint: '/api/library/personal',
      schema: schemaPersonalLibrary,
      options: { signal, params: isAdmin ? { admin: 1 } : undefined }
    }),
  updatePersonal: (itemID: number, changes: { favorite: boolean } | { opened: true }, isAdmin: boolean) =>
    axiosPatch({
      endpoint: `/api/library/${itemID}/personal`,
      request: { data: changes },
      notifyOnError: 'favorite' in changes,
      options: { params: isAdmin ? { admin: 1 } : undefined }
    }),

  getLibraryQueryOptions: ({
    isAdmin,
    onAdminForbidden
  }: {
    isAdmin: boolean;
    /** Called when `/api/library/all` answers 403 and the active list is used instead. */
    onAdminForbidden?: () => void;
  }) =>
    queryOptions({
      queryKey: [...libraryApi.libraryListKey, isAdmin ? 'admin' : 'user'],
      staleTime: DELAYS.staleMedium,
      queryFn: async (meta): Promise<LibraryItem[]> => {
        if (!isAdmin) {
          return fetchActiveLibrary(meta.signal);
        }
        try {
          return await axiosGet<LibraryItem[]>({
            schema: schemaLibraryItemArray,
            endpoint: '/api/library/all',
            notifyOnError: false,
            options: { signal: meta.signal }
          });
        } catch (error) {
          if (!isAxiosError(error) || error.response?.status !== 403) {
            throw error;
          }
          onAdminForbidden?.();
          return meta.client.fetchQuery({
            queryKey: [...libraryApi.libraryListKey, 'user'],
            staleTime: DELAYS.staleMedium,
            queryFn: context => fetchActiveLibrary(context.signal)
          });
        }
      }
    }),
  getTemplatesQueryOptions: () =>
    queryOptions({
      queryKey: [libraryApi.baseKey, 'templates'],
      staleTime: DELAYS.staleMedium,
      queryFn: meta =>
        axiosGet<LibraryItem[]>({
          schema: schemaLibraryItemArray,
          endpoint: '/api/library/templates',
          options: { signal: meta.signal }
        })
    }),
  contextSearch: ({
    query,
    fields,
    isAdmin,
    signal
  }: {
    query: string;
    fields: LibraryContextSearchField[];
    isAdmin: boolean;
    signal?: AbortSignal;
  }) =>
    axiosGet<ContextSearchResponse>({
      schema: schemaContextSearchResponse,
      endpoint: '/api/library/context-search',
      options: {
        signal,
        params: {
          q: query,
          search_fields: fields.join(','),
          ...(isAdmin ? { admin: '1' } : {})
        }
      }
    }),

  createItem: (data: CreateLibraryItemDTO) =>
    axiosPost<CreateLibraryItemDTO, LibraryItem>({
      schema: schemaLibraryItem,
      endpoint: '/api/library',
      request: {
        data: data,
        successMessage: globalTx('tx.lib.item.create.success')
      }
    }),
  createRSFormFromData: (data: CreateRSFormFromDataDTO) =>
    axiosPost<CreateRSFormFromDataDTO, LibraryItem>({
      schema: schemaLibraryItem,
      endpoint: '/api/rsforms/create-from-data',
      request: {
        data,
        successMessage: globalTx('tx.lib.item.create.success')
      }
    }),
  createRSModelFromSandbox: (data: CreateRSModelFromSandboxDTO) =>
    axiosPost<CreateRSModelFromSandboxDTO, LibraryItem>({
      schema: schemaLibraryItem,
      endpoint: '/api/models/create-from-sandbox',
      request: {
        data,
        successMessage: globalTx('tx.lib.item.create.success')
      }
    }),
  updateItem: (data: UpdateLibraryItemDTO) =>
    axiosPatch<UpdateLibraryItemDTO, LibraryItem>({
      schema: schemaLibraryItem,
      endpoint: `/api/library/${data.id}`,
      expectedTimeUpdate: resolveExpectedTimeUpdate(data.id),
      request: {
        data: data,
        successMessage: globalTx('tx.general.changes.save.success')
      }
    }),
  setOwner: ({ itemID, owner }: { itemID: number; owner: number }) =>
    axiosPatch({
      endpoint: `/api/library/${itemID}/set-owner`,
      request: {
        data: { user: owner },
        successMessage: globalTx('tx.general.changes.save.success')
      }
    }),
  setLocation: ({ itemID, location }: { itemID: number; location: string }) =>
    axiosPatch({
      endpoint: `/api/library/${itemID}/set-location`,
      request: {
        data: { location: location },
        successMessage: globalTx('tx.lib.location.edit.success')
      }
    }),
  setAccessPolicy: ({ itemID, policy }: { itemID: number; policy: AccessPolicy }) =>
    axiosPatch({
      endpoint: `/api/library/${itemID}/set-access-policy`,
      request: {
        data: { access_policy: policy },
        successMessage: globalTx('tx.general.changes.save.success')
      }
    }),
  setReadOnly: ({ itemID, readOnly }: { itemID: number; readOnly: boolean }) =>
    axiosPatch({
      endpoint: `/api/library/${itemID}/set-read-only`,
      request: {
        data: { read_only: readOnly },
        successMessage: globalTx('tx.general.changes.save.success')
      }
    }),
  setVisible: ({ itemID, visible }: { itemID: number; visible: boolean }) =>
    axiosPatch({
      endpoint: `/api/library/${itemID}/set-visible`,
      request: {
        data: { visible },
        successMessage: globalTx('tx.general.changes.save.success')
      }
    }),
  setEditors: ({ itemID, editors }: { itemID: number; editors: number[] }) =>
    axiosPatch({
      endpoint: `/api/library/${itemID}/set-editors`,
      request: {
        data: { users: editors },
        successMessage: globalTx('tx.general.changes.save.success')
      }
    }),

  deleteItem: (data: { target: number; beforeInvalidate?: () => void | Promise<void> }) =>
    axiosDelete({
      endpoint: `/api/library/${data.target}`,
      request: {
        successMessage: globalTx('tx.general.delete.success')
      }
    }),
  cloneItem: ({ itemID, data }: { itemID: number; data: CloneLibraryItemDTO }) =>
    axiosPost<CloneLibraryItemDTO, LibraryItem>({
      schema: schemaLibraryItem,
      endpoint: `/api/library/${itemID}/clone`,
      request: {
        data: data,
        successMessage: newSchema => globalTx('tx.general.clone.success', { alias: newSchema.alias })
      }
    }),
  renameLocation: (data: RenameLocationDTO) =>
    axiosPatch({
      endpoint: '/api/library/rename-location',
      request: {
        data: data,
        successMessage: globalTx('tx.general.changes.save.success')
      }
    }),

  createVersion: ({ itemID, data }: { itemID: number; data: CreateVersionDTO }) =>
    axiosPost<CreateVersionDTO, VersionCreatedResponse>({
      schema: schemaVersionCreatedResponse,
      endpoint: `/api/library/${itemID}/create-version`,
      expectedTimeUpdate: resolveExpectedTimeUpdate(itemID),
      request: {
        data: data,
        successMessage: globalTx('tx.lib.version.create.success', { version: data.version })
      }
    }),
  restoreVersion: ({ versionID, itemID }: { versionID: number; itemID?: number }) =>
    axiosPatch<undefined, RSFormDTO>({
      schema: schemaRSForm,
      endpoint: `/api/versions/${versionID}/restore`,
      expectedTimeUpdate: itemID !== undefined ? resolveExpectedTimeUpdate(itemID) : undefined,
      request: {
        successMessage: globalTx('tx.lib.version.revert.success')
      }
    }),
  updateVersion: (data: { itemID: number; version: UpdateVersionDTO }) =>
    axiosPatch<UpdateVersionDTO, VersionInfoDTO>({
      schema: schemaVersionExInfo,
      endpoint: `/api/versions/${data.version.id}`,
      request: {
        data: data.version,
        successMessage: globalTx('tx.general.changes.save.success')
      }
    }),
  deleteVersion: (data: { itemID: number; versionID: number }) =>
    axiosDelete({
      endpoint: `/api/versions/${data.versionID}`,
      request: {
        successMessage: globalTx('tx.general.delete.success')
      }
    })
} as const;
