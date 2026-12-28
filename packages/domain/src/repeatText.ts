import { EVERY_MAX, type RecurrenceUnit } from './recurrence.ts';
import { foldForSearch, rowKind } from './text.ts';

export interface RepeatText {
  text: string;
  unit: RecurrenceUnit;
  every: number;
  weekdays?: number[];
}
const units: Record<string, RecurrenceUnit> = {
  day: 'day',
  days: 'day',
  dzien: 'day',
  dni: 'day',
  week: 'week',
  weeks: 'week',
  tydzien: 'week',
  tygodnie: 'week',
  tygodni: 'week',
  month: 'month',
  months: 'month',
  miesiac: 'month',
  miesiace: 'month',
  miesiecy: 'month',
  year: 'year',
  years: 'year',
  rok: 'year',
  lata: 'year',
  lat: 'year',
};
const names = [
  ['sunday', 'sundays', 'sun', 'niedziela', 'niedziele', 'nd'],
  ['monday', 'mondays', 'mon', 'poniedzialek', 'poniedzialki', 'pon'],
  ['tuesday', 'tuesdays', 'tue', 'wtorek', 'wtorki', 'wt'],
  ['wednesday', 'wednesdays', 'wed', 'sroda', 'srode', 'srody', 'sr'],
  ['thursday', 'thursdays', 'thu', 'czwartek', 'czwartki', 'czw'],
  ['friday', 'fridays', 'fri', 'piatek', 'piatki', 'pt'],
  ['saturday', 'saturdays', 'sat', 'sobota', 'sobote', 'soboty', 'sob'],
];

function schedule(phrase: string): Omit<RepeatText, 'text'> | null {
  if (/^(codziennie|daily|kazdego dnia)$/.test(phrase)) return { unit: 'day', every: 1 };
  if (
    /^(every weekdays?|weekdays|w dni robocze|co dzien roboczy|od poniedzialku do piatku)$/.test(
      phrase,
    )
  )
    return { unit: 'week', every: 1, weekdays: [1, 2, 3, 4, 5] };
  if (/^(every weekends?|weekends|w weekendy|co weekend|w kazdy weekend)$/.test(phrase))
    return { unit: 'week', every: 1, weekdays: [6, 0] };
  const interval = /^(?:every|co) (?:(other|drugi|\d{1,3}) )?([a-z]+)$/.exec(phrase);
  if (interval && Object.hasOwn(units, interval[2]!)) {
    const every = interval[1] === 'other' || interval[1] === 'drugi' ? 2 : Number(interval[1] ?? 1);
    return every >= 1 && every <= EVERY_MAX ? { unit: units[interval[2]!]!, every } : null;
  }
  // A single "on Friday" or "w piątek" can easily describe a one-off plan.
  if (
    /^(on|w|we) (sunday|monday|tuesday|wednesday|thursday|friday|saturday|poniedzialek|wtorek|srode|czwartek|piatek|sobote)$/.test(
      phrase,
    )
  )
    return null;
  const list = /^(?:every|on|co|w|we) (.+)$/.exec(phrase);
  if (!list) return null;
  const days = list[1]!
    .replace(/^kazd[ay] /, '')
    .split(/ *, *(?:and |i )?| (?:and|i) /)
    .map((word) => names.findIndex((day) => day.includes(word)));
  if (days.includes(-1) || days.length > 7) return null;
  return { unit: 'week', every: 1, weekdays: [...new Set(days)] };
}

/** Recognise only a complete trailing schedule. Preserve the spelling of the task. */
export function parseRepeatText(raw: string): RepeatText | null {
  const line = raw.trim().replace(/\s+/g, ' ');
  if (rowKind(line) !== 'todo' || line.startsWith('\\')) return null;
  const folded = foldForSearch(line);
  for (const match of folded.matchAll(
    / (?=every |co |codziennie$|daily$|weekdays$|weekends$|w |we |on |od |kazdego )/g,
  )) {
    if (line.length - match.index > 160) continue;
    const parsed = schedule(folded.slice(match.index + 1));
    if (parsed) return { text: line.slice(0, match.index), ...parsed };
  }
  return null;
}
