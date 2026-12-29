import { msg, pack } from './i18n.ts';
import { Outbox, type Outgoing } from './outbox.ts';
import {
  makeSnapshot,
  restoreSnapshot,
  SNAPSHOT_KEY,
  type Snapshot,
  mergeTodos,
  mergeRows,
  placeOf,
  todosIn,
} from './boardCache.ts';
export { placeOf, todosIn, todosOnDay } from './boardCache.ts';
import {
  addDays,
  comparePositions,
  LIST_NAME_MAX,
  placeAfter,
  positionAfter,
  positionBetween,
  parseRepeatText,
  nextOccurrences,
  todayIn,
  type Highlight,
  type CalendarDate,
  type ChangeEvent,
  type DaysResponse,
  type DayLabel,
  type List,
  type ListsResponse,
  type Place,
  type RecurrenceUnit,
  type Rule,
  type Settings,
  type SettingsPatch,
  type Tab,
  type Todo,
  type TrashedTodo,
  type UpdateRuleRequest,
  type UpdateTodoRequest,
} from '@dayferry/domain';
import {
  api,
  ApiError,
  changes,
  CLIENT_ID,
  sendChange,
  type Change,
  type ChangeAnswer,
} from './api.ts';
import { normalizeText, truncate } from './days.ts';
import { device as deviceStore, type DeviceStore } from './device.ts';
import { newId } from './uuid.ts';

export interface Toast {
  id: number;
  kind: 'info' | 'error';
  message: string;
  action?: { label: string; run: () => void };
}

export interface BoardState {
  /** Today in the owner's timezone, as the server last said; null before the first answer. */
  today: CalendarDate | null;
  /** The to-dos loaded so far, on days and in lists. */
  todos: ReadonlyMap<string, Todo>;
  /** Days whose to-dos have been loaded; others are not shown as empty, only as not yet known. */
  loadedDays: ReadonlySet<CalendarDate>;
  /** The tabs of the lists pane, in order; null until loaded. */
  tabs: readonly Tab[] | null;
  /** Every list, tab by tab, each tab's in order. */
  lists: readonly List[];
  /** The repeating to-dos, oldest first; null until loaded. */
  rules: readonly Rule[] | null;
  settings: Settings | null;
  toasts: readonly Toast[];
  /** The last load failed; cleared by the next one that works. */
  loadFailed: boolean;
  /** The server was out of reach the last time it was tried; cleared once it answers. */
  offline: boolean;
  /** How many changes made here the server does not have yet. */
  unsent: number;
  lastSavedAt: string | null;
  syncing: boolean;
  savingLocal: boolean;
  storageFailed: boolean;
  trashVersion: number;
}

/** The lists of one tab, in order. */
export const listsOf = (lists: readonly List[], tabId: string): List[] =>
  lists.filter((l) => l.tabId === tabId);

/** A name for a list or a tab, as typed: one line, trimmed, not too long. */
export const normalizeName = (raw: string): string =>
  normalizeText(raw).slice(0, LIST_NAME_MAX).trim();

const sorted = <T extends { position: string; createdAt: string; id: string }>(rows: T[]): T[] =>
  rows.sort(comparePositions);

/** Lists sorted tab by tab, in the order of the tabs. */
function sortLists(lists: List[], tabs: readonly Tab[]): List[] {
  const tabOrder = new Map(tabs.map((t, i) => [t.id, i]));
  return lists.sort(
    (a, b) =>
      (tabOrder.get(a.tabId) ?? Infinity) - (tabOrder.get(b.tabId) ?? Infinity) ||
      comparePositions(a, b),
  );
}

/** What a repeating to-do is made of, as the dialog fills it in. */
export interface RuleInput {
  resetChecks?: boolean;
  highlight?: Highlight | null;
  weekdays?: number[];
  notes?: string;
  anchorDay?: number | null;
  text: string;
  unit: RecurrenceUnit;
  every: number;
  startDate: CalendarDate;
  endDate: CalendarDate | null;
}

const byAge = (a: Rule, b: Rule) =>
  a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : 1;

type Row = Todo | Tab | List | Rule;
const isRule = (row: Row): row is Rule => 'unit' in row;
const isTodo = (row: Row): row is Todo => 'done' in row;

type UndoEntry =
  | { kind: 'delete'; todo: TrashedTodo; toastId: number }
  | { kind: 'update'; todo: Todo; patch: UpdateTodoRequest; expected: UpdateTodoRequest }
  | { kind: 'move'; todo: Todo; after: string | null; destination: Place };

const MAX_TOASTS = 3;
/** How many changes back undo reaches. */
const UNDO_DEPTH = 10;
/** Several events close together, as a drag on the phone makes, cause one load. */
const REFRESH_DELAY_MS = 150;
/** How long to wait before trying the server again while it is out of reach, attempt by attempt. */
const RETRY_DELAYS_MS = [2_000, 5_000, 10_000, 30_000, 60_000];
/** How soon after a change the board is saved on the device. */
const SNAPSHOT_DELAY_MS = 500;
/** The row id the settings go by in `pending`. */
const SETTINGS = 'settings';

/**
 * The board's data, shared by its components: the days, the lists, and the settings. Changes
 * show at once and are sent to the server in the background, one at a time and in order, so
 * the server sees them as they were made. The answer to a change replaces the guess once no
 * later change to the same row is waiting. If the server refuses a change, everything shown is
 * loaded again from the server, which is the truth.
 *
 * Without a connection the board keeps working. Changes wait in an outbox, kept on the device,
 * and go out in order once the server answers again; one made while another device changed the
 * same to-do later gives way to that (see `CHANGED_AT_HEADER`). The board as last seen is kept
 * on the device too, so that it opens offline, and a board opened later sends what an earlier
 * one, since closed, left unsent.
 *
 * Another device's changes arrive as events naming what they touched, which is then loaded
 * again. A load never overwrites a row changed here after the load set out, since its answer
 * may predate that change.
 */
export class BoardStore {
  private state: BoardState = {
    today: null,
    todos: new Map(),
    loadedDays: new Set(),
    tabs: null,
    lists: [],
    rules: null,
    settings: null,
    toasts: [],
    loadFailed: false,
    offline: false,
    unsent: 0,
    lastSavedAt: null,
    syncing: false,
    savingLocal: false,
    storageFailed: false,
    trashVersion: 0,
  };
  private readonly listeners = new Set<() => void>();
  private readonly outbox: Outbox;
  private draining: Promise<void> | null = null;
  private syncFailures = 0;
  private saveRevision = 0;

  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryStep = 0;
  /** A change was held back or taken over from another board: load again once all are sent. */
  private refreshWanted = false;
  /** Days, lists, and repeating to-dos loaded from the server since the board opened, rather than
   *  shown from the device's copy. */
  private readonly freshDays = new Set<CalendarDate>();
  private listsFresh = false;
  private rulesFresh = false;
  private resyncWanted = false;
  /** The range of days last asked for, loaded again after a failure. */
  private window: { from: CalendarDate; to: CalendarDate } | null = null;
  /** Whether the lists are shown, and so loaded again with the days. */
  private listsWanted = false;
  /** Whether the repeating to-dos are wanted, and so loaded again when they change. */
  private rulesWanted = false;
  private readonly loading = new Map<string, Promise<void>>();
  /** Counts local changes; `touched` holds the count at each row's latest one. */
  private settingsRequest = 0;
  private changeSeq = 0;
  private readonly touched = new Map<string, number>();
  private refreshTimer: ReturnType<typeof setTimeout> | null = null;
  private toastSeq = 0;
  private history: UndoEntry[] = [];

  private remember(entry: UndoEntry): void {
    this.history = [...this.history, entry].slice(-UNDO_DEPTH);
  }

  get recentDeletes(): TrashedTodo[] {
    return this.history
      .flatMap((entry) =>
        entry.kind === 'delete' && !this.state.todos.has(entry.todo.id) ? [entry.todo] : [],
      )
      .reverse();
  }
  private readonly onSessionEnded: () => void;
  /** Whose board this is; without one, nothing is kept on the device. */
  private readonly userId: string | null;
  private readonly device: DeviceStore;
  /** Counts `start` and `stop`, so that a start overtaken by a stop leaves no trace. */
  private generation = 0;
  private running = false;
  /** Closed: sends nothing more, since a board opened later takes over what is left. */
  private stopped = false;
  /** Signed out: nothing more is kept on the device. */
  private forgotten = false;
  private releaseLock: (() => void) | null = null;
  private snapshotTimer: ReturnType<typeof setTimeout> | null = null;
  /** The board kept on the device has been read: until then it must not be saved over. */
  private hydrated = false;

  constructor(options: {
    onSessionEnded: () => void;
    userId?: string;
    device?: DeviceStore;
    locks?: LockManager | null;
  }) {
    this.onSessionEnded = options.onSessionEnded;
    this.userId = options.userId ?? null;
    this.device = options.device ?? deviceStore;
    this.outbox = new Outbox(
      this.device,
      this.userId,
      options.locks !== undefined ? options.locks : (globalThis.navigator?.locks ?? null),
    );
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getState = (): BoardState => this.state;

  private set(patch: Partial<BoardState>, save = true): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
    if (save) this.saveSnapshotSoon();
  }

  // Opening and closing

  /**
   * Starts keeping the board on the device: sends what boards closed earlier left unsent, shows
   * the board as last seen until the server answers, and saves it as it changes.
   */
  async start(): Promise<void> {
    if (this.running || this.forgotten) return;
    this.running = true;
    this.stopped = false;
    const generation = ++this.generation;
    const current = () => generation === this.generation;
    try {
      const lock = this.outbox.acquire();
      if (lock) {
        const release = await lock;
        if (!current()) return release();
        this.releaseLock = release;
      }
      await this.outbox.adopt(
        current,
        () => this.draining !== null,
        (hasEntries) => {
          if (hasEntries) this.refreshWanted = true;
          return this.outboxChanged();
        },
      );
    } catch {
      if (current()) this.set({ storageFailed: true });
    }
    try {
      if (current()) await this.hydrate(current);
    } catch {
      // The device's storage failed: the board works as it would without it.
    }
    if (!current()) return;
    this.hydrated = true;
    this.saveSnapshotSoon();
    // The first response can arrive while IndexedDB is still opening.
    if (this.freshDays.size) this.flush();
    // Leaving the page, or the app going to the background on a phone, may be the last chance.
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.flush);
      window.addEventListener('pagehide', this.flush);
    }
    void this.drain();
  }

  /** Saves the board now if a save is due. */
  private flush = (): void => {
    if (!this.snapshotTimer) return;
    clearTimeout(this.snapshotTimer);
    this.snapshotTimer = null;
    void this.saveSnapshot();
  };

  /** Stops keeping the board, as when it closes; what is unsent stays on the device. */
  stop(): void {
    if (!this.running) return;
    this.running = false;
    this.stopped = true;
    this.generation++;
    this.releaseLock?.();
    this.releaseLock = null;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.flush();
    this.hydrated = false;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.flush);
      window.removeEventListener('pagehide', this.flush);
    }
  }

  /** Include other tabs and closed boards before signing this browser out. */
  hasUnsent(): Promise<boolean> {
    return this.outbox.hasUnsent();
  }

  /** Signing out: keeps nothing more on the device, which is then cleared. */
  forget(): void {
    this.stop();
    this.forgotten = true;
  }

  /** Shows the board as last seen, where the server has not answered yet. */
  private async hydrate(current: () => boolean): Promise<void> {
    if (!this.userId) return;
    const snapshot = await this.device.get<Snapshot>(SNAPSHOT_KEY);
    if (!current() || !snapshot || snapshot.userId !== this.userId) return;
    this.set(
      restoreSnapshot(this.state, snapshot, this.freshDays, this.listsFresh, this.rulesFresh),
    );
  }

  private saveSnapshotSoon(): void {
    if (!this.running || !this.hydrated || this.snapshotTimer) return;
    this.snapshotTimer = setTimeout(() => {
      this.snapshotTimer = null;
      void this.saveSnapshot();
    }, SNAPSHOT_DELAY_MS);
  }

  /** Keeps the board on the device: the lists, and the days around today. */
  private async saveSnapshot(): Promise<void> {
    if (!this.userId || this.forgotten || !this.hydrated) return;
    const snapshot = makeSnapshot(this.state, this.userId);
    await this.device.set(SNAPSHOT_KEY, snapshot).catch(() => undefined);
  }

  // Loading

  async loadSettings(): Promise<void> {
    const request = ++this.settingsRequest;
    try {
      const settings = await api.settings();
      // A change to them on its way would be undone for a moment by this answer.
      if (request === this.settingsRequest && !this.outbox.isPending(SETTINGS))
        this.set({ settings });
      this.cameOnline();
    } catch (err) {
      this.syncFailures++;
      if (err instanceof ApiError && err.unreachable) this.wentOffline();
      else this.failed(err, msg('Your settings could not be loaded.'));
    }
  }

  /** Loads the days from `from` to `to` unless all are loaded already. */
  async ensureDays(from: CalendarDate, to: CalendarDate): Promise<void> {
    this.window = { from, to };
    for (let day = from; day <= to; day = addDays(day, 1))
      if (!this.freshDays.has(day)) return this.loadDays(from, to);
  }

  /** Loads the tabs and lists unless they are loaded already. */
  async ensureLists(): Promise<void> {
    this.listsWanted = true;
    if (!this.listsFresh) await this.loadLists();
  }

  /** Loads the repeating to-dos unless they are loaded already. */
  async ensureRules(): Promise<void> {
    this.rulesWanted = true;
    if (!this.rulesFresh) await this.loadRules();
  }

  private badgeDay: CalendarDate | null = null;
  watchBadge(day: CalendarDate | null) {
    this.badgeDay = day;
    if (day && !this.inWindow(day)) void this.loadForDetails(day);
  }
  private inWindow(day: CalendarDate) {
    return this.window && day >= this.window.from && day <= this.window.to;
  }

  async loadForDetails(day: CalendarDate): Promise<void> {
    if (!this.freshDays.has(day)) await this.loadDays(day, day);
  }

  private loadDays(from: CalendarDate, to: CalendarDate): Promise<void> {
    return this.load(`${from}|${to}`, () => api.days(from, to), this.merge);
  }

  private loadLists(): Promise<void> {
    return this.load('lists', api.lists, this.mergeLists);
  }

  private loadRules(): Promise<void> {
    return this.load('rules', api.rules, this.mergeRules);
  }

  /** One load at a time for each key; its answer is merged with what changed meanwhile. */
  private load<T>(
    key: string,
    request: () => Promise<T>,
    merge: (res: T, since: number) => void,
  ): Promise<void> {
    const inFlight = this.loading.get(key);
    if (inFlight) return inFlight;
    const since = this.changeSeq;
    const load = request()
      .then((res) => {
        if (this.loading.get(key) !== load) return;
        merge(res, since);
        this.cameOnline();
      })
      .catch((err: unknown) => {
        if (this.loading.get(key) !== load) return;
        this.syncFailures++;
        if (err instanceof ApiError && err.unreachable) this.wentOffline();
        else if (!this.endedSession(err)) this.set({ loadFailed: true });
      })
      .finally(() => {
        if (this.loading.get(key) === load) this.loading.delete(key);
      });
    this.loading.set(key, load);
    return load;
  }

  /** Loads again what is shown, after a failure or when the server's state may have moved on. */
  async reload(): Promise<void> {
    this.freshDays.clear();
    this.set({ loadedDays: new Set() });
    await Promise.all([this.loadSettings(), this.refresh()]);
  }

  /**
   * Loads again the days and lists shown, keeping them on screen meanwhile: for changes made
   * elsewhere, or when the tab comes back after a while.
   */
  async catchUp(): Promise<void> {
    this.set({ trashVersion: this.state.trashVersion + 1 });
    this.freshDays.clear();
    this.loading.clear();
    await Promise.all([this.loadSettings(), this.refresh()]);
  }

  async refresh(): Promise<void> {
    const tasks: Promise<void>[] = [];
    if (this.window) tasks.push(this.loadDays(this.window.from, this.window.to));
    if (this.badgeDay && !this.inWindow(this.badgeDay))
      tasks.push(this.loadForDetails(this.badgeDay));
    if (this.listsWanted) tasks.push(this.loadLists());
    if (this.rulesWanted) tasks.push(this.loadRules());
    await Promise.all(tasks);
  }

  /** Something changed on the server. Changes this tab made itself are already shown. */
  onChange(change: ChangeEvent): void {
    if (change.source === CLIENT_ID) return;
    if (change.settings) void this.loadSettings();
    if (change.days.length || change.lists) this.set({ trashVersion: this.state.trashVersion + 1 });
    for (const day of change.days) this.freshDays.delete(day);
    // An answer already in flight may predate the event. Do not let it mark the day fresh.
    for (const key of this.loading.keys()) {
      const [from, to] = key.split('|');
      if (
        (from && to && change.days.some((day) => day >= from && day <= to)) ||
        (key === 'lists' && change.lists) ||
        (key === 'rules' && change.rules)
      )
        this.loading.delete(key);
    }
    const shown =
      change.days.some((day) => this.inWindow(day) || day === this.badgeDay) ||
      (change.lists && this.listsWanted) ||
      (change.rules && this.rulesWanted);
    if (!shown || this.refreshTimer) return;
    this.refreshTimer = setTimeout(() => {
      this.refreshTimer = null;
      void this.refresh();
    }, REFRESH_DELAY_MS);
  }

  /**
   * Loads again if the date has changed since the server last said what today is. Offline, the
   * board moves on to the new day by itself; to-dos roll over once the server is back.
   */
  checkToday(): void {
    const { settings, today } = this.state;
    if (!settings || !today) return;
    const now = todayIn(settings.timezone, new Date());
    if (now === today) return;
    if (this.state.offline) this.set({ today: now });
    void this.refresh();
  }

  /** Rows with changes still on their way, or changed here since a load set out, stay as shown. */
  private keeper(since: number): (id: string) => boolean {
    return (id) => this.outbox.isPending(id) || (this.touched.get(id) ?? 0) > since;
  }

  /** Takes the server's to-dos for a range of days. */
  private merge = (res: DaysResponse, since: number): void => {
    const keep = this.keeper(since);
    const inRange = (t: Todo) => t.day !== null && t.day >= res.from && t.day <= res.to;
    const todos = mergeTodos(this.state.todos, res.todos, inRange, keep);
    const firstWindow = this.freshDays.size === 0;
    const loadedDays = new Set(this.state.loadedDays);
    for (let day = res.from; day <= res.to; day = addDays(day, 1)) {
      loadedDays.add(day);
      this.freshDays.add(day);
    }
    this.set({ today: res.today, todos, loadedDays, loadFailed: false });
    // Persist the initial board before an immediate offline reload. Later updates are batched.
    if (firstWindow) this.flush();
  };

  /** Takes the server's tabs, lists, and the to-dos in them. */
  private mergeLists = (res: ListsResponse, since: number): void => {
    const keep = this.keeper(since);
    const tabs = sorted(mergeRows(res.tabs, this.state.tabs ?? [], keep));
    const lists = sortLists(mergeRows(res.lists, this.state.lists, keep), tabs);
    const todos = mergeTodos(this.state.todos, res.todos, (t) => t.listId !== null, keep);
    this.listsFresh = true;
    this.set({ tabs, lists, todos, loadFailed: false });
  };

  /** Takes the server's repeating to-dos. */
  private mergeRules = (res: Rule[], since: number): void => {
    const rules = mergeRows(res, this.state.rules ?? [], this.keeper(since)).sort(byAge);
    this.rulesFresh = true;
    this.set({ rules, loadFailed: false });
  };

  // To-dos

  /** Copies an independent open task, without its schedule or completion history. */
  duplicate(todo: Todo, place: Place = placeOf(todo)) {
    this.create(place, todo.text, { source: todo });
  }
  moveEdge(todo: Todo, last: boolean) {
    const place = placeOf(todo);
    this.move(
      todo.id,
      place,
      last
        ? (todosIn(this.state.todos, place)
            .filter((t) => t.id !== todo.id)
            .at(-1)?.id ?? null)
        : null,
    );
  }
  /** Bulk paste and duplicates keep literal titles, even those ending in a schedule. */
  create(
    place: Place,
    rawText: string,
    literal?: { source?: Todo; notes?: string },
    atTop = false,
  ): void {
    const source = literal?.source;
    let text = normalizeText(rawText);
    if (!text) return;
    if (!literal && place.day) {
      const parsed = parseRepeatText(text);
      if (parsed) {
        const rule = { ...parsed, startDate: place.day, endDate: null };
        this.addRule(rule);
        const first = nextOccurrences(rule, this.state.today ?? place.day, 1)[0];
        this.toast({
          kind: 'info',
          message:
            pack().describeRule(rule) +
            (first ? ' · ' + first : '') +
            (this.state.offline ? msg(' · Queued offline') : ''),
        });
        return;
      }
      if (text.startsWith('\\') && parseRepeatText(text.slice(1))) text = text.slice(1);
    }
    const id = newId();
    const at = new Date().toISOString();
    const siblings = todosIn(this.state.todos, place);
    this.putTodo({
      id,
      text,
      notes: source?.notes ?? literal?.notes ?? '',
      ...(source ? { highlight: source.highlight ?? null } : {}),
      done: false,
      doneAt: null,
      day: place.day ?? null,
      listId: place.listId ?? null,
      position: atTop
        ? positionBetween(null, siblings[0]?.position ?? null)
        : positionAfter(siblings.at(-1)?.position ?? null),
      ruleId: null,
      occurrence: null,
      createdAt: at,
      updatedAt: at,
    });

    this.send(
      id,
      changes.createTodo({
        ...place,
        ...(atTop ? { atTop } : {}),
        id,
        text,
        ...(literal?.notes ? { notes: literal.notes } : {}),
        ...(source ? { notes: source.notes, highlight: source.highlight ?? null } : {}),
        ...(source?.imageIds?.length ? { copyImagesFrom: source.id } : {}),
      }),
    );
  }

  update(id: string, patch: UpdateTodoRequest, record = true): void {
    const current = this.state.todos.get(id);
    if (!current) return;
    const text = patch.text === undefined ? undefined : normalizeText(patch.text);
    if (text === '') return this.remove(id);
    const next: Todo = { ...current, updatedAt: new Date().toISOString() };
    if (text !== undefined) next.text = text;
    if (patch.highlight !== undefined) next.highlight = patch.highlight;
    if (patch.notes !== undefined) next.notes = patch.notes;
    if (patch.done !== undefined) {
      next.done = patch.done;
      next.doneAt = patch.done ? (current.doneAt ?? next.updatedAt) : null;
    }
    const body: UpdateTodoRequest = {};
    const prior: UpdateTodoRequest = {};
    if (next.text !== current.text) {
      body.text = next.text;
      prior.text = current.text;
    }
    if (next.highlight !== current.highlight) {
      body.highlight = next.highlight ?? null;
      prior.highlight = current.highlight ?? null;
    }
    if (next.notes !== current.notes) {
      body.notes = next.notes;
      prior.notes = current.notes;
    }
    if (next.done !== current.done) {
      body.done = next.done;
      prior.done = current.done;
    }
    if (!Object.keys(body).length) return;
    if (record) this.remember({ kind: 'update', todo: current, patch: prior, expected: body });
    this.putTodo(next);
    this.send(
      id,
      changes.updateTodo(
        id,
        body.notes === undefined ? body : { ...body, expectedNotes: current.notes },
      ),
    );
  }

  /** Deletes a to-do, offering to undo it for a few seconds, and with `undoDelete` later. */
  remove(id: string): void {
    const todo = this.state.todos.get(id);
    if (!todo) return;
    const todos = new Map(this.state.todos);
    todos.delete(id);
    this.touch(id);
    this.set({ todos });
    this.send(id, changes.deleteTodo(id));
    const toastId = this.toast({
      kind: 'info',
      message: msg('Deleted “{0}”', truncate(todo.text)),
      action: { label: msg('Undo'), run: () => this.restore(todo) },
    });
    this.remember({
      kind: 'delete',
      todo: { ...todo, deletedAt: new Date().toISOString() },
      toastId,
    });
  }

  restore(todo: Todo, fromTrash = false): void {
    this.history = this.history.filter((entry) => {
      if (entry.kind !== 'delete' || entry.todo.id !== todo.id) return true;
      this.dismissToast(entry.toastId);
      return false;
    });
    if (this.state.todos.has(todo.id) && !fromTrash) return;
    this.putTodo(todo);
    this.send(todo.id, changes.restoreTodo(todo.id));
  }

  /** Brings back the latest deleted to-do; false when there is none. */
  undoDelete(): boolean {
    const last = [...this.history].reverse().find((entry) => entry.kind === 'delete');
    if (!last) return false;
    this.restore(last.todo);
    this.toast({ kind: 'info', message: msg('Restored “{0}”', truncate(last.todo.text)) });
    return true;
  }

  /** Undo just the fields changed here, leaving other-device edits to unrelated fields intact. */
  undo(onMoved?: (todo: Todo) => void): boolean {
    const entry = this.history.at(-1);
    if (!entry) return false;
    if (entry.kind === 'delete') return this.undoDelete();
    this.history.pop();
    const id = entry.todo.id;
    const current = this.state.todos.get(id);
    if (
      current &&
      entry.kind === 'update' &&
      Object.entries(entry.expected).every(
        ([key, value]) => current[key as keyof UpdateTodoRequest] === value,
      )
    ) {
      this.update(id, entry.patch, false);
    } else if (
      current &&
      entry.kind === 'move' &&
      current.day === (entry.destination.day ?? null) &&
      current.listId === (entry.destination.listId ?? null) &&
      (!entry.todo.listId || this.state.lists.some((list) => list.id === entry.todo.listId))
    ) {
      this.move(id, placeOf(entry.todo), entry.after, false);
      onMoved?.(entry.todo);
    } else {
      this.toast({
        kind: 'error',
        message: msg('This to-do changed since then. Nothing was undone.'),
      });
      return true;
    }
    this.toast({ kind: 'info', message: msg('Undid the last change.') });
    return true;
  }

  /** Whether a change to this row is still on its way to the server. */
  isSaving(id: string): boolean {
    return this.outbox.isPending(id);
  }

  /**
   * Moves a to-do to a day or a list, just after another to-do there, or to the top for null.
   * Dropping a to-do where it already is changes nothing.
   */
  move(id: string, place: Place, afterId: string | null, record = true): void {
    const todo = this.state.todos.get(id);
    if (!todo || afterId === id) return;
    const there = todosIn(this.state.todos, place);
    const index = there.findIndex((t) => t.id === id);
    if (index >= 0 && (there[index - 1]?.id ?? null) === afterId) return;
    if (record) {
      const origin = todosIn(this.state.todos, placeOf(todo));
      const prev = origin[origin.findIndex((t) => t.id === id) - 1];
      this.remember({ kind: 'move', todo, after: prev?.id ?? null, destination: place });
    }
    const { position, others } = placeAfter(
      there.filter((t) => t.id !== id),
      afterId,
    );
    const todos = new Map(this.state.todos);
    const at = new Date().toISOString();
    todos.set(id, {
      ...todo,
      day: place.day ?? null,
      listId: place.listId ?? null,
      position,
      updatedAt: at,
    });
    this.touch(id);
    for (const other of others) {
      const current = todos.get(other.id);
      if (current) todos.set(other.id, { ...current, position: other.position });
      this.touch(other.id);
    }
    this.set({ todos });
    this.send(id, changes.moveTodo(id, { ...place, after: afterId }));
  }

  moveToTomorrow(id: string): void {
    const todo = this.state.todos.get(id);
    if (!todo || !this.state.today) return;
    const day = addDays(this.state.today, 1);
    if (todo.day === day) {
      this.toast({ kind: 'info', message: msg('Already on tomorrow’s list.') });
      return;
    }
    this.moveToDate(id, day, msg('Moved to tomorrow'));
  }

  moveToDate(id: string, day: CalendarDate, message = msg('Moved to {0}', day)): void {
    const current = this.state.todos.get(id);
    if (!current || current.day === day) return;
    this.move(id, { day }, null);
    const entry = this.history.at(-1);
    this.toast({
      kind: 'info',
      message,
      action: {
        label: msg('Undo'),
        run: () => {
          if (entry && this.history.at(-1) === entry) this.undo();
          else this.toast({ kind: 'info', message: msg('Undo newer changes first.') });
        },
      },
    });
  }

  /** Moves a to-do one place up or down its day or list. */
  moveBy(id: string, step: -1 | 1): void {
    const todo = this.state.todos.get(id);
    if (!todo) return;
    const place = placeOf(todo);
    // Done to-dos that are hidden are not stepped over one at a time.
    const hideDone = this.state.settings?.showCompleted === false;
    const there = todosIn(this.state.todos, place).filter(
      (t) => !hideDone || !t.done || t.id === id,
    );
    const index = there.findIndex((t) => t.id === id);
    if (step < 0 && index > 0) this.move(id, place, there[index - 2]?.id ?? null);
    if (step > 0 && index < there.length - 1) this.move(id, place, there[index + 1]!.id);
  }

  /**
   * Moves a to-do to the end of the next day or list over: the day before or after its own,
   * or the list before or after its own in the same tab.
   */
  moveAcross(id: string, step: -1 | 1): void {
    const todo = this.state.todos.get(id);
    if (!todo) return;
    let place: Place;
    if (todo.listId === null) {
      place = { day: addDays(todo.day!, step) };
    } else {
      const own = this.state.lists.find((l) => l.id === todo.listId);
      const siblings = own ? listsOf(this.state.lists, own.tabId) : [];
      const next = siblings[siblings.findIndex((l) => l.id === todo.listId) + step];
      if (!next) return;
      place = { listId: next.id };
    }
    this.move(id, place, todosIn(this.state.todos, place).at(-1)?.id ?? null);
  }

  // Tabs and lists

  /** Adds a tab after the others and returns its id, or null for an empty name. */
  addTab(rawName: string): string | null {
    const name = normalizeName(rawName);
    if (!name) return null;
    const id = newId();
    const at = new Date().toISOString();
    const last = this.state.tabs?.at(-1)?.position ?? null;
    this.putRows([{ id, name, position: positionAfter(last), createdAt: at, updatedAt: at }]);
    this.send(id, changes.createTab({ id, name }));
    return id;
  }

  renameTab(id: string, rawName: string): void {
    const tab = this.state.tabs?.find((t) => t.id === id);
    const name = normalizeName(rawName);
    if (!tab || !name || name === tab.name) return;
    this.putRows([{ ...tab, name }]);
    this.send(id, changes.renameTab(id, { name }));
  }

  /** Moves a tab one place to the left or the right. */
  moveTab(id: string, step: -1 | 1): void {
    const tabs = this.state.tabs ?? [];
    const index = tabs.findIndex((t) => t.id === id);
    const target = index + step;
    if (index < 0 || target < 0 || target >= tabs.length) return;
    const without = tabs.filter((t) => t.id !== id);
    const afterId = target === 0 ? null : without[target - 1]!.id;
    const { position, others } = placeAfter(without, afterId);
    this.putRows([
      { ...tabs[index]!, position },
      ...others.map((o) => ({ ...tabs.find((t) => t.id === o.id)!, position: o.position })),
    ]);
    this.send(id, changes.moveTab(id, { after: afterId }));
  }

  /** Deletes a tab, its lists, and the to-dos in them. */
  deleteTab(id: string): void {
    const lists = new Set(listsOf(this.state.lists, id).map((l) => l.id));
    this.dropRows(
      (row) => row.id === id || lists.has(row.id),
      (todo) => todo.listId !== null && lists.has(todo.listId),
    );
    this.send(id, changes.deleteTab(id));
  }

  /** Adds a list at the end of a tab and returns its id, or null for an empty name. */
  addList(tabId: string, rawName: string): string | null {
    const name = normalizeName(rawName);
    if (!name) return null;
    const id = newId();
    const at = new Date().toISOString();
    const last = listsOf(this.state.lists, tabId).at(-1)?.position ?? null;
    this.putRows([
      { id, tabId, name, position: positionAfter(last), createdAt: at, updatedAt: at },
    ]);
    this.send(id, changes.createList({ id, tabId, name }));
    return id;
  }

  renameList(id: string, rawName: string): void {
    const list = this.state.lists.find((l) => l.id === id);
    const name = normalizeName(rawName);
    if (!list || !name || name === list.name) return;
    this.putRows([{ ...list, name }]);
    this.send(id, changes.renameList(id, { name }));
  }

  /** Moves a list one place to the left or the right within its tab. */
  moveList(id: string, step: -1 | 1): void {
    const list = this.state.lists.find((l) => l.id === id);
    if (!list) return;
    const lists = listsOf(this.state.lists, list.tabId);
    const index = lists.findIndex((l) => l.id === id);
    const target = index + step;
    if (target < 0 || target >= lists.length) return;
    const without = lists.filter((l) => l.id !== id);
    const afterId = target === 0 ? null : without[target - 1]!.id;
    const { position, others } = placeAfter(without, afterId);
    this.putRows([
      { ...list, position },
      ...others.map((o) => ({ ...lists.find((l) => l.id === o.id)!, position: o.position })),
    ]);
    this.send(id, changes.moveList(id, { tabId: list.tabId, after: afterId }));
  }

  moveListToTab(id: string, tabId: string): void {
    const list = this.state.lists.find((l) => l.id === id);
    if (!list || list.tabId === tabId || !this.state.tabs?.some((t) => t.id === tabId)) return;
    const last = listsOf(this.state.lists, tabId).at(-1);
    this.putRows([{ ...list, tabId, position: positionAfter(last?.position ?? null) }]);
    this.send(id, changes.moveList(id, { tabId, after: last?.id ?? null }));
  }

  /** Deletes a list and the to-dos in it. */
  deleteList(id: string): void {
    this.dropRows(
      (row) => row.id === id,
      (todo) => todo.listId === id,
    );
    this.send(id, changes.deleteList(id));
  }

  // Repeating to-dos. The server makes their to-dos, so the days are loaded again once it has
  // the change.

  /** Adds a repeating to-do and returns its id, or null when it has no text. */
  addRule(input: RuleInput, sourceTodoId?: string): string | null {
    const text = normalizeText(input.text);
    if (!text) return null;
    const id = newId();
    const at = new Date().toISOString();
    this.putRule({ ...input, id, text, createdAt: at, updatedAt: at });
    const fields = { ...input };
    delete fields.anchorDay;
    this.send(
      id,
      changes.createRule({ ...fields, id, text, ...(sourceTodoId ? { sourceTodoId } : {}) }),
      this.afterRuleChange,
    );
    return id;
  }

  /** Changes a repeating to-do; only the fields that differ are sent. */
  updateRule(id: string, input: Partial<RuleInput>, scope?: 'all' | { from: string }): void {
    const rule = this.state.rules?.find((r) => r.id === id);
    if (!rule) return;
    const body: UpdateRuleRequest = {};
    if (input.resetChecks !== undefined && input.resetChecks !== !!rule.resetChecks)
      body.resetChecks = input.resetChecks;
    if (input.text !== undefined) {
      const text = normalizeText(input.text);
      if (!text) return;
      if (text !== rule.text) body.text = text;
    }
    if (input.highlight !== undefined && input.highlight !== (rule.highlight ?? null))
      body.highlight = input.highlight;
    if (input.notes !== undefined && input.notes !== (rule.notes ?? '')) body.notes = input.notes;
    if (input.weekdays !== undefined && input.weekdays.join() !== (rule.weekdays ?? []).join())
      body.weekdays = input.weekdays;
    if (input.unit !== undefined && input.unit !== rule.unit) body.unit = input.unit;
    if (input.every !== undefined && input.every !== rule.every) body.every = input.every;
    if (
      input.startDate !== undefined &&
      input.startDate !== (scope && scope !== 'all' ? scope.from : rule.startDate)
    )
      body.startDate = input.startDate;
    if (input.endDate !== undefined && input.endDate !== rule.endDate) body.endDate = input.endDate;
    if (Object.keys(body).length === 0) return;
    if (scope && scope !== 'all' && scope.from === rule.startDate) scope = 'all';
    if (scope && scope !== 'all') {
      this.send(
        id,
        changes.updateRule(id, {
          ...body,
          scope: 'future',
          fromOccurrence: scope.from,
          splitId: newId(),
        }),
        this.afterRuleChange,
      );
      return;
    }
    this.putRule({ ...rule, ...body, updatedAt: new Date().toISOString() });
    this.send(
      id,
      changes.updateRule(id, scope === 'all' ? { ...body, scope } : body),
      this.afterRuleChange,
    );
  }

  /** Deletes a repeating to-do; its to-dos from today on that are as it made them go too. */
  deleteRule(id: string): void {
    this.touch(id);
    this.set({ rules: (this.state.rules ?? []).filter((r) => r.id !== id) });
    this.send(id, changes.deleteRule(id), this.afterRuleChange);
  }

  private afterRuleChange = (): void => {
    this.freshDays.clear();
    this.loading.clear();
    void this.refresh();
  };

  // Settings

  changeLabel(id: string, value: DayLabel | null): void {
    const settings = this.state.settings;
    if (!settings) return;
    const dayLabels = { ...settings.dayLabels };
    if (value) dayLabels[id] = value;
    else delete dayLabels[id];
    this.set({ settings: { ...settings, dayLabels } });
    this.settingsRequest++;
    this.send(SETTINGS, changes.changeLabel(id, value));
  }

  updateSettings(patch: SettingsPatch): void {
    if (!this.state.settings) return;
    this.set({ settings: { ...this.state.settings, ...patch } });
    this.settingsRequest++;
    this.send(SETTINGS, changes.updateSettings(patch));
  }

  // Keeping state

  private putTodo(todo: Todo): void {
    const todos = new Map(this.state.todos);
    todos.set(todo.id, todo);
    this.touch(todo.id);
    this.set({ todos });
  }

  private putRule(rule: Rule): void {
    this.touch(rule.id);
    const rules = (this.state.rules ?? []).filter((r) => r.id !== rule.id);
    this.set({ rules: [...rules, rule].sort(byAge) });
  }

  /** Puts tabs and lists in, new or changed. A list is told from a tab by its `tabId`. */
  private putRows(rows: (Tab | List)[]): void {
    const tabs = new Map((this.state.tabs ?? []).map((t) => [t.id, t]));
    const lists = new Map(this.state.lists.map((l) => [l.id, l]));
    for (const row of rows) {
      this.touch(row.id);
      if ('tabId' in row) lists.set(row.id, row);
      else tabs.set(row.id, row);
    }
    const sortedTabs = sorted([...tabs.values()]);
    this.set({ tabs: sortedTabs, lists: sortLists([...lists.values()], sortedTabs) });
  }

  /** Takes out the tabs and lists, and the to-dos, that match. */
  private dropRows(row: (r: Tab | List) => boolean, todo: (t: Todo) => boolean): void {
    const tabs = (this.state.tabs ?? []).filter((t) => !row(t));
    const lists = this.state.lists.filter((l) => !row(l));
    const todos = new Map(this.state.todos);
    for (const t of [...(this.state.tabs ?? []), ...this.state.lists]) if (row(t)) this.touch(t.id);
    for (const [id, t] of todos)
      if (todo(t)) {
        todos.delete(id);
        this.touch(id);
      }
    this.set({ tabs, lists, todos });
  }

  private touch(id: string): void {
    this.touched.set(id, ++this.changeSeq);
  }

  /**
   * Sends a change to one row in its turn, once those made before it are through. `then` runs
   * once the server has it.
   */
  private send(rowId: string, change: Change, then?: () => void): void {
    this.outbox.enqueue(rowId, change, then);
    void this.outboxChanged();
    void this.drain();
  }

  /**
   * Sends the outbox, oldest change first, until it is empty or the server is out of reach; then
   * it is tried again later. A change the server refuses is dropped, and the board loaded again.
   */
  private drain(): Promise<void> {
    if (this.stopped) return Promise.resolve();
    if (!this.outbox.size) {
      this.refreshAfterDrain();
      return Promise.resolve();
    }
    return (this.draining ??= this.sendPending());
  }

  private refreshAfterDrain() {
    if (!this.refreshWanted) return;
    this.refreshWanted = false;
    this.freshDays.clear();
    if (!this.state.syncing) void this.refresh();
  }

  private async sendPending(): Promise<void> {
    try {
      while (this.outbox.size > 0 && !this.stopped) {
        const next = this.outbox.first!;
        let answer: ChangeAnswer;
        try {
          answer = await sendChange(next.change, next.at);
        } catch (err) {
          this.syncFailures++;
          if (err instanceof ApiError && err.unreachable) return this.wentOffline();
          // Signed out elsewhere, or the session ran out: kept for after signing in again.
          if (this.endedSession(err)) return;
          if (
            err instanceof ApiError &&
            err.status === 409 &&
            next.change.url.endsWith('/restore')
          ) {
            const todos = new Map(this.state.todos);
            todos.delete(next.rowId);
            this.touch(next.rowId);
            this.set({ todos });
            this.failed(err, msg('Another device deleted this to-do later. It stays deleted.'));
          } else this.failed(err, msg('A change could not be saved, so the board was reloaded.'));
          this.resyncWanted = true;
          this.take(next, 'refused');
          continue;
        }
        this.cameOnline();
        this.set({ lastSavedAt: new Date().toISOString() });
        this.take(next, answer);
      }
      this.refreshAfterDrain();
    } finally {
      this.draining = null;
      this.resyncIfIdle();
    }
  }

  /**
   * Takes a change out of the outbox once the server has dealt with it. Its answer, the rows as
   * stored, replaces what is shown for each row with no later change still waiting; a move
   * answers with the rows it renumbered too. `then` runs unless the server refused it.
   */
  private take(sent: Outgoing, answer: ChangeAnswer | 'refused'): void {
    this.outbox.remove(sent);
    void this.outboxChanged();
    if (answer === 'refused') {
      this.history = this.history.filter((e) => e.todo.id !== sent.rowId);
      return;
    }
    if (answer !== undefined) this.putAnswer(answer);
    sent.then?.();
  }

  /** Shows the rows as stored that a change answered with. */
  private putAnswer(answer: NonNullable<ChangeAnswer>): void {
    if (!Array.isArray(answer) && 'timezone' in answer) {
      if (!this.outbox.isPending(SETTINGS)) this.set({ settings: answer });
      return;
    }
    const stored: Row[] = Array.isArray(answer)
      ? answer
      : 'todo' in answer
        ? [answer.todo, ...answer.others]
        : [answer];
    const fresh = stored.filter((row) => !this.outbox.isPending(row.id));
    for (const row of fresh)
      if (isTodo(row)) this.putTodo(row);
      else if (isRule(row)) this.putRule(row);
    const rows = fresh.filter((row): row is Tab | List => !isTodo(row) && !isRule(row));
    if (rows.length > 0) this.putRows(rows);
  }

  /**
   * The outbox changed: says how many changes wait, and keeps them on the device, with the board
   * as it now shows them, so that one closed straight after a change opens with it.
   */
  private async outboxChanged(): Promise<void> {
    if (this.forgotten) return;
    const revision = ++this.saveRevision;
    this.set({ unsent: this.outbox.size, savingLocal: true }, false);
    if (this.snapshotTimer) clearTimeout(this.snapshotTimer);
    this.snapshotTimer = null;
    const snapshot =
      this.hydrated && this.userId
        ? { key: SNAPSHOT_KEY, value: makeSnapshot(this.state, this.userId) }
        : undefined;
    try {
      await this.outbox.persist(snapshot);
      // An earlier commit cannot confirm the changes still being written.
      if (revision === this.saveRevision)
        this.set({ savingLocal: false, storageFailed: false }, false);
    } catch {
      if (revision !== this.saveRevision || this.forgotten) return;
      // If the snapshot exceeds quota, still try to keep the smaller queue.
      if (snapshot && !this.stopped) await this.outbox.persist().catch(() => undefined);
      if (revision === this.saveRevision)
        this.set({ savingLocal: false, storageFailed: true }, false);
    }
  }

  /** The server was out of reach: shows so, and tries again later, waiting longer each time. */
  private wentOffline(): void {
    if (!this.state.offline) this.set({ offline: true });
    this.refreshWanted = true;
    if (this.retryTimer || !this.running) return;
    const delay = RETRY_DELAYS_MS[Math.min(this.retryStep++, RETRY_DELAYS_MS.length - 1)]!;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.retry();
    }, delay);
  }

  /** The server answered: sends what waits, if anything does. */
  private cameOnline(): void {
    this.retryStep = 0;
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (!this.state.offline) return;
    this.set({ offline: false });
    void this.drain();
  }

  /** Tries the server again: with the changes that wait, or by loading the board. */
  retry(): void {
    if (this.outbox.size > 0) void this.drain();
    else void this.refresh();
  }

  async syncNow(): Promise<boolean> {
    if (this.state.syncing || this.stopped) return false;
    const before = this.syncFailures;
    this.set({ syncing: true });
    try {
      await this.drain();
      if (this.outbox.size || this.stopped) return false;
      await this.catchUp();
      return before === this.syncFailures && !this.state.offline && !this.outbox.size;
    } finally {
      this.set({ syncing: false });
    }
  }

  async importFile(file: unknown, preferences: boolean, confirmation: string): Promise<void> {
    if ((await this.hasUnsent()) || this.outbox.size || this.stopped)
      throw new Error(msg('Sync pending changes before importing.'));
    await api.applyImport(file, preferences, confirmation);
    this.set({ lastSavedAt: new Date().toISOString() });
    await this.catchUp();
  }

  private resyncIfIdle(): void {
    if (!this.resyncWanted || this.outbox.size > 0) return;
    this.resyncWanted = false;
    void this.reload();
  }

  // Messages

  /** Shows a message; returns its id. */
  toast(toast: Omit<Toast, 'id'>): number {
    // The same error from several failed changes is shown once.
    const same = this.state.toasts.find((t) => t.kind === 'error' && t.message === toast.message);
    if (toast.kind === 'error' && same) return same.id;
    const id = ++this.toastSeq;
    this.set({ toasts: [...this.state.toasts, { ...toast, id }].slice(-MAX_TOASTS) });
    return id;
  }

  dismissToast = (id: number): void => {
    this.set({ toasts: this.state.toasts.filter((t) => t.id !== id) });
  };

  private failed(err: unknown, message: string): void {
    if (this.endedSession(err)) return;
    this.toast({ kind: 'error', message });
  }

  /** A 401 means the session is over, whatever this tab still shows. */
  private endedSession(err: unknown): boolean {
    if (err instanceof ApiError && err.status === 401) {
      this.onSessionEnded();
      return true;
    }
    return false;
  }
}
