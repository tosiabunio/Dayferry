import type { DaysResponse, List, ListsResponse, Rule, Tab, Todo } from '@dayferry/domain';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLIENT_ID } from '../src/api.ts';
import { BoardStore, todosIn, todosOnDay } from '../src/store.ts';

const DAY = '2026-12-08';

const AT = '2026-12-01T00:00:00.000Z';

function todo(id: string, position: string, place: { day?: string; listId?: string } = {}): Todo {
  return {
    id,
    text: id,
    notes: '',
    done: false,
    doneAt: null,
    day: place.listId ? null : (place.day ?? DAY),
    listId: place.listId ?? null,
    position,
    ruleId: null,
    occurrence: null,
    createdAt: AT,
    updatedAt: AT,
  };
}

const tab = (id: string, position: string): Tab => ({
  id,
  name: id,
  position,
  createdAt: AT,
  updatedAt: AT,
});

const list = (id: string, tabId: string, position: string): List => ({
  id,
  tabId,
  name: id,
  position,
  createdAt: AT,
  updatedAt: AT,
});

/** A stand-in for the server: records requests and answers them when told to. */
function fakeServer() {
  const requests: { method: string; url: string; body: unknown; answer: (b: unknown) => void }[] =
    [];
  vi.stubGlobal(
    'fetch',
    (url: string, init: RequestInit) =>
      new Promise<Response>((resolve) => {
        requests.push({
          method: init.method ?? 'GET',
          url,
          body: init.body ? JSON.parse(init.body as string) : undefined,
          answer: (b) =>
            resolve(
              b === undefined
                ? new Response(null, { status: 204 })
                : new Response(JSON.stringify(b), { status: 200 }),
            ),
        });
      }),
  );
  return requests;
}

const days = (todos: Todo[]): DaysResponse => ({ today: DAY, from: DAY, to: DAY, todos });
const order = (store: BoardStore) => todosOnDay(store.getState().todos, DAY).map((t) => t.id);
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

let requests: ReturnType<typeof fakeServer>;
let store: BoardStore;

beforeEach(async () => {
  requests = fakeServer();
  store = new BoardStore({ onSessionEnded: () => {} });
  const loaded = store.ensureDays(DAY, DAY);
  requests.shift()!.answer(days([todo('a', 'a0'), todo('b', 'a1'), todo('c', 'a2')]));
  await loaded;
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('moving a to-do', () => {
  it('shows the new order at once and tells the server where it went', async () => {
    store.move('c', { day: DAY }, null);
    expect(order(store)).toEqual(['c', 'a', 'b']);
    await settle();
    expect(requests[0]).toMatchObject({
      method: 'POST',
      url: '/api/todos/c/move',
      body: { day: DAY, after: null },
    });
  });

  it('sends nothing when dropped where it already was', async () => {
    store.move('b', { day: DAY }, 'a');
    await settle();
    expect(requests).toEqual([]);
    expect(order(store)).toEqual(['a', 'b', 'c']);
  });

  it('moves up and down one place at a time, not past either end', async () => {
    store.moveBy('a', -1);
    store.moveBy('c', 1);
    await settle();
    expect(requests).toEqual([]);
    store.moveBy('b', -1);
    expect(order(store)).toEqual(['b', 'a', 'c']);
  });
});

describe('deleting a to-do', () => {
  const messages = () => store.getState().toasts.map((t) => t.message);

  it('can be undone, the latest delete first, and tells the server', async () => {
    store.remove('a');
    store.remove('b');
    expect(order(store)).toEqual(['c']);
    expect(messages()).toEqual(['Deleted “a”', 'Deleted “b”']);

    expect(store.undoDelete()).toBe(true);
    expect(order(store)).toEqual(['b', 'c']);
    // The toast offering to undo it goes, and another says it came back.
    expect(messages()).toEqual(['Deleted “a”', 'Restored “b”']);
    expect(store.undoDelete()).toBe(true);
    expect(order(store)).toEqual(['a', 'b', 'c']);
    expect(store.undoDelete()).toBe(false);

    // Requests go one at a time, in the order the changes were made.
    const sent: string[] = [];
    for (let i = 0; i < 4; i++) {
      await settle();
      const next = requests.shift()!;
      sent.push(`${next.method} ${next.url}`);
      next.answer(next.method === 'DELETE' ? undefined : todo(next.url.split('/')[3]!, 'a0'));
    }
    expect(sent).toEqual([
      'DELETE /api/todos/a',
      'DELETE /api/todos/b',
      'POST /api/todos/b/restore',
      'POST /api/todos/a/restore',
    ]);
  });

  it('is not undone twice once its toast brought it back', () => {
    store.remove('a');
    store.getState().toasts[0]!.action!.run();
    expect(order(store)).toEqual(['a', 'b', 'c']);
    expect(messages()).toEqual([]);
    expect(store.undoDelete()).toBe(false);
  });
});

describe('loading while changing', () => {
  it('keeps a change made after a load set out, even if the load answers later', async () => {
    void store.refresh();
    const load = requests.shift()!;
    store.update('a', { done: true });
    await settle();
    // The change is answered first; then the load, which the server put together before it.
    requests.shift()!.answer({ ...todo('a', 'a0'), done: true });
    await settle();
    load.answer(days([todo('a', 'a0'), todo('b', 'a1'), todo('c', 'a2')]));
    await settle();
    expect(store.getState().todos.get('a')?.done).toBe(true);
  });

  it('takes changes from another device on the next load', async () => {
    void store.refresh();
    requests.shift()!.answer(days([todo('a', 'a0'), todo('b', 'a1'), todo('new', 'a3')]));
    await settle();
    expect(order(store)).toEqual(['a', 'b', 'new']);
  });
});

describe('events', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('load the days again when another device changed one that is shown', () => {
    store.onChange({ days: [DAY], lists: false, rules: false, settings: false, source: 'phone' });
    store.onChange({ days: [DAY], lists: false, rules: false, settings: false, source: 'phone' });
    vi.advanceTimersByTime(200);
    expect(requests.map((r) => r.url)).toEqual([`/api/days?from=${DAY}&to=${DAY}`]);
  });

  it('are ignored for this tab’s own changes and for what is not shown', () => {
    store.onChange({ days: [DAY], lists: false, rules: false, settings: false, source: CLIENT_ID });
    store.onChange({
      days: ['2027-01-01'],
      lists: false,
      rules: false,
      settings: false,
      source: 'phone',
    });
    // The lists are not shown, so not loaded.
    store.onChange({ days: [], lists: true, rules: false, settings: false, source: 'phone' });
    vi.advanceTimersByTime(200);
    expect(requests).toEqual([]);
  });

  it('invalidates a cached day even when a stale request for it finishes later', async () => {
    const stale = store.refresh();
    const previous = requests.shift()!;
    const future = '2027-01-15';
    const load = store.ensureDays(future, future);
    requests.shift()!.answer({ ...days([]), from: future, to: future });
    await load;
    store.onChange({ days: [DAY], lists: false, rules: false, settings: false, source: 'phone' });
    previous.answer(days([]));
    await stale;
    vi.advanceTimersByTime(200);
    expect(requests).toHaveLength(0);
    const back = store.ensureDays(DAY, DAY);
    expect(requests).toHaveLength(1);
    requests.shift()!.answer(days([todo('remote', 'a0')]));
    await back;
    expect(order(store)).toEqual(['remote']);
  });

  it('load the settings again when they changed', () => {
    store.onChange({ days: [], lists: false, rules: false, settings: true, source: 'phone' });
    expect(requests.map((r) => r.url)).toEqual(['/api/settings']);
  });
});

describe('lists', () => {
  const inList = (id: string) => todosIn(store.getState().todos, { listId: id }).map((t) => t.id);

  beforeEach(async () => {
    const loaded = store.ensureLists();
    const answer: ListsResponse = {
      tabs: [tab('home', 'a0')],
      lists: [list('someday', 'home', 'a0'), list('shopping', 'home', 'a1')],
      todos: [todo('x', 'a0', { listId: 'someday' })],
    };
    requests.shift()!.answer(answer);
    await loaded;
  });

  it('take a to-do from a day, and give it back', async () => {
    store.move('b', { listId: 'someday' }, 'x');
    expect(order(store)).toEqual(['a', 'c']);
    expect(inList('someday')).toEqual(['x', 'b']);
    store.move('x', { day: DAY }, null);
    expect(order(store)).toEqual(['x', 'a', 'c']);
    await settle();
    expect(requests[0]).toMatchObject({
      url: '/api/todos/b/move',
      body: { listId: 'someday', after: 'x' },
    });
  });

  it('undoes a scheduled list item back to the original list', async () => {
    store.move('x', { day: '2027-01-03' }, null);
    expect(inList('someday')).toEqual([]);
    store.undo();
    expect(inList('someday')).toEqual(['x']);
    expect(store.getState().todos.get('x')?.day).toBeNull();
    requests.shift()!.answer({ todo: todo('x', 'a0', { day: '2027-01-03' }), others: [] });
    await settle();
    expect(requests[0]).toMatchObject({
      url: '/api/todos/x/move',
      body: { listId: 'someday', after: null },
    });
  });

  it('move a to-do to the next list over with the keyboard, not past the last', () => {
    store.moveAcross('x', 1);
    expect(inList('shopping')).toEqual(['x']);
    store.moveAcross('x', 1);
    expect(inList('shopping')).toEqual(['x']);
  });

  it('show a new list at once, at the end of its tab', async () => {
    const id = store.addList('home', '  Books\n');
    expect(store.getState().lists.map((l) => l.name)).toEqual(['someday', 'shopping', 'Books']);
    await settle();
    expect(requests[0]).toMatchObject({
      method: 'POST',
      url: '/api/lists',
      body: { id, tabId: 'home', name: 'Books' },
    });
    expect(store.addList('home', '   ')).toBeNull();
  });

  it('take the to-dos of a deleted list with it', () => {
    store.deleteList('someday');
    expect(store.getState().lists.map((l) => l.id)).toEqual(['shopping']);
    expect(store.getState().todos.has('x')).toBe(false);
  });

  it('take the lists of a deleted tab with it', () => {
    store.deleteTab('home');
    expect(store.getState().tabs).toEqual([]);
    expect(store.getState().lists).toEqual([]);
    expect(store.getState().todos.has('x')).toBe(false);
    expect(order(store)).toEqual(['a', 'b', 'c']);
  });

  it('reorder within their tab', () => {
    store.moveList('shopping', -1);
    expect(store.getState().lists.map((l) => l.id)).toEqual(['shopping', 'someday']);
  });

  describe('events', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('load the lists again when another device changed them', () => {
      store.onChange({ days: [], lists: true, rules: false, settings: false, source: 'phone' });
      vi.advanceTimersByTime(200);
      expect(requests.map((r) => r.url)).toEqual([`/api/days?from=${DAY}&to=${DAY}`, '/api/lists']);
    });
  });
});

describe('repeating to-dos', () => {
  const rule = (id: string, createdAt: string): Rule => ({
    id,
    text: id,
    unit: 'week',
    every: 1,
    startDate: DAY,
    endDate: null,
    createdAt,
    updatedAt: createdAt,
  });

  beforeEach(async () => {
    const loaded = store.ensureRules();
    requests.shift()!.answer([rule('gym', AT)]);
    await loaded;
  });

  it('show a new one at once, and load the days again once the server has made its to-dos', async () => {
    const id = store.addRule({
      text: ' Water the plants ',
      unit: 'day',
      every: 1,
      startDate: DAY,
      endDate: null,
    });
    expect(store.getState().rules?.map((r) => r.text)).toEqual(['gym', 'Water the plants']);
    await settle();
    const created = requests.shift()!;
    expect(created).toMatchObject({
      method: 'POST',
      url: '/api/rules',
      body: { id, text: 'Water the plants', unit: 'day', every: 1, startDate: DAY, endDate: null },
    });
    created.answer({ ...rule(id!, '2026-12-08T10:00:00.000Z'), text: 'Water the plants' });
    await settle();
    expect(requests.map((r) => r.url)).toContain(`/api/days?from=${DAY}&to=${DAY}`);
  });

  it('send only what changed, and nothing when nothing did', async () => {
    store.updateRule('gym', { text: 'gym', unit: 'week', every: 2 });
    store.updateRule('gym', { text: 'gym', unit: 'week', every: 2 });
    await settle();
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ method: 'PATCH', body: { every: 2 } });
  });

  it('are loaded again when another device changed them', () => {
    vi.useFakeTimers();
    store.onChange({ days: [], lists: false, rules: true, settings: false, source: 'phone' });
    vi.advanceTimersByTime(200);
    vi.useRealTimers();
    expect(requests.map((r) => r.url)).toContain('/api/rules');
  });
});

describe('shared undo history', () => {
  it('reverses mixed moves, deletions, edits, notes and completion in order', () => {
    store.update('b', { text: 'Edit', notes: 'Note' });
    store.update('b', { done: true });
    store.move('b', { day: '2027-01-03' }, null);
    store.remove('a');
    expect(store.undo()).toBe(true);
    expect(order(store)).toEqual(['a', 'c']);
    expect(store.undo()).toBe(true);
    expect(order(store)).toEqual(['a', 'b', 'c']);
    expect(store.undo()).toBe(true);
    expect(store.getState().todos.get('b')).toMatchObject({
      text: 'Edit',
      notes: 'Note',
      done: false,
    });
    expect(store.undo()).toBe(true);
    expect(store.getState().todos.get('b')).toMatchObject({ text: 'b', notes: '', done: false });
    expect(store.undo()).toBe(false);
  });

  it('ignores no-ops, restores reordering and caps history at ten', () => {
    store.move('c', { day: DAY }, null);
    store.update('b', { text: ' b ' });
    store.undo();
    expect(order(store)).toEqual(['a', 'b', 'c']);
    for (let i = 1; i <= 11; i++) store.update('a', { notes: String(i) });
    for (let i = 0; i < 10; i++) expect(store.undo()).toBe(true);
    expect(store.undo()).toBe(false);
    expect(store.getState().todos.get('a')?.notes).toBe('1');
  });

  it('keeps remote notes and refuses to overwrite a newer title', async () => {
    store.update('a', { text: 'Local' });
    const edited = { ...todo('a', 'a0'), text: 'Local' };
    requests.shift()!.answer(edited);
    await settle();
    const refresh = store.refresh();
    requests.shift()!.answer(days([{ ...edited, text: 'Remote', notes: 'Updated' }]));
    await refresh;
    store.undo();
    expect(requests).toHaveLength(0);
    expect(store.getState().todos.get('a')).toMatchObject({ text: 'Remote', notes: 'Updated' });
  });
});

it('indexes each board revision once and isolates day and list results', () => {
  const tasks = new Map([
    ['b', todo('b', 'a1')],
    ['a', todo('a', 'a0')],
    ['c', todo('c', 'a0', { listId: DAY })],
  ]);
  const scans = vi.spyOn(tasks, 'values');
  const day = todosOnDay(tasks, DAY);
  expect(day.map((t) => t.id)).toEqual(['a', 'b']);
  day.pop();
  expect(todosIn(tasks, { listId: DAY }).map((t) => t.id)).toEqual(['c']);
  expect(todosOnDay(tasks, DAY)).toHaveLength(2);
  expect(scans).toHaveBeenCalledTimes(1);
  const updated = new Map(tasks);
  updated.delete('a');
  expect(todosOnDay(updated, DAY).map((t) => t.id)).toEqual(['b']);
});

it('refreshes the badge day outside the visible range only while enabled', async () => {
  const later = '2027-01-15';
  const load = store.ensureDays(later, later);
  requests.shift()!.answer({ today: DAY, from: later, to: later, todos: [] });
  await load;
  store.watchBadge(DAY);
  const refresh = store.catchUp();
  const expected = requests.find((r) => r.url.includes('from=' + DAY));
  expect(expected).toBeDefined();
  for (const request of requests)
    request.answer(
      request === expected
        ? days([])
        : request.url === '/api/settings'
          ? {}
          : { today: DAY, from: later, to: later, todos: [] },
    );
  await refresh;
  expect(order(store)).toEqual([]);
  requests.length = 0;
  store.watchBadge(null);
  const next = store.catchUp();
  expect(requests.some((r) => r.url.includes('from=' + DAY))).toBe(false);
  for (const request of requests)
    request.answer(
      request.url === '/api/settings' ? {} : { today: DAY, from: later, to: later, todos: [] },
    );
  await next;
});
