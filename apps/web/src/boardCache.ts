import {
  addDays,
  todayIn,
  comparePositions,
  type CalendarDate,
  type Todo,
  type List,
  type Rule,
  type Tab,
  type Settings,
  type Place,
} from '@dayferry/domain';
import type { BoardState } from './store.ts';

/** The days kept on the device, either side of today: enough to read offline, not every day seen. */
const SNAPSHOT_DAYS = 60;
/** The board as last seen, kept on the device so that it opens without a connection. */
export interface Snapshot {
  userId: string;
  savedAt: string;
  lastSavedAt?: string | null;
  today: CalendarDate | null;
  todos: Todo[];
  days: CalendarDate[];
  tabs: Tab[] | null;
  lists: List[];
  rules: Rule[] | null;
  settings: Settings | null;
}

export const SNAPSHOT_KEY = 'snapshot';

export function makeSnapshot(state: BoardState, userId: string): Snapshot {
  const { today, todos, loadedDays, tabs, lists, rules, settings } = state;
  const from = today ? addDays(today, -SNAPSHOT_DAYS) : '';
  const to = today ? addDays(today, SNAPSHOT_DAYS) : '\uffff';
  const days = [...loadedDays].filter((day) => day >= from && day <= to);
  const kept = new Set(days);
  return {
    userId,
    lastSavedAt: state.lastSavedAt,
    savedAt: new Date().toISOString(),
    today,
    todos: [...todos.values()].filter((t) => t.listId !== null || kept.has(t.day!)),
    days,
    tabs: tabs ? [...tabs] : null,
    lists: [...lists],
    rules: rules ? [...rules] : null,
    settings,
  };
}

export function restoreSnapshot(
  state: BoardState,
  snapshot: Snapshot,
  freshDays: ReadonlySet<CalendarDate>,
  listsFresh: boolean,
  rulesFresh: boolean,
): Partial<BoardState> {
  const todos = new Map(state.todos);
  for (const todo of snapshot.todos) {
    const known = todo.listId !== null ? listsFresh : freshDays.has(todo.day!);
    if (!known && !todos.has(todo.id)) todos.set(todo.id, todo);
  }
  const settings = state.settings ?? snapshot.settings;
  const today = state.today ?? (settings ? todayIn(settings.timezone, new Date()) : snapshot.today);
  const stale = !listsFresh && snapshot.tabs !== null;
  return {
    today,
    todos,
    lastSavedAt: state.lastSavedAt ?? snapshot.lastSavedAt ?? null,
    loadedDays: new Set([...state.loadedDays, ...snapshot.days]),
    tabs: stale ? snapshot.tabs : state.tabs,
    lists: stale ? snapshot.lists : state.lists,
    rules: rulesFresh ? state.rules : (snapshot.rules ?? state.rules),
    settings,
  };
}

// Board updates replace the map. Index each version once, even when many columns render.
const byPlace = new WeakMap<ReadonlyMap<string, Todo>, Map<string, Todo[]>>();
const keyOf = (place: Place) =>
  place.day !== undefined ? 'day:' + place.day : 'list:' + place.listId;

/** The to-dos of one day, in order. */
export function todosOnDay(todos: ReadonlyMap<string, Todo>, day: CalendarDate): Todo[] {
  return todosIn(todos, { day });
}

/** The to-dos of a day or a list, in order. */
export function todosIn(todos: ReadonlyMap<string, Todo>, place: Place): Todo[] {
  let index = byPlace.get(todos);
  if (!index) {
    index = new Map<string, Todo[]>();
    for (const todo of todos.values()) {
      const key = keyOf(placeOf(todo));
      const group = index.get(key);
      if (group) group.push(todo);
      else index.set(key, [todo]);
    }
    byPlace.set(todos, index);
  }
  return [...(index.get(keyOf(place)) ?? [])].sort(comparePositions);
}

/** Where a to-do sits. */
export const placeOf = (todo: Todo): Place =>
  todo.listId !== null ? { listId: todo.listId } : { day: todo.day! };

/**
 * The server's rows over the local ones, except those to keep as shown: a kept row stays as it
 * is here, or stays gone if it was deleted here, and one made here that the server has not
 * answered for yet stays too.
 */
export function mergeRows<T extends { id: string }>(
  incoming: readonly T[],
  local: readonly T[],
  keep: (id: string) => boolean,
): T[] {
  const localById = new Map(local.map((row) => [row.id, row]));
  const seen = new Set<string>();
  const rows: T[] = [];
  for (const row of incoming) {
    seen.add(row.id);
    if (!keep(row.id)) rows.push(row);
    else if (localById.has(row.id)) rows.push(localById.get(row.id)!);
  }
  for (const row of local) if (!seen.has(row.id) && keep(row.id)) rows.push(row);
  return rows;
}

/**
 * The server's to-dos for some part of the board (`covered`), over the local ones: to-dos that
 * part no longer holds go, unless kept as shown.
 */
export function mergeTodos(
  local: ReadonlyMap<string, Todo>,
  incoming: readonly Todo[],
  covered: (todo: Todo) => boolean,
  keep: (id: string) => boolean,
): Map<string, Todo> {
  const todos = new Map(local);
  const ids = new Set(incoming.map((t) => t.id));
  for (const [id, todo] of todos) if (covered(todo) && !ids.has(id) && !keep(id)) todos.delete(id);
  for (const todo of incoming) if (!keep(todo.id)) todos.set(todo.id, todo);
  return todos;
}
