import { generateKeyBetween, generateNKeysBetween } from 'fractional-indexing';

/**
 * Where a to-do sits within its day or list: a fractional index, a short string that sorts
 * between its neighbours byte by byte. Moving a to-do rewrites only its own position. SQLite
 * compares text byte by byte by default, so `ORDER BY position` agrees with these keys.
 */
export type Position = string;

/** A position after `last`, or the first position when the day or list is empty. */
export function positionAfter(last: Position | null): Position {
  return generateKeyBetween(last, null);
}

/** A position between two neighbours; either may be null for the start or the end. */
export function positionBetween(before: Position | null, after: Position | null): Position {
  return generateKeyBetween(before, after);
}

/** Orders to-dos as the server does: by position, then by when they were made, then by id. */
export function comparePositions(
  a: { position: Position; createdAt: string; id: string },
  b: { position: Position; createdAt: string; id: string },
): number {
  if (a.position !== b.position) return a.position < b.position ? -1 : 1;
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** A to-do and its place in a day or a list. */
export interface Placed {
  id: string;
  position: Position;
}

/**
 * Where a to-do lands when it is moved to just after `afterId` among `siblings`, or to the top
 * for null. `siblings` are the other to-dos of the day or list it goes to, in order, without the
 * one moving. An `afterId` that is not among them, because another device moved or deleted it
 * meanwhile, puts the to-do at the end, where new to-dos go.
 *
 * Usually only the moving to-do changes. If its two new neighbours share a position, which a
 * restored to-do can cause, no position fits between them, and the whole day or list is
 * numbered again; `others` then holds the new positions of the rest.
 */
export function placeAfter(
  siblings: readonly Placed[],
  afterId: string | null,
): { position: Position; others: Placed[] } {
  const found = afterId === null ? -1 : siblings.findIndex((s) => s.id === afterId);
  const index = afterId !== null && found < 0 ? siblings.length - 1 : found;
  const low = siblings[index]?.position ?? null;
  const high = siblings[index + 1]?.position ?? null;
  if (low === null || high === null || low < high)
    return { position: generateKeyBetween(low, high), others: [] };

  const keys = generateNKeysBetween(null, null, siblings.length + 1);
  const others = siblings.map((s, i) => ({ id: s.id, position: keys[i <= index ? i : i + 1]! }));
  return { position: keys[index + 1]!, others };
}
