import { msg, pack } from './i18n.ts';
import { type CalendarDate, type Recurrence } from '@dayferry/domain';
import { shortDate } from './days.ts';

/** What a rule does and over which days: "Every week on Tuesday, until 31 Mar 2027". */
export function ruleSummary(rule: Recurrence, today: CalendarDate): string {
  let summary = pack().describeRule(rule);
  if (rule.startDate > today) summary += msg(', from {0}', shortDate(rule.startDate));
  if (rule.endDate !== null)
    summary += msg(rule.endDate < today ? ', ended {0}' : ', until {0}', shortDate(rule.endDate));
  return summary;
}
