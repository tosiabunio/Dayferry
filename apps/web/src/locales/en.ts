import { describeRule } from '@dayferry/domain';

export const english = {
  name: 'English',
  operation: (name: string) => name.replaceAll('_', ' '),
  locale: 'en-GB',
  describeRule,
  units: {
    day: ['day', 'days'],
    week: ['week', 'weeks'],
    month: ['month', 'months'],
    year: ['year', 'years'],
  },
  pending: (n: number) => `${n} pending ${n === 1 ? 'change' : 'changes'}`,
  sync: (n: number) => `${n} pending ${n === 1 ? 'change' : 'changes'} in this tab`,
  waiting: (n: number) =>
    `Offline. ${n} ${n === 1 ? 'change waits' : 'changes wait'} on this device, to be saved once you are back.`,
  minutes: (n: number) => `${n} ${n === 1 ? 'minute' : 'minutes'} ago`,
  trash: (n: number) =>
    `Restore to-dos to their original day or list for ${n} days after deletion.`,
  tasks: (n: number) => `${n} ${n === 1 ? 'to-do' : 'to-dos'}`,
  lists: (n: number) => `${n} ${n === 1 ? 'list' : 'lists'}`,
  form: (n: number): number => (n === 1 ? 0 : 1),
};
