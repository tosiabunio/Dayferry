import type { ChangeEvent, List, ListsResponse, Tab, Todo } from '@dayferry/domain';
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { purgeDeleted } from '../src/todos.ts';
import { devSignIn, startApp, type TestApp } from './helpers.ts';

let t: TestApp;
let cookie: string;

beforeEach(async () => {
  t = await startApp({ DEV_SIGN_IN: 'true' });
  cookie = await devSignIn(t);
});
afterEach(async () => {
  await t.close();
});

const call = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) =>
  t.app.inject({ method, url, headers: { cookie }, ...(payload ? { payload } : {}) });

async function ok<T>(method: 'GET' | 'POST' | 'PATCH', url: string, payload?: object): Promise<T> {
  const res = await call(method, url, payload);
  expect(res.statusCode, res.body).toBeLessThan(300);
  return res.json();
}

const lists = () => ok<ListsResponse>('GET', '/api/lists');
const addTab = (name: string) => ok<Tab>('POST', '/api/tabs', { name });
const addList = (tabId: string, name: string) => ok<List>('POST', '/api/lists', { tabId, name });
const addTodo = (listId: string, text: string) => ok<Todo>('POST', '/api/todos', { listId, text });
const names = (items: { name: string }[]) => items.map((i) => i.name);
const textsIn = (res: ListsResponse, listId: string) =>
  res.todos.filter((x) => x.listId === listId).map((x) => x.text);

describe('lists and tabs', () => {
  it('need the owner signed in', async () => {
    const id = randomUUID();
    for (const [method, url] of [
      ['GET', '/api/lists'],
      ['POST', '/api/tabs'],
      ['PATCH', `/api/tabs/${id}`],
      ['POST', `/api/tabs/${id}/move`],
      ['DELETE', `/api/tabs/${id}`],
      ['POST', '/api/lists'],
      ['PATCH', `/api/lists/${id}`],
      ['POST', `/api/lists/${id}/move`],
      ['DELETE', `/api/lists/${id}`],
    ] as const) {
      const res = await t.app.inject({ method, url, payload: {} });
      expect(res.statusCode, `${method} ${url}`).toBe(401);
    }
  });

  it('start empty, and come back in the order they were added', async () => {
    expect(await lists()).toEqual({ tabs: [], lists: [], todos: [] });
    const home = await addTab('Home');
    const work = await addTab('Work');
    await addList(home.id, 'Someday');
    await addList(home.id, 'Books');
    await addList(work.id, 'Ideas');

    const res = await lists();
    expect(names(res.tabs)).toEqual(['Home', 'Work']);
    expect(res.lists.map((l) => `${l.tabId === home.id ? 'Home' : 'Work'}/${l.name}`)).toEqual([
      'Home/Someday',
      'Home/Books',
      'Work/Ideas',
    ]);
  });

  it('can have their own ids; sent again, the request changes nothing', async () => {
    const id = randomUUID();
    expect((await call('POST', '/api/tabs', { id, name: 'Mine' })).statusCode).toBe(201);
    const again = await call('POST', '/api/tabs', { id, name: 'Again' });
    expect(again.statusCode).toBe(200);
    expect(again.json()).toMatchObject({ id, name: 'Mine' });

    const listId = randomUUID();
    const list = { id: listId, tabId: id, name: 'List' };
    expect((await call('POST', '/api/lists', list)).statusCode).toBe(201);
    const listAgain = await call('POST', '/api/lists', { ...list, name: 'Other' });
    expect(listAgain.statusCode).toBe(200);
    expect(listAgain.json()).toMatchObject({ id: listId, name: 'List' });
    expect((await call('GET', '/api/lists')).json().lists).toHaveLength(1);
  });

  it('are renamed, with names trimmed to one line and kept to a sensible length', async () => {
    const tab = await addTab('  Home \n ');
    expect(tab.name).toBe('Home');
    const list = await addList(tab.id, 'Someday');
    await ok('PATCH', `/api/tabs/${tab.id}`, { name: 'House' });
    await ok('PATCH', `/api/lists/${list.id}`, { name: 'One day' });
    expect(names((await lists()).tabs)).toEqual(['House']);
    expect(names((await lists()).lists)).toEqual(['One day']);

    expect((await call('PATCH', `/api/lists/${list.id}`, { name: '  ' })).statusCode).toBe(400);
    expect((await call('PATCH', `/api/tabs/${tab.id}`, { name: 'x'.repeat(101) })).statusCode).toBe(
      400,
    );
    expect((await call('POST', '/api/lists', { tabId: randomUUID(), name: 'X' })).statusCode).toBe(
      404,
    );
  });

  it('are reordered, and lists move between tabs', async () => {
    const a = await addTab('A');
    const b = await addTab('B');
    const c = await addTab('C');
    await ok('POST', `/api/tabs/${c.id}/move`, { after: null });
    expect(names((await lists()).tabs)).toEqual(['C', 'A', 'B']);
    await ok('POST', `/api/tabs/${c.id}/move`, { after: a.id });
    expect(names((await lists()).tabs)).toEqual(['A', 'C', 'B']);

    const one = await addList(a.id, 'One');
    const two = await addList(a.id, 'Two');
    await ok('POST', `/api/lists/${two.id}/move`, { tabId: a.id, after: null });
    expect(names((await lists()).lists)).toEqual(['Two', 'One']);
    await ok('POST', `/api/lists/${one.id}/move`, { tabId: b.id, after: null });
    const res = await lists();
    expect(res.lists.find((l) => l.id === one.id)?.tabId).toBe(b.id);
  });
});

describe('to-dos in lists', () => {
  let list: List;
  beforeEach(async () => {
    list = await addList((await addTab('Home')).id, 'Someday');
  });

  it('are added at the end of their list, and not on any day', async () => {
    await addTodo(list.id, 'Learn to juggle');
    await addTodo(list.id, 'Visit Kyoto');
    expect(textsIn(await lists(), list.id)).toEqual(['Learn to juggle', 'Visit Kyoto']);
    const days = await ok<{ todos: Todo[] }>('GET', '/api/days?from=2026-12-01&to=2026-12-31');
    expect(days.todos).toEqual([]);
  });

  it('need a day or a list, one of them, and a list that exists', async () => {
    const both = { day: '2026-12-08', listId: list.id, text: 'Both' };
    expect((await call('POST', '/api/todos', both)).statusCode).toBe(400);
    expect((await call('POST', '/api/todos', { text: 'Nowhere' })).statusCode).toBe(400);
    const unknown = { listId: randomUUID(), text: 'Lost' };
    expect((await call('POST', '/api/todos', unknown)).statusCode).toBe(404);
  });

  it('move to a day and back, and do not roll over while in a list', async () => {
    const todo = await addTodo(list.id, 'Travel');
    await ok('POST', `/api/todos/${todo.id}/move`, { day: '2026-12-08', after: null });
    expect(textsIn(await lists(), list.id)).toEqual([]);
    let days = await ok<{ todos: Todo[] }>('GET', '/api/days?from=2026-12-08&to=2026-12-08');
    expect(days.todos.map((x) => x.text)).toEqual(['Travel']);
    expect(days.todos[0]).toMatchObject({ day: '2026-12-08', listId: null });

    await ok('POST', `/api/todos/${todo.id}/move`, { listId: list.id, after: null });
    expect(textsIn(await lists(), list.id)).toEqual(['Travel']);
    t.clock.set('2026-12-20T09:00:00Z');
    days = await ok<{ todos: Todo[] }>('GET', '/api/days?from=2026-12-20&to=2026-12-20');
    expect(days.todos).toEqual([]);
  });

  it('go with their list when it is deleted, and cannot be restored into it', async () => {
    const kept = await addTodo(list.id, 'Kept a while');
    await call('DELETE', `/api/todos/${kept.id}`);
    await addTodo(list.id, 'Goes with the list');
    expect((await call('DELETE', `/api/lists/${list.id}`)).statusCode).toBe(204);

    expect(await lists()).toMatchObject({ lists: [], todos: [] });
    expect((await call('POST', `/api/todos/${kept.id}/restore`)).statusCode).toBe(404);
    expect((await call('POST', '/api/todos', { listId: list.id, text: 'X' })).statusCode).toBe(404);
    // Deleting it again is harmless.
    expect((await call('DELETE', `/api/lists/${list.id}`)).statusCode).toBe(204);
  });

  it('go with their tab when it is deleted', async () => {
    await addTodo(list.id, 'In the tab');
    expect((await call('DELETE', `/api/tabs/${list.tabId}`)).statusCode).toBe(204);
    expect(await lists()).toEqual({ tabs: [], lists: [], todos: [] });
  });

  it('are removed for good, with their list and tab, 30 days after deletion', async () => {
    await addTodo(list.id, 'Old');
    await call('DELETE', `/api/tabs/${list.tabId}`);
    t.clock.advance(31 * 24 * 60 * 60 * 1000);
    expect(purgeDeleted(t.db, t.clock.now)).toBe(3);
    const count = (table: string) =>
      (t.db.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;
    expect([count('todos'), count('lists'), count('tabs')]).toEqual([0, 0, 0]);
  });

  it('tell other tabs that the lists changed', async () => {
    const events: ChangeEvent[] = [];
    t.app.events.subscribe({ send: (e) => events.push(e), end: () => {} });
    const todo = await addTodo(list.id, 'Seen elsewhere');
    await ok('POST', `/api/todos/${todo.id}/move`, { day: '2026-12-08', after: null });
    await ok('PATCH', `/api/lists/${list.id}`, { name: 'Renamed' });
    expect(events.map((e) => [e.days, e.lists])).toEqual([
      [[], true],
      [['2026-12-08'], true],
      [[], true],
    ]);
  });
});
