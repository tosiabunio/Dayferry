import { msg, pack, locale } from './i18n.ts';
import { nextOccurrences, type Rule, type CalendarDate, type Recurrence } from '@dayferry/domain';
import { shortDate } from './days.ts';

/** What a rule does and over which days: "Every week on Tuesday, until 31 Mar 2027". */
export function ruleSummary(rule: Recurrence, today: CalendarDate): string {
  let summary = pack().describeRule(rule);
  if (rule.startDate > today) summary += msg(', from {0}', shortDate(rule.startDate));
  if (rule.endDate !== null)
    summary += msg(rule.endDate < today ? ', ended {0}' : ', until {0}', shortDate(rule.endDate));
  return summary;
}

// Compare the average gap in days, including weekly rules with multiple weekdays.
function gap(rule: Rule) {
  const days = { day: 1, week: 7, month: 365.2425 / 12, year: 365.2425 };
  return (rule.every * days[rule.unit]) / (rule.unit === 'week' ? rule.weekdays?.length || 1 : 1);
}

export function browseRules(
  rules: readonly Rule[],
  today: CalendarDate,
  query: string,
  status: string,
  sort: string,
) {
  const needle = query.trim().toLocaleLowerCase(locale());
  return rules
    .filter((rule) => rule.text.toLocaleLowerCase(locale()).includes(needle))
    .map((rule) => ({ rule, next: nextOccurrences(rule, today, 1)[0] }))
    .filter(({ next }) => status === 'all' || (status === 'active') === !!next)
    .sort((a, b) => {
      const diff =
        sort === 'next'
          ? (a.next ?? '9999-99-99').localeCompare(b.next ?? '9999-99-99')
          : sort === 'frequency'
            ? gap(a.rule) - gap(b.rule)
            : 0;
      return diff || a.rule.text.localeCompare(b.rule.text, locale());
    });
}
