import { expect, it } from 'vitest';
import type { Rule } from '@dayferry/domain';
import { browseRules } from '../src/rules.ts';
const today = '2027-01-04';
const daily: Rule = {
  id: 'a',
  text: 'Żagle',
  unit: 'day',
  every: 2,
  startDate: today,
  endDate: today,
  createdAt: '',
  updatedAt: '',
};
const rules: Rule[] = [
  daily,
  {
    ...daily,
    id: 'b',
    text: 'Boat',
    unit: 'week',
    every: 1,
    weekdays: [2, 3, 4, 5],
    endDate: null,
  },
  { ...daily, id: 'c', text: 'Archive', startDate: '2027-01-01', endDate: '2027-01-03' },
];
it('includes the last scheduled day and searches localized titles', () => {
  expect(browseRules(rules, today, ' ŻAG ', 'active', 'title')).toEqual([
    { rule: daily, next: today },
  ]);
  expect(browseRules(rules, today, '', 'ended', 'title').map((x) => x.rule.id)).toEqual(['c']);
});
it('orders by actual weekly frequency, title or next scheduled date with ended rules last', () => {
  const ids = (sort: string) => browseRules(rules, today, '', 'all', sort).map((x) => x.rule.id);
  expect(ids('frequency')).toEqual(['b', 'c', 'a']);
  expect(ids('next')).toEqual(['a', 'b', 'c']);
  expect(ids('title')).toEqual(['c', 'b', 'a']);
});
