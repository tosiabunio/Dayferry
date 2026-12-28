import { expect, it } from 'vitest';
import { labelsOn, polishHoliday } from '../src/calendar.ts';

it.each([
  ['2026-04-05', 'Wielkanoc'],
  ['2026-04-06', 'Poniedziałek Wielkanocny'],
  ['2026-05-24', 'Zielone Świątki'],
  ['2026-06-04', 'Boże Ciało'],
  ['2024-12-24', undefined],
  ['2025-12-24', 'Wigilia'],
  ['2027-01-06', 'Trzech Króli'],
  ['2027-03-28', 'Wielkanoc'],
  ['2027-03-29', 'Poniedziałek Wielkanocny'],
  ['2026-12-27', undefined],
  ['2018-11-12', 'Święto Narodowe'],
] as const)('recognises the Polish calendar for %s', (date, name) => {
  expect(polishHoliday(date)).toBe(name);
});
it('keeps birthdays on leap day when possible, never before the first date', () => {
  const label = { date: '2024-02-29', kind: 'birthday', yearly: true, title: 'Ewa' } as const;
  const labels = { a: label, b: { ...label, kind: 'custom', yearly: false } as const };
  expect(labelsOn('2023-02-28', labels)).toHaveLength(0);
  expect(labelsOn('2024-02-29', labels)).toHaveLength(2);
  expect(labelsOn('2025-02-28', labels)).toEqual([['a', label]]);
  expect(labelsOn('2028-02-28', labels)).toHaveLength(0);
  expect(labelsOn('2028-02-29', labels)).toEqual([['a', label]]);
});
