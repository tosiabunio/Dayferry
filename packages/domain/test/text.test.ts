import { describe, expect, it } from 'vitest';
import { prepareSearch, findMatch, foldForSearch, headingText, rowKind } from '../src/text.ts';

describe('rowKind', () => {
  it('tells headings and dividers from to-dos', () => {
    expect(rowKind('# Work')).toBe('heading');
    expect(headingText('# Work ')).toBe('Work');
    expect(rowKind('---')).toBe('divider');
    expect(rowKind('#Work')).toBe('todo');
    expect(rowKind('# ')).toBe('todo');
    expect(rowKind('----')).toBe('todo');
    expect(rowKind('Buy milk')).toBe('todo');
  });
});

describe('search folding', () => {
  it('ignores case and accents, Polish letters included', () => {
    expect(foldForSearch('Żółw ŁÓDŹ Straße')).toBe('zolw lodz strase');
    expect(findMatch('Kupić żółty ser', 'ZOLTY')).toBe(6);
    expect(findMatch('Kupić żółty ser', 'kupic')).toBe(0);
    expect(findMatch('Kupić żółty ser', 'chleb')).toBe(-1);
    expect(findMatch('anything', '   ')).toBe(-1);
  });

  it('keeps every character in its place, so matches can be highlighted', () => {
    for (const text of ['Ünïcödé 👍 İstanbul', 'é combining', 'ǅungla'])
      expect(foldForSearch(text)).toHaveLength(text.length);
  });
});

it('reuses a query without shifting UTF-16 offsets or changing case rules', () => {
  const match = prepareSearch('  ZÓŁW ');
  expect(match('🐢 Żółw')).toBe(3);
  expect(match('ZOLW')).toBe(0);
  expect(match('Łódź')).toBe(-1);
  expect(foldForSearch('İΟΣ')).toBe('iοσ');
  expect(prepareSearch('   ')('abc')).toBe(-1);
});
