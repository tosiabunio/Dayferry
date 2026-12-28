import { describe, expect, it } from 'vitest';
import { comparePositions, placeAfter, positionAfter, positionBetween } from '../src/positions.ts';

describe('positions', () => {
  it('keep appending in order', () => {
    const keys: string[] = [];
    let last: string | null = null;
    for (let i = 0; i < 200; i++) {
      last = positionAfter(last);
      keys.push(last);
    }
    expect([...keys].sort()).toEqual(keys);
  });

  it('fit between any two neighbours, many times over', () => {
    let low = positionAfter(null);
    const high = positionAfter(low);
    for (let i = 0; i < 50; i++) {
      const middle = positionBetween(low, high);
      expect(low < middle && middle < high).toBe(true);
      low = middle;
    }
  });

  it('sort the way SQLite compares text, byte by byte', () => {
    // Base-62 digits: 0-9 sort before A-Z before a-z, as in ASCII.
    const keys = ['a0', 'a0V', 'a1', 'Zz', 'b00'];
    const byBytes = [...keys].sort((x, y) => Buffer.compare(Buffer.from(x), Buffer.from(y)));
    expect([...keys].sort()).toEqual(byBytes);
  });

  it('break ties by creation time, then id', () => {
    const a = { position: 'a0', createdAt: '2026-12-08T10:00:00.000Z', id: 'b' };
    const b = { position: 'a0', createdAt: '2026-12-08T10:00:01.000Z', id: 'a' };
    const c = { position: 'a0', createdAt: '2026-12-08T10:00:01.000Z', id: 'c' };
    expect([c, b, a].sort(comparePositions)).toEqual([a, b, c]);
  });
});

describe('placing a moved to-do', () => {
  /** Siblings with fresh, distinct positions, named a, b, c, … */
  const day = (count: number) => {
    let last: string | null = null;
    return Array.from({ length: count }, (_, i) => {
      last = positionAfter(last);
      return { id: String.fromCharCode(97 + i), position: last };
    });
  };
  /** The ids in order once the moved to-do, `x`, takes its new position. */
  const orderAfter = (siblings: { id: string; position: string }[], afterId: string | null) => {
    const { position, others } = placeAfter(siblings, afterId);
    const moved = new Map(others.map((o) => [o.id, o.position]));
    return [
      ...siblings.map((s) => ({ id: s.id, position: moved.get(s.id) ?? s.position })),
      {
        id: 'x',
        position,
      },
    ]
      .sort((p, q) => (p.position < q.position ? -1 : 1))
      .map((p) => p.id)
      .join('');
  };

  it('lands at the top, between two others, or at the end', () => {
    expect(orderAfter(day(3), null)).toBe('xabc');
    expect(orderAfter(day(3), 'a')).toBe('axbc');
    expect(orderAfter(day(3), 'c')).toBe('abcx');
  });

  it('lands alone on an empty day', () => {
    expect(placeAfter([], null)).toEqual({ position: positionAfter(null), others: [] });
  });

  it('changes only its own position when there is room', () => {
    expect(placeAfter(day(3), 'b').others).toEqual([]);
  });

  it('goes to the end when the to-do it was to follow has gone', () => {
    expect(orderAfter(day(3), 'gone')).toBe('abcx');
  });

  it('numbers the day again when its neighbours share a position', () => {
    // A restored to-do can come back with the position another one was given meanwhile.
    const [a, b, c] = day(3);
    const tied = [a!, b!, { id: 'c', position: b!.position }, { id: 'd', position: c!.position }];
    const { position, others } = placeAfter(tied, 'b');
    expect(others.map((o) => o.id)).toEqual(['a', 'b', 'c', 'd']);
    const all = [...others, { id: 'x', position }].sort((p, q) =>
      p.position < q.position ? -1 : 1,
    );
    expect(all.map((p) => p.id).join('')).toBe('abxcd');
    expect(new Set(all.map((p) => p.position)).size).toBe(5);
  });
});
