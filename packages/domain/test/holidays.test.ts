import { it, expect } from 'vitest';
import { regionalHoliday } from '../src/holidays.ts';
import { polishHoliday } from '../src/index.ts';
it('combines movable, national and subdivision calendars without changing Polish holidays', () => {
  expect(polishHoliday('2026-04-06')).toBe('Poniedziałek Wielkanocny');
  expect(regionalHoliday('2026-04-06', 'DE')).toContain('Easter');
  expect(regionalHoliday('2026-01-06', 'DE.BY')).toContain('Epiphany');
  expect(regionalHoliday('2026-01-06', 'DE')).toBeUndefined();
  expect(regionalHoliday('2026-07-04', 'US')).toContain('Independence');
  expect(regionalHoliday('2026-11-30', 'GB.SCT')).toContain('Andrew');
  expect(regionalHoliday('2026-07-14', 'FR')).toContain('Bastille');
  expect(regionalHoliday('2026-06-24', 'CA.QC')).toContain('National');
  expect(regionalHoliday('2028-02-29', 'UNKNOWN')).toBeUndefined();
});
