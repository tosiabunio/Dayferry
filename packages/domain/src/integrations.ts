export interface Agenda {
  enabled: boolean;
  time: string;
  weekdays: number[];
  language: 'en' | 'pl';
  open: boolean;
  recurring: boolean;
  completed: boolean;
  notes: boolean;
  empty: boolean;
}
export interface Feed {
  open: boolean;
  recurring: boolean;
  completed: boolean;
  notes: boolean;
  labels: boolean;
  past: number;
  future: number;
}
export const defaultAgenda: Agenda = {
  enabled: false,
  time: '07:30',
  weekdays: [1, 2, 3, 4, 5, 6, 0],
  language: 'en',
  open: true,
  recurring: true,
  completed: false,
  notes: false,
  empty: false,
};
export const defaultFeed: Feed = {
  open: true,
  recurring: true,
  completed: false,
  notes: false,
  labels: false,
  past: 7,
  future: 90,
};
export interface Integrations {
  agenda: Agenda;
  feed: Feed;
  subscribed: boolean;
  mailbox: string | null;
  smtp: boolean;
  incoming: boolean;
  calendar: boolean;
  lastSent: string | null;
  lastError: string | null;
  timezone: string;
}
