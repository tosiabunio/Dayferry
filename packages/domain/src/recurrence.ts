import {
  addDays,
  dateOf,
  dateParts,
  daysBetween,
  daysInMonth,
  weekday,
  type CalendarDate,
} from './dates.ts';

/**
 * Repeating to-dos. A rule repeats every so many days, weeks, months, or years from a start
 * date, which fixes the weekday or the day of the month, and may stop at an end date. Its dates
 * are worked out here, from the rule alone, so the server can make the to-dos for any range of
 * days and make them again without making two.
 */

export type RecurrenceUnit = 'day' | 'week' | 'month' | 'year';
export const RECURRENCE_UNITS: readonly RecurrenceUnit[] = ['day', 'week', 'month', 'year'];
/** The most units between two dates of a rule. */
export const EVERY_MAX = 365;

export interface Recurrence {
  /** Selected days in a Monday-based week, 0 = Sunday. Empty uses the start weekday. */
  weekdays?: number[];
  /** A split on a short month keeps the original monthly or leap-day anchor. */
  anchorDay?: number | null;
  unit: RecurrenceUnit;
  /** How many units from one date to the next, at least 1. */
  every: number;
  /** The first date. */
  startDate: CalendarDate;
  /** The last date there may be, or null to go on for ever. */
  endDate: CalendarDate | null;
}

/**
 * The date of a rule `index` steps after its start, which is step 0. Monthly and yearly rules
 * keep the start's day of the month, or take the month's last day when it is shorter: a rule on
 * the 31st falls on 30 April and on 28 February, and on the 31st again in May. A rule on
 * 29 February falls on 28 February in other years.
 */
export function nthOccurrence(
  rule: Pick<Recurrence, 'unit' | 'every' | 'startDate' | 'weekdays' | 'anchorDay'>,
  index: number,
): CalendarDate {
  const { unit, every, startDate } = rule;
  if (unit === 'day') return addDays(startDate, index * every);
  if (unit === 'week') {
    if (!rule.weekdays?.length) return addDays(startDate, index * every * 7);
    const offsets = weekOffsets(rule.weekdays);
    const start = (weekday(startDate) + 6) % 7;
    const slot = index + offsets.filter((d) => d < start).length;
    return addDays(
      startDate,
      Math.floor(slot / offsets.length) * 7 * every + offsets[slot % offsets.length]! - start,
    );
  }
  const [year, month, day] = dateParts(startDate);
  const months = month - 1 + index * every * (unit === 'month' ? 1 : 12);
  const y = year + Math.floor(months / 12);
  const m = (months % 12) + 1;
  return dateOf(y, m, Math.min(rule.anchorDay ?? day, daysInMonth(y, m)));
}

/** The dates of a rule from `from` to `to`, both included, in order. */
export function occurrences(
  rule: Recurrence,
  from: CalendarDate,
  to: CalendarDate,
  limit = Infinity,
): CalendarDate[] {
  const first = rule.startDate > from ? rule.startDate : from;
  const last = rule.endDate !== null && rule.endDate < to ? rule.endDate : to;
  const dates: CalendarDate[] = [];
  if (first > last) return dates;
  // Dates only grow from step to step, so start a little before `first` and walk on.
  for (let index = stepsBefore(rule, first); ; index++) {
    const date = nthOccurrence(rule, index);
    if (date.length !== 10 || date > last || dates.length >= limit) break;
    if (date >= first) dates.push(date);
  }
  return dates;
}

/** A step of the rule whose date is not after `date`, near it. */
function stepsBefore(rule: Recurrence, date: CalendarDate): number {
  const days = daysBetween(rule.startDate, date);
  if (days <= 0) return 0;
  switch (rule.unit) {
    case 'day':
      return Math.floor(days / rule.every);
    case 'week':
      if (rule.weekdays?.length) {
        const start = (weekday(rule.startDate) + 6) % 7;
        const offsets = weekOffsets(rule.weekdays);
        return Math.max(
          0,
          Math.floor((days + start) / (7 * rule.every)) * offsets.length -
            offsets.filter((d) => d < start).length,
        );
      }
      return Math.floor(days / (7 * rule.every));
    case 'month':
    case 'year': {
      const [sy, sm] = dateParts(rule.startDate);
      const [y, m] = dateParts(date);
      const months = (y - sy) * 12 + (m - sm);
      const perStep = rule.every * (rule.unit === 'month' ? 1 : 12);
      return Math.max(0, Math.floor(months / perStep) - 1);
    }
  }
}

const weekOffsets = (days: number[]) =>
  [...new Set(days.map((d) => (d + 6) % 7))].sort((a, b) => a - b);

export function nextOccurrences(rule: Recurrence, from: CalendarDate, count = 5) {
  return occurrences(rule, from, '9999-12-31', count);
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** 1st, 2nd, 3rd, 4th, … 11th, 12th, 13th, … 21st. */
export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const suffix = teen ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${suffix}`;
}

/** What a rule does, in a few plain words: "Every 2 weeks on Tuesday". */
export function describeRule(
  rule: Pick<Recurrence, 'unit' | 'every' | 'startDate' | 'weekdays' | 'anchorDay'>,
): string {
  const { unit, every, startDate } = rule;
  const each = (one: string, many: string) =>
    every === 1 ? `Every ${one}` : `Every ${every} ${many}`;
  const [, month, firstDay] = dateParts(startDate);
  const day = rule.anchorDay ?? firstDay;
  switch (unit) {
    case 'day':
      return each('day', 'days');
    case 'week':
      if (rule.weekdays?.length) {
        const offsets = weekOffsets(rule.weekdays);
        if (every === 1 && offsets.join() === '0,1,2,3,4') return 'Every weekday';
        if (every === 1 && offsets.join() === '5,6') return 'Every weekend';
        return (
          each('week', 'weeks') + ' on ' + offsets.map((d) => WEEKDAYS[(d + 1) % 7]).join(', ')
        );
      }
      return `${each('week', 'weeks')} on ${WEEKDAYS[weekday(startDate)]}`;
    case 'month':
      return `${each('month', 'months')} on the ${ordinal(day)}${day > 28 ? ', or the last day of a shorter month' : ''}`;
    case 'year':
      return `${each('year', 'years')} on ${day} ${MONTHS[month - 1]}${month === 2 && day === 29 ? ', or 28 February in other years' : ''}`;
  }
}
