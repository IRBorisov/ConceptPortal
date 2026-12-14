import { type QueryClient, useMutation, useQueryClient } from '@tanstack/react-query';

import { type LibraryItem, type RSForm } from '@rsconcept/domain/library';

import { type OperationSchemaDTO } from '@/features/oss';
import { type RSFormDTO } from '@/features/rsform';
import { type RSModelDTO } from '@/features/rsmodel';

import { KEYS } from '@/backend/configuration';

import { libraryApi } from './api';
import { notifyLibrarySync } from './library-sync';

export function applyLibraryLocation(client: QueryClient, itemID: number, location: string) {
  const oss = client.getQueryData<OperationSchemaDTO>(KEYS.composite.oss({ itemID }));
  const resultIDs = new Set(oss?.operations.map(operation => operation.result));

  client.setQueriesData({ queryKey: libraryApi.libraryListKey }, (items: LibraryItem[] | undefined) =>
    items?.map(item => {
      // Match OperationSchema.owned_schemasQ using the folder before the move.
      const owned = oss && resultIDs.has(item.id) && item.owner === oss.owner && item.location === oss.location;
      return item.id === itemID || owned ? { ...item, location } : item;
    })
  );
  return oss;
}

export const useSetLocation = () => {
  const client = useQueryClient();
  const mutation = useMutation({
    mutationKey: [KEYS.global_mutation, libraryApi.baseKey, 'set-location'],
    mutationFn: libraryApi.setLocation,
    onSuccess: async (_, variables) => {
      const ossData = applyLibraryLocation(client, variables.itemID, variables.location);
      if (ossData) {
        const ossKey = KEYS.composite.oss({ itemID: variables.itemID });
        client.setQueryData(ossKey, { ...ossData, location: variables.location });
        await Promise.allSettled([
          client.invalidateQueries({ queryKey: libraryApi.libraryListKey }),
          ...ossData.operations
            .map(item => {
              if (!item.result) {
                return;
              }
              const itemKey = KEYS.composite.schema({ itemID: item.result });
              return client.invalidateQueries({ queryKey: itemKey });
            })
            .filter(item => !!item)
        ]);
      } else {
        const rsKey = KEYS.composite.schema({ itemID: variables.itemID });
        client.setQueryData(rsKey, (prev: { raw: RSFormDTO; transformed: RSForm } | undefined) =>
          !prev
            ? undefined
            : {
                raw: { ...prev.raw, location: variables.location },
                transformed: { ...prev.transformed, location: variables.location }
              }
        );
        const modelKey = KEYS.composite.model({ itemID: variables.itemID });
        client.setQueryData(modelKey, (prev: RSModelDTO | undefined) =>
          !prev ? undefined : { ...prev, location: variables.location }
        );
      }
      notifyLibrarySync();
    },
    onError: () => client.invalidateQueries()
  });

  return { setLocation: mutation.mutateAsync };
};
