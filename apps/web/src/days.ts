import { msg, locale } from './i18n.ts';
import {
  addDays,
  daysBetween,
  toUtcDate,
  type CalendarDate,
  type List,
  type Tab,
  type Todo,
} from '@dayferry/domain';

/** Below this width the board is a phone's: one day at a time, changed by swiping. */
export const PHONE_MAX_WIDTH = 700;
/** The narrowest a day column may be; fewer columns are shown than chosen rather than narrower. */
export const MIN_COLUMN_WIDTH = 180;
/** Days loaded on each side of those shown, so moving a day or a screen needs no wait. */
export const LOAD_MARGIN = 7;

/** How many columns to show: one on a phone, else the chosen number if they fit. */
export function effectiveColumns(chosen: number, width: number): number {
  if (width < PHONE_MAX_WIDTH) return 1;
  return Math.max(1, Math.min(chosen, Math.floor(width / MIN_COLUMN_WIDTH)));
}

/** `count` consecutive days from `start`. */
export function visibleDays(start: CalendarDate, count: number): CalendarDate[] {
  return Array.from({ length: count }, (_, i) => addDays(start, i));
}

/** The days to load so that those shown, and a margin on each side, are at hand. */
export function loadWindow(start: CalendarDate, count: number): { from: string; to: string } {
  return { from: addDays(start, -LOAD_MARGIN), to: addDays(start, count - 1 + LOAD_MARGIN) };
}

const formatters = new Map<string, Intl.DateTimeFormat>();
function format(date: Date, style: 'weekday' | 'short' | 'full' | 'monthOnly' | 'monthYear') {
  const key = locale() + style;
  let formatter = formatters.get(key);
  if (!formatter) {
    const options: Record<typeof style, Intl.DateTimeFormatOptions> = {
      weekday: { weekday: 'long' },
      short: { day: 'numeric', month: 'short', year: 'numeric' },
      full: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
      monthOnly: { month: 'long' },
      monthYear: { month: 'long', year: 'numeric' },
    };
    formatter = new Intl.DateTimeFormat(locale(), { ...options[style], timeZone: 'UTC' });
    formatters.set(key, formatter);
  }
  return formatter.format(date);
}

/** "Tuesday" */
export const weekdayName = (date: CalendarDate): string => format(toUtcDate(date), 'weekday');
/** "8 Dec 2026" */
export const shortDate = (date: CalendarDate): string => format(toUtcDate(date), 'short');
/** "Tuesday 8 December 2026" */
export const fullDate = (date: CalendarDate): string => format(toUtcDate(date), 'full');

/** The months the days shown fall in: "December 2026", "November – December 2026", or across years. */
export function rangeLabel(first: CalendarDate, last: CalendarDate): string {
  const a = toUtcDate(first);
  const b = toUtcDate(last);
  if (first.slice(0, 7) === last.slice(0, 7)) return format(a, 'monthYear');
  if (first.slice(0, 4) === last.slice(0, 4))
    return `${format(a, 'monthOnly')} – ${format(b, 'monthYear')}`;
  return `${format(a, 'monthYear')} – ${format(b, 'monthYear')}`;
}

/** "Today", "Tomorrow", or "Yesterday" for days next to today; null for the rest. */
export function relativeDay(date: CalendarDate, today: CalendarDate | null): string | null {
  if (!today) return null;
  switch (daysBetween(today, date)) {
    case 0:
      return msg('Today');
    case 1:
      return msg('Tomorrow');
    case -1:
      return msg('Yesterday');
    default:
      return null;
  }
}

/** Where a to-do is, in words: its day, or its list and that list's tab. */
export function placeLabel(
  todo: Todo,
  today: CalendarDate | null,
  tabs: readonly Tab[],
  lists: readonly List[],
): string {
  if (todo.day !== null) {
    const relative = relativeDay(todo.day, today);
    return relative ? `${relative} · ${fullDate(todo.day)}` : fullDate(todo.day);
  }
  const list = lists.find((l) => l.id === todo.listId);
  const tab = tabs.find((t) => t.id === list?.tabId);
  return list ? `${list.name}${tab ? ` · ${tab.name}` : ''}` : msg('A list');
}

/** A to-do's text as the server will keep it: one line, trimmed. */
export const normalizeText = (text: string): string => text.replace(/[\r\n\t]+/g, ' ').trim();

/** Text cut to `max` characters with an ellipsis, for messages. */
export const truncate = (text: string, max = 40): string =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text;
