import { afterEach, expect, it } from 'vitest';
import {
  languages,
  language,
  msg,
  pack,
  resolveLanguage,
  setLanguage,
  unitName,
} from '../src/i18n.ts';
import { fullDate, rangeLabel, relativeDay } from '../src/days.ts';

afterEach(() => setLanguage('en'));
it('respects explicit choices and falls back through browser languages', () => {
  expect(resolveLanguage('en', ['pl-PL'])).toBe('en');
  expect(resolveLanguage('invalid', ['de', 'PL-pl', 'en-US'])).toBe('pl');
  expect(resolveLanguage(null, ['es-MX'])).toBe('en');
  setLanguage('__proto__');
  expect(language()).toBe('en');
});
it('keeps placeholders intact across catalogs', () => {
  const slots = (s: string) => s.match(/\{\d+\}/g)?.sort() ?? [];
  for (const lang of Object.values(languages)) {
    for (const [key, value] of Object.entries(lang.messages ?? {})) {
      expect(value.trim(), key).not.toBe('');
      expect(slots(value), key).toEqual(slots(key));
    }
  }
});
it('handles Polish dates, plural forms and recurrence without translating task names', () => {
  setLanguage('pl');
  expect(fullDate('2026-12-08')).toContain('8 grudnia 2026');
  expect(relativeDay('2027-01-01', '2026-12-31')).toBe('Jutro');
  expect(rangeLabel('2026-11-30', '2026-12-01')).toBe('listopad – grudzień 2026');
  expect([1, 2, 5, 12, 22].map((n) => unitName('week', n))).toEqual([
    'tydzień',
    'tygodnie',
    'tygodni',
    'tygodni',
    'tygodnie',
  ]);
  expect(pack().minutes(22)).toBe('22 minuty temu');
  expect(
    pack().describeRule({ unit: 'week', every: 1, weekdays: [0, 6], startDate: '2026-12-08' }),
  ).toBe('W weekendy');
  expect(pack().describeRule({ unit: 'year', every: 1, startDate: '2024-02-29' })).toContain(
    '29 lutego',
  );
  expect(msg('Delete “{0}”', 'Today {0} $&')).toBe('Usuń „Today {0} $&”');
  setLanguage('en');
  expect(fullDate('2026-12-08')).toContain('December');
});
