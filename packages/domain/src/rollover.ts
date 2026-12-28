import { generateNKeysBetween } from 'fractional-indexing';
import type { CalendarDate } from './dates.ts';
import { comparePositions, type Placed, type Position } from './positions.ts';

/** An unfinished to-do on a day before today. */
export interface Unfinished extends Placed {
  day: CalendarDate;
  createdAt: string;
}

/**
 * New positions for the unfinished to-dos of earlier days, which go to the top of today: the
 * oldest day first, each day's to-dos in their order, all of them above what today already
 * holds. `firstToday` is the position of today's first to-do, or null if today is empty.
 */
export function rolloverPositions(
  unfinished: readonly Unfinished[],
  firstToday: Position | null,
): Placed[] {
  const ordered = [...unfinished].sort((a, b) =>
    a.day === b.day ? comparePositions(a, b) : a.day < b.day ? -1 : 1,
  );
  const keys = generateNKeysBetween(null, firstToday, ordered.length);
  return ordered.map((todo, i) => ({ id: todo.id, position: keys[i]! }));
}
