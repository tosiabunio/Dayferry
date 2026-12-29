/**
 * What the API and the web client say to each other. Both sides import these types, so a change
 * to one is a type error in the other.
 */
import type { DayLabel } from './calendar.ts';
import type { CalendarDate } from './dates.ts';
import type { Position } from './positions.ts';
import type { Recurrence } from './recurrence.ts';

/** The owner of the instance, once signed in. */
export interface CurrentUser {
  id: string;
  email: string;
  name: string | null;
}

/** Ways to sign in that this instance offers. */
export interface SignInOptions {
  google: boolean;
  /** Development only: sign in without a provider. Never offered in production. */
  dev: boolean;
}

/** `GET /api/session`: who is signed in, and how one could sign in if nobody is. */
export interface SessionInfo {
  user: CurrentUser | null;
  signIn: SignInOptions;
}

/** Why a sign-in sent the browser back without a session, as `?auth_error=` on the address. */
export type SignInError = 'refused' | 'unverified' | 'expired' | 'failed' | 'unavailable';

export interface Health {
  ok: true;
  env: string;
  schemaVersion: string | null;
}

/** The longest to-do text, in characters. Notes hold anything longer. */
export const TODO_TEXT_MAX = 1000;
/** The widest range of days one `GET /api/days` may ask for. */
export const DAYS_RANGE_MAX = 93;

export const HIGHLIGHTS = ['yellow', 'orange', 'pink', 'purple', 'blue', 'green'] as const;
export type Highlight = (typeof HIGHLIGHTS)[number];

/** A to-do, on a day or in a list. */
export interface Todo {
  imageIds?: string[];
  id: string;
  text: string;
  highlight?: Highlight | null;
  notes: string;
  done: boolean;
  doneAt: string | null;
  /** Set for a to-do on a day. */
  day: CalendarDate | null;
  /** Set for a to-do in an undated list. */
  listId: string | null;
  position: Position;
  ruleId: string | null;
  occurrence: CalendarDate | null;
  createdAt: string;
  updatedAt: string;
}

/** `GET /api/days?from=&to=`: the to-dos on the days from `from` to `to`, both included. */
export interface DaysResponse {
  /** Today in the owner's timezone, by the server's clock. */
  today: CalendarDate;
  from: CalendarDate;
  to: CalendarDate;
  todos: Todo[];
}

/** Where a to-do sits: on a day, or in an undated list. */
export type Place = { day: CalendarDate; listId?: never } | { listId: string; day?: never };

/**
 * `POST /api/todos`, at the end by default or first with atTop. The client may choose the id, so it can
 * show the to-do before the answer.
 */
export type CreateTodoRequest = Place & {
  notes?: string;
  atTop?: boolean;
  copyImagesFrom?: string;
  highlight?: Highlight | null;
  id?: string;
  text: string;
};

/** `PATCH /api/todos/:id`: any of these, at least one. */
export interface UpdateTodoRequest {
  text?: string;
  highlight?: Highlight | null;
  notes?: string;
  done?: boolean;
}

/**
 * `POST /api/todos/:id/move`: the day or list the to-do goes to, and the to-do it goes after
 * there, or null for the top.
 */
export type MoveTodoRequest = Place & {
  after: string | null;
};

/** The moved to-do, and any others in its new place whose positions changed to make room. */
export interface MoveTodoResponse {
  todo: Todo;
  others: Todo[];
}

/** The longest name of a list or a tab. */
export const LIST_NAME_MAX = 100;

/** A tab: a group of lists in the lower pane. */
export interface Tab {
  id: string;
  name: string;
  position: Position;
  createdAt: string;
  updatedAt: string;
}

/** An undated list, such as "Someday" or "Books to read". */
export interface List {
  id: string;
  tabId: string;
  name: string;
  position: Position;
  createdAt: string;
  updatedAt: string;
}

/** `GET /api/lists`: every tab and list, and the to-dos in the lists, each in order. */
export interface ListsResponse {
  tabs: Tab[];
  lists: List[];
  todos: Todo[];
}

/** `POST /api/tabs`, at the end. */
export interface CreateTabRequest {
  id?: string;
  name: string;
}

/** `POST /api/lists`, at the end of a tab. */
export interface CreateListRequest {
  id?: string;
  tabId: string;
  name: string;
}

/** `PATCH /api/tabs/:id` and `PATCH /api/lists/:id`. */
export interface RenameRequest {
  name: string;
}

/** `POST /api/tabs/:id/move`: the tab it goes after, or null for the first place. */
export interface MoveTabRequest {
  after: string | null;
}

/** `POST /api/lists/:id/move`: the tab it goes to, and the list it goes after there. */
export interface MoveListRequest {
  tabId: string;
  after: string | null;
}

/**
 * A repeating to-do. The server makes a to-do for each of its dates, up to the days shown and
 * no earlier than today; each is then a to-do of its own, edited, moved, or deleted alone.
 */
export interface Rule extends Recurrence {
  resetChecks?: boolean;
  highlight?: Highlight | null;
  notes?: string;
  id: string;
  text: string;
  createdAt: string;
  updatedAt: string;
}

/** `POST /api/rules`. Without an end date, the rule goes on for ever. */
export interface CreateRuleRequest extends Omit<Recurrence, 'endDate' | 'anchorDay'> {
  resetChecks?: boolean;
  highlight?: Highlight | null;
  notes?: string;
  sourceTodoId?: string;
  id?: string;
  text: string;
  endDate?: CalendarDate | null;
}

/**
 * `PATCH /api/rules/:id`: any of the rule's fields. Its to-dos from today on that are as the rule
 * made them follow the change; those edited, moved, or done stay as they are.
 */
export type UpdateRuleRequest = Partial<Omit<CreateRuleRequest, 'id' | 'sourceTodoId'>> & {
  scope?: 'all' | 'future';
  fromOccurrence?: string;
  splitId?: string;
};

/** The most to-dos one search returns, and the longest query it takes. */
export const SEARCH_LIMIT = 100;
export const SEARCH_QUERY_MAX = 200;

/**
 * `GET /api/search?q=`: to-dos whose text or notes hold the query, ignoring case and accents.
 * Those on days come first, latest day first; then those in lists, list by list. `more` says
 * there were more than `SEARCH_LIMIT`.
 */
export interface SearchResponse {
  todos: Todo[];
  more: boolean;
}

/**
 * The header each browser tab sends with its requests: an id of its own choosing, so that it
 * can tell its own changes from another device's when they come back as events.
 */
export const CLIENT_HEADER = 'x-my2do-client';

/**
 * The header a change to a to-do is sent with: when it was made, by the device's clock, as an
 * ISO time. A change kept while offline reaches the server late; it is applied only if no later
 * change to the same to-do got there first, so the last change wins.
 */
export const CHANGED_AT_HEADER = 'x-my2do-changed-at';

/**
 * A `change` event on `GET /api/events` (server-sent events): something changed on these days,
 * in the lists, in the repeating to-dos, or in the settings. `source` is the client id of the tab that made the change,
 * if it sent one.
 */
export interface ChangeEvent {
  days: CalendarDate[];
  lists: boolean;
  rules: boolean;
  settings: boolean;
  source: string | null;
}

export type Theme = 'light' | 'dark';
export type ColumnCount = 1 | 3 | 5 | 7;
export type Size = 's' | 'm' | 'l';

/** The owner's preferences. */
export interface Settings {
  timezone: string;
  theme: Theme;
  columns: ColumnCount;
  textSize: Size;
  spacing: Size;
  showCompleted: boolean;
  ruledLines: boolean;
  polishHolidays: boolean;
  calendars: string[];
  swipeTasks: boolean;
  bulletStyle: 'plain' | 'circle' | 'square' | 'indent';
  dayLabels: Record<string, DayLabel>;
  startOn: 'today' | 'yesterday';
  accent: string;
  listsCollapsed: boolean;
  /** The height of the lists pane on a PC, in pixels. */
  listsHeight: number;
}

/** A restorable to-do, newest deletion first in GET /api/trash. */
export type TrashedTodo = Todo & { deletedAt: string };
export const TRASH_DAYS = 30;

/** A row as kept, deleted ones too: `deletedAt` says when, or null. */
export type Kept<T> = T & { deletedAt: string | null };

/**
 * `GET /api/export`: everything, to keep or to read elsewhere. Deleted rows are included
 * until they are purged, each with `deletedAt`.
 */
export interface ExportFile {
  app: 'dayferry';
  exportedAt: string;
  /** The last database migration applied, such as `0002_lists_pane`: how to read the rest. */
  schemaVersion: string | null;
  settings: Settings;
  tabs: Kept<Tab>[];
  lists: Kept<List>[];
  rules: Kept<Rule>[];
  todos: (Kept<Todo> & { images?: string[] })[];
}

/** `PATCH /api/settings`: any of the preferences, at least one. */
export type SettingsPatch = Partial<Settings>;

export const IMPORT_LIMIT = 16 * 1024 * 1024;
export interface ImportPreview {
  confirmation: string;
  exportedAt: string;
  tabs: number;
  lists: number;
  rules: number;
  labels: number;
  todos: number;
  deleted: number;
  skipped: number;
  preferences: boolean;
}

export type AgentScope = 'read' | 'write';
export interface AgentToken {
  id: string;
  name: string;
  scope: AgentScope;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
}
export interface AgentActivity {
  id: number;
  name: string;
  tokenId: string;
  operation: string;
  target: string | null;
  at: string;
  status: number;
}
export interface AgentOverview {
  tokens: AgentToken[];
  history: AgentActivity[];
  now: string;
}
