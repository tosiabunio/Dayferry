import type { SearchResponse, Todo } from '@dayferry/domain';
import { afterEach, beforeEach, expect, it } from 'vitest';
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

async function add(place: { day: string } | { listId: string }, text: string): Promise<Todo> {
  const res = await call('POST', '/api/todos', { ...place, text });
  expect(res.statusCode, res.body).toBe(201);
  return res.json();
}

async function find(q: string): Promise<SearchResponse> {
  const res = await call('GET', `/api/search?${new URLSearchParams({ q })}`);
  expect(res.statusCode, res.body).toBe(200);
  return res.json();
}

const texts = (res: SearchResponse) => res.todos.map((todo) => todo.text);

it('needs a session, and something to look for', async () => {
  expect((await t.app.inject({ method: 'GET', url: '/api/search?q=milk' })).statusCode).toBe(401);
  expect((await call('GET', '/api/search?q=%20%20')).statusCode).toBe(400);
  expect((await call('GET', `/api/search?q=${'x'.repeat(201)}`)).statusCode).toBe(400);
});

it('finds to-dos by their text or notes, ignoring case and accents', async () => {
  await add({ day: '2026-12-08' }, 'Kupić żółty ser');
  const noted = await add({ day: '2026-12-09' }, 'Call the bank');
  await call('PATCH', `/api/todos/${noted.id}`, { notes: 'Ask about the ŻÓŁTY card' });
  await add({ day: '2026-12-09' }, 'Something else');

  expect(texts(await find('zolty'))).toEqual(['Call the bank', 'Kupić żółty ser']);
  expect(texts(await find('KUPIC'))).toEqual(['Kupić żółty ser']);
  expect(await find('nowhere')).toEqual({ todos: [], more: false });
});

it('finds one from three months ago, with the latest days first and the lists after', async () => {
  await add({ day: '2026-09-02' }, 'Renew the passport');
  await add({ day: '2026-12-20' }, 'Passport photos');
  const tab = (await call('POST', '/api/tabs', { name: 'Lists' })).json();
  const list = (await call('POST', '/api/lists', { tabId: tab.id, name: 'Someday' })).json();
  await add({ listId: list.id }, 'Travel without a passport');

  expect(texts(await find('passport'))).toEqual([
    'Passport photos',
    'Renew the passport',
    'Travel without a passport',
  ]);
});

it('leaves out deleted to-dos and those in deleted lists', async () => {
  const gone = await add({ day: '2026-12-08' }, 'Gone milk');
  await call('DELETE', `/api/todos/${gone.id}`);
  const tab = (await call('POST', '/api/tabs', { name: 'Lists' })).json();
  const list = (await call('POST', '/api/lists', { tabId: tab.id, name: 'Old' })).json();
  await add({ listId: list.id }, 'Listed milk');
  await call('DELETE', `/api/lists/${list.id}`);
  await add({ day: '2026-12-08' }, 'Fresh milk');

  expect(texts(await find('milk'))).toEqual(['Fresh milk']);
});

it('says when there are more than it returns', async () => {
  for (let i = 0; i < 100; i++) await add({ day: '2026-12-08' }, `Item ${i}`);
  const full = await find('item');
  expect(full.todos).toHaveLength(100);
  expect(full.more).toBe(false);
  await add({ day: '2026-12-09' }, 'One more item');
  const res = await find('item');
  expect(res.todos[0]?.text).toBe('One more item');
  expect(res.todos).toHaveLength(100);
  expect(res.more).toBe(true);
});
