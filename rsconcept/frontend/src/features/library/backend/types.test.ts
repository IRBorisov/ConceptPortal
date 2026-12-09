import { describe, expect, it } from 'vitest';

import { AccessPolicy, LibraryItemType } from '@rsconcept/domain/library';

import { schemaCreateLibraryItem } from './types';

const itemDefaults = {
  item_type: LibraryItemType.OSS,
  location: '/U',
  access_policy: AccessPolicy.PUBLIC,
  visible: true,
  read_only: false
};
const item = { ...itemDefaults, alias: 'OS_TEST', title: 'Test schema' };

describe('schemaCreateLibraryItem', () => {
  it.each([
    { label: 'omitted', fields: {} },
    { label: 'empty', fields: { alias: '', title: '' } }
  ])('requires alias and title when $label', ({ fields }) => {
    const result = schemaCreateLibraryItem.safeParse({ ...itemDefaults, ...fields });

    expect(result.error?.issues.map(issue => issue.path)).toEqual([['alias'], ['title']]);
  });

  it('requires a linked schema only for a conceptual model', () => {
    const model = { ...item, item_type: LibraryItemType.RSMODEL };

    expect(schemaCreateLibraryItem.safeParse(item).success).toBe(true);
    expect(schemaCreateLibraryItem.safeParse(model).error?.issues.map(issue => issue.path)).toEqual([['schema']]);
    expect(schemaCreateLibraryItem.safeParse({ ...model, schema: 42 }).success).toBe(true);
  });
});
