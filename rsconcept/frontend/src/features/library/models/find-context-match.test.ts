import { describe, expect, it } from 'vitest';

import { findContextMatch } from './find-context-match';

describe('findContextMatch', () => {
  it.each([
    ['Теория процессов', ' ПРОЦЕСС ', 'процесс'],
    ['Die Straße!', 'strasse', 'Straße'],
    ['StraSSe', 'straße', 'StraSSe'],
    ['İabc', 'ABC', 'abc'],
    ['🗂️İabc', 'ABC', 'abc'],
    ['ß', 's', 'ß'],
    ['Σίσυφος', 'ΣΊΣΥΦΟΣ', 'Σίσυφος']
  ])('highlights the original substring of %s for %s', (text, query, expected) => {
    const match = findContextMatch(text, query);
    expect(match && text.slice(match.start, match.end)).toBe(expected);
  });

  it('skips blank and absent terms', () => {
    expect(findContextMatch('abc', ' ')).toBeNull();
    expect(findContextMatch('abc', 'xyz')).toBeNull();
  });
});
