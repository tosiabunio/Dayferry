import { expect, it } from 'vitest';
import {
  breakMinutes,
  breakSession,
  preference,
  fresh,
  remaining,
  restoreTimer,
  toggle,
  displayTime,
} from '../src/timer.ts';
it('uses a deadline instead of counting ticks, including across reload and sleep', () => {
  const running = toggle(fresh(25), 500);
  const reloaded = restoreTimer(JSON.stringify(running));
  expect(displayTime(remaining(reloaded, 1501))).toBe('24:59');
  expect(remaining(reloaded, 10_000_000)).toBe(0);
});
it('pauses and resumes without charging time spent paused', () => {
  const paused = toggle(toggle(fresh(1), 1000), 25000);
  expect(remaining(paused, 180000)).toBe(36000);
  expect(remaining(toggle(paused, 180000), 181000)).toBe(35000);
  expect(displayTime(fresh(45, 'break').remaining)).toBe('05:00');
});
it('recovers from invalid persisted clocks', () => {
  for (const value of [null, '{', '{}', JSON.stringify(fresh(0))])
    expect(restoreTimer(value)).toEqual(fresh());
});

it('takes a long break after every fourth completed work session', () => {
  expect([1, 2, 3, 4, 5, 8].map((n) => breakMinutes(n, 3, 12))).toEqual([3, 3, 3, 12, 3, 12]);
  expect(restoreTimer(JSON.stringify(breakSession(20, 12))).remaining).toBe(720000);
  expect([null, '-1', '181', 'abc', '20'].map((v) => preference(v, 5))).toEqual([5, 5, 5, 5, 20]);
});
