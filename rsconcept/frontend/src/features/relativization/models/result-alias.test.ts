import { expect, it } from 'vitest';

import { limits } from '@/utils/constants';

import { resultAlias, truncateMetadata } from './result-alias';

it('keeps surrogate pairs whole at the title and numbered alias boundaries', () => {
  const title = 'T'.repeat(limits.len_title - 1);
  expect(truncateMetadata(title + '😀', limits.len_title)).toBe(title);
  const prefix = 'A'.repeat(limits.len_alias - 4);
  expect(resultAlias(prefix + 'A😀')).toBe(prefix + 'A-R');
  const first = resultAlias(prefix + '😀');
  expect(first).toBe(prefix + '😀-R');
  expect(resultAlias(prefix + '😀', [first])).toBe(prefix + '-R2');
});

it('chooses the first available result alias without exceeding the alias limit', () => {
  expect(resultAlias('CS', ['CS-R', 'CS-R3'])).toBe('CS-R2');
  const source = 'X'.repeat(limits.len_alias);
  const first = resultAlias(source);
  expect(first).toHaveLength(limits.len_alias);
  expect(resultAlias(source, [first])).toBe(source.slice(0, -3) + '-R2');
});
