/**
 * Calendar dates. A day in Dayferry is a date on the calendar, not a moment: it is written as
 * `YYYY-MM-DD` everywhere, from the database to the browser, so it sorts and compares as text
 * and never shifts with a timezone. Which date is "today" depends on where the owner is, so it
 * is worked out from a moment and a timezone, in one place.
 */

/** A calendar date, `YYYY-MM-DD`. */
export type CalendarDate = string;

const DATE_SHAPE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Whether `value` is a real date on the calendar written as `YYYY-MM-DD`. */
export function isCalendarDate(value: string): value is CalendarDate {
  const match = DATE_SHAPE.exec(value);
  if (!match) return false;
  const [, y, m, d] = match.map(Number) as [number, number, number, number];
  if (m < 1 || m > 12 || d < 1) return false;
  return d <= daysInMonth(y, m);
}

/** Whether `zone` is a timezone this runtime knows, such as `Europe/Warsaw`. */
export function isTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** The date on the calendar in `timeZone` at the moment `now`. */
export function todayIn(timeZone: string, now: Date): CalendarDate {
  // en-CA formats as YYYY-MM-DD. The parts are read rather than the whole string, so a change
  // in how a runtime formats the locale cannot change the result.
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

/** The date `days` after `date`; negative goes back. */
export function addDays(date: CalendarDate, days: number): CalendarDate {
  const [y, m, d] = parse(date);
  return format(new Date(Date.UTC(y, m - 1, d + days)));
}

/** How many days from `from` to `to`: positive when `to` is later. */
export function daysBetween(from: CalendarDate, to: CalendarDate): number {
  const [fy, fm, fd] = parse(from);
  const [ty, tm, td] = parse(to);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

/** Day of the week, 0 for Sunday to 6 for Saturday. */
export function weekday(date: CalendarDate): number {
  const [y, m, d] = parse(date);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Days in a month of a year; `month` counts from 1. */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** The year, month (from 1), and day of a date. */
export function dateParts(date: CalendarDate): [year: number, month: number, day: number] {
  return parse(date);
}

/** The date of a year, month (from 1), and day; a day past the month's end runs into the next. */
export function dateOf(year: number, month: number, day: number): CalendarDate {
  return format(new Date(Date.UTC(year, month - 1, day)));
}

function parse(date: CalendarDate): [number, number, number] {
  const match = DATE_SHAPE.exec(date);
  if (!match) throw new RangeError(`Not a calendar date: ${date}`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function format(utc: Date): CalendarDate {
  const pad = (n: number, width = 2) => String(n).padStart(width, '0');
  return `${pad(utc.getUTCFullYear(), 4)}-${pad(utc.getUTCMonth() + 1)}-${pad(utc.getUTCDate())}`;
}

/** Midnight UTC of a calendar date, for formatting with `timeZone: 'UTC'`. */
export function toUtcDate(date: CalendarDate): Date {
  const [y, m, d] = parse(date);
  return new Date(Date.UTC(y, m - 1, d));
}
