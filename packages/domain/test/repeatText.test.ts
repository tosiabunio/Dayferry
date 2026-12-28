import { expect, it } from 'vitest';
import { parseRepeatText } from '../src/repeatText.ts';

it.each([
  ['every other day', 'day', 2],
  ['co 3 dni', 'day', 3],
  ['co miesiąc', 'month', 1],
  ['co tydzień', 'week', 1],
  ['every year', 'year', 1],
  ['CODZIENNIE', 'day', 1],
] as const)('reads %s without changing the title', (suffix, unit, every) => {
  expect(parseRepeatText('  Zażółć 🐈 ' + suffix)).toEqual({ text: 'Zażółć 🐈', unit, every });
});
it.each([
  ['every Monday, Wednesday and Friday', [1, 3, 5]],
  ['w poniedziałki, środy i piątki', [1, 3, 5]],
  ['every weekday', [1, 2, 3, 4, 5]],
  ['w dni robocze', [1, 2, 3, 4, 5]],
  ['w weekendy', [6, 0]],
  ['every weekend', [6, 0]],
] as const)('reads a weekly pattern %s', (suffix, weekdays) => {
  expect(parseRepeatText('Trening ' + suffix)).toEqual({
    text: 'Trening',
    unit: 'week',
    every: 1,
    weekdays,
  });
});
it.each([
  'every day',
  'Buy every book',
  'Dinner on Friday',
  'Spotkanie w piątek',
  'Run every 0 weeks',
  'Run every 366 days',
  'Run every Monday after lunch',
  '\\Run every Monday',
  'Trening co kilka dni',
])('leaves %s literal', (s) => expect(parseRepeatText(s)).toBeNull());
