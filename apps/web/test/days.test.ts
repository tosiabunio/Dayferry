import { describe, expect, it } from 'vitest';
import {
  effectiveColumns,
  fullDate,
  loadWindow,
  normalizeText,
  rangeLabel,
  relativeDay,
  shortDate,
  truncate,
  visibleDays,
  weekdayName,
} from '../src/days.ts';

describe('effectiveColumns', () => {
  it('shows one day on a phone, whatever was chosen', () => {
    expect(effectiveColumns(7, 412)).toBe(1);
    expect(effectiveColumns(5, 699)).toBe(1);
  });

  it('shows the chosen number when they fit, fewer when they would be too narrow', () => {
    expect(effectiveColumns(5, 1440)).toBe(5);
    expect(effectiveColumns(7, 1440)).toBe(7);
    expect(effectiveColumns(7, 1000)).toBe(5);
    expect(effectiveColumns(5, 768)).toBe(4);
    expect(effectiveColumns(1, 1440)).toBe(1);
  });
});

describe('visibleDays and loadWindow', () => {
  it('list consecutive days across a month end', () => {
    expect(visibleDays('2026-12-30', 3)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
  });

  it('load a week on each side of what is shown', () => {
    expect(loadWindow('2026-12-08', 5)).toEqual({ from: '2026-12-01', to: '2026-12-19' });
  });
});

describe('labels', () => {
  it('name the day without shifting it by the local timezone', () => {
    expect(weekdayName('2026-12-08')).toBe('Tuesday');
    expect(shortDate('2026-12-08')).toBe('8 Dec 2026');
    expect(fullDate('2026-12-08')).toBe('Tuesday, 8 December 2026');
  });

  it('name the months shown', () => {
    expect(rangeLabel('2026-12-08', '2026-12-12')).toBe('December 2026');
    expect(rangeLabel('2026-11-29', '2026-12-03')).toBe('November – December 2026');
    expect(rangeLabel('2026-12-30', '2027-01-03')).toBe('December 2026 – January 2027');
  });

  it('call the days next to today by name', () => {
    expect(relativeDay('2026-12-08', '2026-12-08')).toBe('Today');
    expect(relativeDay('2026-12-09', '2026-12-08')).toBe('Tomorrow');
    expect(relativeDay('2026-12-07', '2026-12-08')).toBe('Yesterday');
    expect(relativeDay('2026-12-10', '2026-12-08')).toBeNull();
    expect(relativeDay('2026-12-08', null)).toBeNull();
  });
});

describe('text', () => {
  it('is kept as one trimmed line, as the server keeps it', () => {
    expect(normalizeText('  Buy\nmilk\r\n ')).toBe('Buy milk');
  });

  it('is shortened for messages', () => {
    expect(truncate('short')).toBe('short');
    expect(truncate('x'.repeat(50), 10)).toBe('xxxxxxxxx…');
  });
});
