import { QueryClient } from '@tanstack/react-query';
import { describe, expect, test } from 'vitest';

import { OperationType } from '@rsconcept/domain/library';

import { KEYS } from '@/backend/configuration';
import { createMinimalLibraryItemFields, createMinimalOssDTO } from '@/backend/test/sync-fixtures';

import { libraryApi } from './api';
import { applyLibraryLocation } from './use-set-location';

const userKey = libraryApi.getLibraryQueryOptions({ isAdmin: false }).queryKey;
const adminKey = libraryApi.getLibraryQueryOptions({ isAdmin: true }).queryKey;

describe('applyLibraryLocation', () => {
  test('moves only linked results with the same owner and previous folder in both inactive lists', () => {
    const client = new QueryClient();
    const location = '/U/old';
    const oss = createMinimalOssDTO({
      id: 10,
      location,
      operations: [1, 2, 3, 4, null].map((result, index) => ({
        id: index + 1,
        oss: 10,
        operation_type: result === 2 ? OperationType.SYNTHESIS : OperationType.INPUT,
        result,
        is_import: result === 3 || result === 4,
        has_additions: false,
        parent: null,
        alias: '',
        title: '',
        description: ''
      }))
    });
    const items = [
      createMinimalLibraryItemFields({ id: oss.id, item_type: oss.item_type, location }),
      createMinimalLibraryItemFields({ id: 1, location }),
      createMinimalLibraryItemFields({ id: 2, location }),
      createMinimalLibraryItemFields({ id: 3, location, owner: 2 }),
      createMinimalLibraryItemFields({ id: 4, location: '/U/other' }),
      createMinimalLibraryItemFields({ id: 5, location })
    ];
    client.setQueryData(KEYS.composite.oss({ itemID: oss.id }), oss);
    client.setQueryData(userKey, items);
    client.setQueryData(adminKey, items);

    applyLibraryLocation(client, oss.id, '/U/new');

    const expected = items.map(item => ([10, 1, 2].includes(item.id) ? { ...item, location: '/U/new' } : item));
    expect(client.getQueryData(userKey)).toEqual(expected);
    expect(client.getQueryData(adminKey)).toEqual(expected);
  });

  test('moves a standalone schema without changing its neighbors or creating another list', () => {
    const client = new QueryClient();
    const schema = createMinimalLibraryItemFields({ id: 1, location: '/U/old' });
    const neighbor = { ...schema, id: 2 };
    client.setQueryData(userKey, [schema, neighbor]);

    applyLibraryLocation(client, schema.id, '/U/new');

    expect(client.getQueryData(userKey)).toEqual([{ ...schema, location: '/U/new' }, neighbor]);
    expect(client.getQueryData(adminKey)).toBeUndefined();
  });
});
