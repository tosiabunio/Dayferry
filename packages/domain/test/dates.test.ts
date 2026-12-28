import { describe, expect, it } from 'vitest';
import {
  addDays,
  daysBetween,
  daysInMonth,
  isCalendarDate,
  isTimeZone,
  todayIn,
  weekday,
} from '../src/dates.ts';

describe('todayIn', () => {
  it('gives the date in the timezone, not in UTC', () => {
    // 23:30 UTC on 8 December is already 9 December in Warsaw (UTC+1 in winter).
    const lateEvening = new Date('2026-12-08T23:30:00Z');
    expect(todayIn('UTC', lateEvening)).toBe('2026-12-08');
    expect(todayIn('Europe/Warsaw', lateEvening)).toBe('2026-12-09');
    expect(todayIn('America/Los_Angeles', lateEvening)).toBe('2026-12-08');
  });

  it('follows summer time', () => {
    // 22:30 UTC on 1 July is 00:30 on 2 July in Warsaw (UTC+2 in summer), but still 1 July at
    // the same moment in winter offset terms.
    expect(todayIn('Europe/Warsaw', new Date('2026-07-01T22:30:00Z'))).toBe('2026-07-02');
    expect(todayIn('Europe/Warsaw', new Date('2026-12-01T22:30:00Z'))).toBe('2026-12-01');
  });

  it('changes date at local midnight', () => {
    expect(todayIn('Europe/Warsaw', new Date('2026-12-08T22:59:59Z'))).toBe('2026-12-08');
    expect(todayIn('Europe/Warsaw', new Date('2026-12-08T23:00:00Z'))).toBe('2026-12-09');
  });
});

describe('addDays', () => {
  it('crosses months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });

  it('is not moved by a change of summer time', () => {
    // Poland goes to summer time on the last Sunday of March.
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29');
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30');
    expect(addDays('2026-10-24', 7)).toBe('2026-10-31');
  });

  it('refuses something that is not a date', () => {
    expect(() => addDays('8.12.2026', 1)).toThrow(RangeError);
  });
});

describe('daysBetween', () => {
  it('counts across summer time and leap years', () => {
    expect(daysBetween('2026-03-01', '2026-04-01')).toBe(31);
    expect(daysBetween('2028-01-01', '2029-01-01')).toBe(366);
    expect(daysBetween('2026-12-09', '2026-12-08')).toBe(-1);
  });
});

describe('weekday', () => {
  it('names Sunday 0', () => {
    expect(weekday('2026-12-06')).toBe(0);
    expect(weekday('2026-12-08')).toBe(2);
  });
});

describe('daysInMonth', () => {
  it('knows February in leap years', () => {
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2100, 2)).toBe(28);
    expect(daysInMonth(2000, 2)).toBe(29);
    expect(daysInMonth(2026, 12)).toBe(31);
  });
});

describe('isCalendarDate', () => {
  it('takes only real dates in the one shape', () => {
    expect(isCalendarDate('2026-12-08')).toBe(true);
    expect(isCalendarDate('2028-02-29')).toBe(true);
    expect(isCalendarDate('2026-02-29')).toBe(false);
    expect(isCalendarDate('2026-13-01')).toBe(false);
    expect(isCalendarDate('2026-12-00')).toBe(false);
    expect(isCalendarDate('2026-1-8')).toBe(false);
    expect(isCalendarDate('2026-12-08T00:00')).toBe(false);
  });
});

describe('isTimeZone', () => {
  it('knows IANA zones and refuses others', () => {
    expect(isTimeZone('Europe/Warsaw')).toBe(true);
    expect(isTimeZone('UTC')).toBe(true);
    expect(isTimeZone('Mars/Olympus_Mons')).toBe(false);
  });
});
