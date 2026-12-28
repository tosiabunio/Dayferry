import { describe, expect, it } from 'vitest';
import {
  describeRule,
  nextOccurrences,
  nthOccurrence,
  occurrences,
  ordinal,
  type Recurrence,
} from '../src/recurrence.ts';

const rule = (r: Partial<Recurrence> & Pick<Recurrence, 'unit' | 'startDate'>): Recurrence => ({
  every: 1,
  endDate: null,
  ...r,
});

describe('occurrences', () => {
  it('every day, and every third day', () => {
    expect(
      occurrences(rule({ unit: 'day', startDate: '2026-12-08' }), '2026-12-06', '2026-12-11'),
    ).toEqual(['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11']);
    expect(
      occurrences(
        rule({ unit: 'day', every: 3, startDate: '2026-12-08' }),
        '2026-12-10',
        '2026-12-20',
      ),
    ).toEqual(['2026-12-11', '2026-12-14', '2026-12-17', '2026-12-20']);
  });

  it('every other week on the start’s weekday, across the new year', () => {
    expect(
      occurrences(
        rule({ unit: 'week', every: 2, startDate: '2026-12-08' }),
        '2026-12-20',
        '2027-01-31',
      ),
    ).toEqual(['2026-12-22', '2027-01-05', '2027-01-19']);
  });

  it('monthly on the 31st falls on the last day of shorter months, all year', () => {
    expect(
      occurrences(rule({ unit: 'month', startDate: '2027-01-31' }), '2027-01-01', '2027-12-31'),
    ).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
      '2027-05-31',
      '2027-06-30',
      '2027-07-31',
      '2027-08-31',
      '2027-09-30',
      '2027-10-31',
      '2027-11-30',
      '2027-12-31',
    ]);
  });

  it('monthly on the 30th takes 29 February in a leap year', () => {
    expect(
      occurrences(rule({ unit: 'month', startDate: '2028-01-30' }), '2028-02-01', '2028-03-31'),
    ).toEqual(['2028-02-29', '2028-03-30']);
  });

  it('every third month keeps to its months', () => {
    expect(
      occurrences(
        rule({ unit: 'month', every: 3, startDate: '2026-11-30' }),
        '2027-01-01',
        '2027-12-31',
      ),
    ).toEqual(['2027-02-28', '2027-05-30', '2027-08-30', '2027-11-30']);
  });

  it('yearly on 29 February falls on 28 February in other years', () => {
    expect(
      occurrences(rule({ unit: 'year', startDate: '2024-02-29' }), '2025-01-01', '2028-12-31'),
    ).toEqual(['2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29']);
  });

  it('nothing before the start or after the end', () => {
    const r = rule({ unit: 'day', every: 2, startDate: '2026-12-10', endDate: '2026-12-16' });
    expect(occurrences(r, '2026-12-01', '2026-12-31')).toEqual([
      '2026-12-10',
      '2026-12-12',
      '2026-12-14',
      '2026-12-16',
    ]);
    expect(occurrences(r, '2026-12-17', '2026-12-31')).toEqual([]);
    expect(occurrences(r, '2026-12-01', '2026-12-09')).toEqual([]);
  });

  it('finds the dates of a range years after the start without missing any', () => {
    const monthly = rule({ unit: 'month', every: 5, startDate: '2020-01-31' });
    const all = occurrences(monthly, '2020-01-01', '2040-12-31');
    expect(occurrences(monthly, '2033-01-01', '2035-12-31')).toEqual(
      all.filter((d) => d >= '2033-01-01' && d <= '2035-12-31'),
    );
    expect(all[1]).toBe('2020-06-30');
    expect(all.at(-1)).toBe(nthOccurrence(monthly, all.length - 1));
  });
});

describe('describeRule', () => {
  it('says what a rule does in plain words', () => {
    expect(describeRule({ unit: 'day', every: 1, startDate: '2026-12-08' })).toBe('Every day');
    expect(describeRule({ unit: 'day', every: 3, startDate: '2026-12-08' })).toBe('Every 3 days');
    expect(describeRule({ unit: 'week', every: 1, startDate: '2026-12-08' })).toBe(
      'Every week on Tuesday',
    );
    expect(describeRule({ unit: 'week', every: 2, startDate: '2026-12-13' })).toBe(
      'Every 2 weeks on Sunday',
    );
    expect(describeRule({ unit: 'month', every: 1, startDate: '2026-12-20' })).toBe(
      'Every month on the 20th',
    );
    expect(describeRule({ unit: 'month', every: 2, startDate: '2026-12-31' })).toBe(
      'Every 2 months on the 31st, or the last day of a shorter month',
    );
    expect(describeRule({ unit: 'year', every: 1, startDate: '2027-03-01' })).toBe(
      'Every year on 1 March',
    );
    expect(describeRule({ unit: 'year', every: 1, startDate: '2028-02-29' })).toBe(
      'Every year on 29 February, or 28 February in other years',
    );
  });

  it('writes ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 31, 111].map(ordinal)).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '12th',
      '13th',
      '21st',
      '22nd',
      '23rd',
      '31st',
      '111th',
    ]);
  });
});

it('uses Monday-based interval weeks, including partial weeks and Sunday', () => {
  const r = rule({ startDate: '2026-12-09', unit: 'week', every: 2, weekdays: [0, 1, 3] });
  expect(nextOccurrences(r, r.startDate)).toEqual([
    '2026-12-09',
    '2026-12-13',
    '2026-12-21',
    '2026-12-23',
    '2026-12-27',
  ]);
  expect(occurrences(r, '2026-12-14', '2026-12-23')).toEqual(['2026-12-21', '2026-12-23']);
  expect(describeRule(r)).toBe('Every 2 weeks on Monday, Wednesday, Sunday');
});
it('limits previews to the inclusive last date and preserves short-month anchors', () => {
  expect(
    nextOccurrences(
      rule({ startDate: '2027-02-28', unit: 'month', anchorDay: 31, endDate: '2027-04-30' }),
      '2027-02-28',
    ),
  ).toEqual(['2027-02-28', '2027-03-31', '2027-04-30']);
});
