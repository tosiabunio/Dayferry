import { describe, expect, it } from 'vitest';
import { positionAfter } from '../src/positions.ts';
import { rolloverPositions, type Unfinished } from '../src/rollover.ts';

const at = '2026-12-01T10:00:00.000Z';

/** To-dos on one day, in the order given. */
function onDay(day: string, ...ids: string[]): Unfinished[] {
  let last: string | null = null;
  return ids.map((id) => {
    last = positionAfter(last);
    return { id, day, position: last, createdAt: at };
  });
}

const order = (placed: { id: string; position: string }[]) =>
  [...placed].sort((a, b) => (a.position < b.position ? -1 : 1)).map((p) => p.id);

describe('rollover', () => {
  it('puts the oldest day first, each day in its own order', () => {
    const unfinished = [
      ...onDay('2026-12-07', 'mon-1', 'mon-2'),
      ...onDay('2026-12-04', 'fri-1', 'fri-2', 'fri-3'),
    ];
    expect(order(rolloverPositions(unfinished, null))).toEqual([
      'fri-1',
      'fri-2',
      'fri-3',
      'mon-1',
      'mon-2',
    ]);
  });

  it('goes above what today already holds', () => {
    const today = onDay('2026-12-08', 'today-1')[0]!;
    const placed = rolloverPositions(onDay('2026-12-07', 'a', 'b'), today.position);
    expect(order([...placed, today])).toEqual(['a', 'b', 'today-1']);
  });

  it('keeps the order of to-dos that share a position by when they were made', () => {
    const [first, second] = onDay('2026-12-07', 'first', 'second');
    const tied: Unfinished[] = [
      { ...second!, position: first!.position, createdAt: '2026-12-07T09:00:00.000Z' },
      { ...first!, createdAt: '2026-12-07T08:00:00.000Z' },
    ];
    expect(order(rolloverPositions(tied, null))).toEqual(['first', 'second']);
  });

  it('gives every to-do its own position', () => {
    const many = onDay('2026-11-30', ...Array.from({ length: 40 }, (_, i) => `t${i}`));
    const placed = rolloverPositions(many, positionAfter(null));
    expect(new Set(placed.map((p) => p.position)).size).toBe(40);
  });

  it('has nothing to do when nothing is unfinished', () => {
    expect(rolloverPositions([], null)).toEqual([]);
  });
});
