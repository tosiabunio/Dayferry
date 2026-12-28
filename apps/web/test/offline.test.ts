import type { DaysResponse, Todo } from '@dayferry/domain';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryStore, type DeviceStore } from '../src/device.ts';
import { BoardStore, todosOnDay } from '../src/store.ts';

const DAY = '2026-12-08';
const AT = '2026-12-01T00:00:00.000Z';

const todo = (id: string, text: string, position = 'a0'): Todo => ({
  id,
  text,
  notes: '',
  done: false,
  doneAt: null,
  day: DAY,
  listId: null,
  position,
  ruleId: null,
  occurrence: null,
  createdAt: AT,
  updatedAt: AT,
});

interface Sent {
  method: string;
  url: string;
  body: { text?: string } | undefined;
  changedAt: string | null;
}

/**
 * A server that answers at once, keeping the to-dos it is sent, or is out of reach (`up`), or
 * answers every request with an error (`status`).
 */
function fakeServer() {
  const server = { up: true, status: 200, sent: [] as Sent[], todos: new Map<string, Todo>() };
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    if (!server.up) return Promise.reject(new TypeError('Failed to fetch'));
    const method = init.method ?? 'GET';
    const body = init.body
      ? (JSON.parse(init.body as string) as Record<string, string>)
      : undefined;
    const changedAt = new Headers(init.headers).get('x-my2do-changed-at');
    if (method !== 'GET') server.sent.push({ method, url, body, changedAt });
    const json = (value: unknown, status = 200) =>
      Promise.resolve(new Response(JSON.stringify(value), { status }));
    if (server.status !== 200) return json({ message: 'No' }, server.status);
    if (url === '/api/rules') return method === 'POST' ? json(body, 201) : json([]);
    if (url === '/api/settings') return json({ timezone: 'Europe/Warsaw' });
    if (url.startsWith('/api/days'))
      return json({
        today: DAY,
        from: DAY,
        to: DAY,
        todos: [...server.todos.values()],
      } satisfies DaysResponse);
    if (method === 'POST' && url === '/api/todos') {
      const made = todo(body!.id!, body!.text!, `a${server.todos.size}`);
      server.todos.set(made.id, made);
      return json(made, 201);
    }
    return json({ message: 'Not found' }, 404);
  });
  return server;
}

/** Locks as the browser keeps them, without waiting: enough to tell which boards are open. */
function fakeLocks(): LockManager {
  const held = new Set<string>();
  return {
    request: async (name: string, callback: () => Promise<unknown>) => {
      held.add(name);
      try {
        return await callback();
      } finally {
        held.delete(name);
      }
    },
    query: () => Promise.resolve({ held: [...held].map((name) => ({ name })), pending: [] }),
  } as unknown as LockManager;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
async function until(done: () => boolean): Promise<void> {
  for (let i = 0; i < 50 && !done(); i++) await settle();
  expect(done()).toBe(true);
}
const texts = (store: BoardStore) => todosOnDay(store.getState().todos, DAY).map((t) => t.text);

let server: ReturnType<typeof fakeServer>;
let device: DeviceStore;
let opened: BoardStore[];

function board(options: { userId?: string; locks?: LockManager | null } = {}): BoardStore {
  const store = new BoardStore({
    onSessionEnded: () => {},
    userId: options.userId ?? 'owner',
    device,
    locks: options.locks ?? null,
  });
  opened.push(store);
  return store;
}

beforeEach(() => {
  server = fakeServer();
  device = memoryStore();
  opened = [];
});
afterEach(() => {
  for (const store of opened) store.stop();
  vi.unstubAllGlobals();
});

describe('without a connection', () => {
  it('keeps changes, shows them, and sends them in order once the server is back', async () => {
    const store = board();
    await store.start();
    await store.ensureDays(DAY, DAY);
    server.up = false;
    store.create({ day: DAY }, 'Milk');
    store.create({ day: DAY }, 'Bread');
    await until(() => store.getState().offline);
    expect(store.getState().unsent).toBe(2);
    expect(texts(store)).toEqual(['Milk', 'Bread']);

    server.up = true;
    store.retry();
    await until(() => store.getState().unsent === 0);
    expect(server.sent.map((s) => s.body?.text)).toEqual(['Milk', 'Bread']);
    // Each says when it was made, so that a later change elsewhere wins over it.
    expect(server.sent.every((s) => s.changedAt !== null)).toBe(true);
    expect(store.getState().offline).toBe(false);
    expect(texts(store)).toEqual(['Milk', 'Bread']);
  });

  it('takes a proxy answering for a restarting server as out of reach, too', async () => {
    const store = board();
    await store.ensureDays(DAY, DAY);
    server.status = 502;
    store.create({ day: DAY }, 'Milk');
    await until(() => store.getState().offline);
    expect(store.getState().unsent).toBe(1);

    // A change the server refuses is dropped, and the board loaded again, as ever.
    server.status = 400;
    store.retry();
    await until(() => store.getState().unsent === 0);
    expect(store.getState().toasts.map((t) => t.message)).toContain(
      'A change could not be saved, so the board was reloaded.',
    );
  });
});

describe('a board opened later', () => {
  it('shows the board as last seen, and sends what a closed one left unsent', async () => {
    const first = board();
    await first.start();
    await first.ensureDays(DAY, DAY);
    server.up = false;
    first.create({ day: DAY }, 'Written offline');
    await until(() => first.getState().offline);
    first.stop();

    const second = board();
    await second.start();
    expect(texts(second)).toEqual(['Written offline']);
    expect(second.getState().loadedDays.has(DAY)).toBe(true);
    await until(() => second.getState().unsent === 1);

    server.up = true;
    second.retry();
    await until(() => second.getState().unsent === 0);
    expect(server.sent.map((s) => s.body?.text)).toEqual(['Written offline']);
    expect(texts(second)).toEqual(['Written offline']);
  });

  it('leaves alone the changes of a board still open', async () => {
    const locks = fakeLocks();
    const open = board({ locks });
    await open.start();
    server.up = false;
    open.create({ day: DAY }, 'Mine');
    await until(() => open.getState().offline);

    const other = board({ locks });
    await other.start();
    expect(other.getState().unsent).toBe(0);

    open.stop();
    const later = board({ locks });
    await later.start();
    expect(later.getState().unsent).toBe(1);
  });

  it('loads what it shows from the device again, and keeps what the server said', async () => {
    server.todos.set('fresh', todo('fresh', 'From the server'));
    await device.set('snapshot', {
      userId: 'owner',
      savedAt: AT,
      today: DAY,
      todos: [todo('stale', 'Seen yesterday')],
      days: [DAY],
      tabs: null,
      lists: [],
      rules: null,
      settings: null,
    });
    const store = board();
    await store.start();
    expect(texts(store)).toEqual(['Seen yesterday']);
    await store.ensureDays(DAY, DAY);
    expect(texts(store)).toEqual(['From the server']);
    // Shown from the device again after an answer, it changes nothing.
    store.stop();
    await store.start();
    expect(texts(store)).toEqual(['From the server']);
  });

  it('shows and sends nothing kept for someone else, and keeps nothing after signing out', async () => {
    const theirs = board({ userId: 'someone else' });
    await theirs.start();
    await theirs.ensureDays(DAY, DAY);
    server.up = false;
    theirs.create({ day: DAY }, 'Theirs');
    await until(() => theirs.getState().offline);
    theirs.stop();

    const mine = board();
    await mine.start();
    expect(texts(mine)).toEqual([]);
    expect(mine.getState().unsent).toBe(0);

    mine.forget();
    mine.create({ day: DAY }, 'After signing out');
    await settle();
    // Only the other user's unsent change is still there, untouched.
    expect(await device.keys('outbox:')).toHaveLength(1);
  });
});

it('keeps an adopted queue if the replacement cannot be committed', async () => {
  const first = board();
  await first.start();
  await first.ensureDays(DAY, DAY);
  server.up = false;
  first.create({ day: DAY }, 'Rescue');
  await until(() => first.getState().offline);
  first.stop();
  const keys = await device.keys('outbox:');
  const write = device.set;
  device.set = async (key, value, replace) => {
    if (key.startsWith('outbox:')) throw new Error('Quota exceeded');
    await write(key, value, replace);
  };
  const second = board();
  await second.start();
  expect(second.getState().storageFailed).toBe(true);
  expect(await device.keys('outbox:')).toEqual(keys);
  second.stop();
  device.set = write;
  server.up = true;
  const third = board();
  await third.start();
  await until(() => third.getState().unsent === 0);
  expect(server.sent.map((s) => s.body?.text)).toEqual(['Rescue']);
  expect(await third.hasUnsent()).toBe(false);
});

it('keeps a write after 500 across restart and retries with the original identity', async () => {
  const first = board();
  await first.start();
  server.status = 500;
  first.create({ day: DAY }, 'Important');
  await until(() => first.getState().offline);
  expect(await first.hasUnsent()).toBe(true);
  first.stop();
  server.status = 200;
  const second = board();
  await second.start();
  await until(() => second.getState().unsent === 0);
  expect(server.sent).toHaveLength(2);
  expect(server.sent[1]).toEqual(server.sent[0]);
  expect(server.todos.size).toBe(1);
});

it('finishes startup and reads the snapshot even if Web Locks rejects the request', async () => {
  const first = board();
  server.todos.set('a', todo('a', 'Cached'));
  await first.start();
  await first.ensureDays(DAY, DAY);
  first.stop();
  const locks = fakeLocks();
  locks.request = () => Promise.reject(new Error('Locks unavailable'));
  const second = board({ locks });
  await second.start();
  expect(second.getState().storageFailed).toBe(true);
  expect(texts(second)).toEqual(['Cached']);
});

it('ignores a snapshot that finishes loading after the board closes', async () => {
  const first = board();
  server.todos.set('a', todo('a', 'Stale'));
  await first.start();
  await first.ensureDays(DAY, DAY);
  first.stop();
  const read = device.get;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let reading!: () => void;
  const started = new Promise<void>((resolve) => {
    reading = resolve;
  });
  device.get = async <T>(key: string) => {
    if (key === 'snapshot') {
      reading();
      await gate;
    }
    return read<T>(key);
  };
  const second = board();
  const starting = second.start();
  await started;
  second.stop();
  release();
  await starting;
  expect(texts(second)).toEqual([]);
});

it('only advances last save on acknowledgement and coalesces manual retries', async () => {
  const store = board();
  await store.start();
  await store.ensureDays(DAY, DAY);
  expect(store.getState().lastSavedAt).toBeNull();
  server.up = false;
  store.create({ day: DAY }, 'Offline');
  await until(() => store.getState().offline);
  expect(await store.syncNow()).toBe(false);
  expect(store.getState().lastSavedAt).toBeNull();
  server.up = true;
  const first = store.syncNow();
  expect(store.getState().syncing).toBe(true);
  expect(await store.syncNow()).toBe(false);
  expect(await first).toBe(true);
  expect(store.getState().syncing).toBe(false);
  expect(server.sent).toHaveLength(1);
  const saved = store.getState().lastSavedAt;
  expect(saved).toBeTruthy();
  await store.syncNow();
  expect(store.getState().lastSavedAt).toBe(saved);
});

it('blocks import while a different tab has unsent work', async () => {
  const locks = fakeLocks();
  const one = board({ locks });
  const two = board({ locks });
  await one.start();
  await two.start();
  server.up = false;
  one.create({ day: DAY }, 'Waiting');
  await until(() => one.getState().offline);
  await expect(two.importFile({}, false, 'test')).rejects.toThrow('Sync pending changes');
  expect(one.getState().unsent).toBe(1);
});

it('waits for the newest local commit before claiming offline edits are saved', async () => {
  const store = board();
  await store.start();
  await store.ensureDays(DAY, DAY);
  server.up = false;
  const write = device.set;
  const releases: Array<() => void> = [];
  device.set = async (key, value, replace, companion) => {
    if (key.startsWith('outbox:')) {
      expect(companion?.key).toBe('snapshot');
      await new Promise<void>((resolve) => releases.push(resolve));
    }
    await write(key, value, replace, companion);
  };
  store.create({ day: DAY }, 'First');
  store.create({ day: DAY }, 'Second');
  expect(releases).toHaveLength(2);
  expect(store.getState().savingLocal).toBe(true);
  releases[0]!();
  await settle();
  expect(store.getState().savingLocal).toBe(true);
  releases[1]!();
  await until(() => !store.getState().savingLocal);
  expect(store.getState().storageFailed).toBe(false);
  device.set = write;
  store.stop();
  const next = board();
  await next.start();
  expect(next.getState().unsent).toBe(2);
  expect(texts(next)).toEqual(['First', 'Second']);
});

it('retains the smaller queue and warns when the combined local save exceeds quota', async () => {
  const store = board();
  await store.start();
  await store.ensureDays(DAY, DAY);
  const write = device.set;
  device.set = async (key, value, replace, companion) => {
    if (companion) throw new Error('Quota exceeded');
    await write(key, value, replace);
  };
  server.up = false;
  store.create({ day: DAY }, 'Rescue after quota failure');
  await until(() => store.getState().storageFailed);
  expect(store.getState().savingLocal).toBe(false);
  expect(await device.keys('outbox:')).toHaveLength(1);
  store.stop();
  device.set = write;
  server.up = true;
  const next = board();
  await next.start();
  await until(() => next.getState().unsent === 0);
  expect(server.sent.map((row) => row.body?.text)).toEqual(['Rescue after quota failure']);
});

it('replays a parsed schedule as one rule after an offline restart', async () => {
  const first = board();
  await first.start();
  await first.ensureDays(DAY, DAY);
  server.up = false;
  first.create({ day: DAY }, 'Bieg w dni robocze');
  await until(() => first.getState().offline);
  first.stop();
  server.up = true;
  const second = board();
  await second.start();
  await until(() => second.getState().unsent === 0);
  expect(server.sent).toMatchObject([
    {
      url: '/api/rules',
      body: { text: 'Bieg', unit: 'week', weekdays: [1, 2, 3, 4, 5], startDate: DAY },
    },
  ]);
});
