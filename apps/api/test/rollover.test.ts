import type { DaysResponse, Todo } from '@dayferry/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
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

async function add(day: string, text: string): Promise<Todo> {
  const res = await call('POST', '/api/todos', { day, text });
  expect(res.statusCode, res.body).toBe(201);
  return res.json();
}

async function days(from: string, to: string): Promise<DaysResponse> {
  const res = await call('GET', `/api/days?from=${from}&to=${to}`);
  expect(res.statusCode, res.body).toBe(200);
  return res.json();
}

const textsOn = (res: DaysResponse, day: string) =>
  res.todos.filter((todo) => todo.day === day).map((todo) => todo.text);

/** Fills some days while the clock says it is `day`, at ten in the morning in Warsaw. */
async function on(day: string, fill: () => Promise<unknown>) {
  t.clock.set(`${day}T09:00:00Z`);
  await fill();
}

describe('rollover', () => {
  it('leaves heading and divider rows on their day', async () => {
    await on('2026-12-07', async () => {
      await add('2026-12-07', '# Work');
      await add('2026-12-07', 'Write the report');
      await add('2026-12-07', '---');
      await add('2026-12-07', '#hashtag is a to-do');
    });
    t.clock.set('2026-12-08T09:00:00Z');
    const res = await days('2026-12-07', '2026-12-08');
    expect(textsOn(res, '2026-12-07')).toEqual(['# Work', '---']);
    expect(textsOn(res, '2026-12-08')).toEqual(['Write the report', '#hashtag is a to-do']);
  });

  it('moves unfinished to-dos of several missed days to the top of today, oldest first', async () => {
    await on('2026-12-03', async () => {
      await add('2026-12-03', 'Thursday 1');
      await add('2026-12-03', 'Thursday 2');
      await add('2026-12-05', 'Saturday');
      const done = await add('2026-12-05', 'Saturday, done');
      await call('PATCH', `/api/todos/${done.id}`, { done: true });
      const gone = await add('2026-12-05', 'Saturday, deleted');
      await call('DELETE', `/api/todos/${gone.id}`);
      await add('2026-12-08', 'Planned for Tuesday');
      await add('2026-12-09', 'Wednesday');
    });

    t.clock.set('2026-12-08T09:00:00Z');
    const res = await days('2026-12-01', '2026-12-10');
    expect(res.today).toBe('2026-12-08');
    expect(textsOn(res, '2026-12-08')).toEqual([
      'Thursday 1',
      'Thursday 2',
      'Saturday',
      'Planned for Tuesday',
    ]);
    expect(textsOn(res, '2026-12-03')).toEqual([]);
    expect(textsOn(res, '2026-12-05')).toEqual(['Saturday, done']);
    expect(textsOn(res, '2026-12-09')).toEqual(['Wednesday']);
  });

  it('happens once a day, so a to-do put on a past day afterwards stays there', async () => {
    await on('2026-12-07', () => add('2026-12-07', 'Monday'));
    t.clock.set('2026-12-08T09:00:00Z');
    const first = await days('2026-12-07', '2026-12-08');
    await add('2026-12-07', 'Added to Monday later');
    const second = await days('2026-12-07', '2026-12-08');

    expect(textsOn(second, '2026-12-08')).toEqual(['Monday']);
    expect(textsOn(second, '2026-12-07')).toEqual(['Added to Monday later']);
    // Nothing moved the second time.
    expect(second.todos.find((x) => x.text === 'Monday')).toEqual(
      first.todos.find((x) => x.text === 'Monday'),
    );
  });

  it('runs again on the next day, above what that day holds', async () => {
    await on('2026-12-08', async () => {
      await add('2026-12-08', 'Tuesday');
      await add('2026-12-09', 'Wednesday');
      await days('2026-12-08', '2026-12-08');
    });
    t.clock.set('2026-12-09T09:00:00Z');
    const res = await days('2026-12-08', '2026-12-09');
    expect(textsOn(res, '2026-12-09')).toEqual(['Tuesday', 'Wednesday']);
  });

  it('follows the owner’s time zone, not UTC', async () => {
    await on('2026-12-08', async () => {
      await add('2026-12-08', 'Tuesday');
      await days('2026-12-08', '2026-12-08');
    });
    // 23:30 UTC on Tuesday is already Wednesday in Warsaw.
    t.clock.set('2026-12-08T23:30:00Z');
    const res = await days('2026-12-08', '2026-12-09');
    expect(res.today).toBe('2026-12-09');
    expect(textsOn(res, '2026-12-09')).toEqual(['Tuesday']);
  });

  it('is safe when two devices load at the same moment', async () => {
    await on('2026-12-07', async () => {
      for (const text of ['a', 'b', 'c']) await add('2026-12-07', text);
    });
    t.clock.set('2026-12-08T09:00:00Z');
    const [one, two] = await Promise.all([
      days('2026-12-07', '2026-12-08'),
      days('2026-12-07', '2026-12-08'),
    ]);
    for (const res of [one, two]) expect(textsOn(res, '2026-12-08')).toEqual(['a', 'b', 'c']);
    const positions = two.todos.map((x) => x.position);
    expect(new Set(positions).size).toBe(3);
  });

  it('leaves undated list items alone', async () => {
    t.db
      .prepare(
        `INSERT INTO tabs (id, name, position, created_at, updated_at)
         VALUES ('tab', 'Tab', 'a0', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z')`,
      )
      .run();
    t.db
      .prepare(
        `INSERT INTO lists (id, tab_id, name, position, created_at, updated_at)
         VALUES ('list', 'tab', 'List', 'a0', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z')`,
      )
      .run();
    t.db
      .prepare(
        `INSERT INTO todos (id, text, list_id, position, created_at, updated_at)
         VALUES ('item', 'Someday', 'list', 'a0', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z')`,
      )
      .run();
    await days('2026-12-08', '2026-12-08');
    const row = t.db.prepare('SELECT day, list_id FROM todos WHERE id = ?').get('item');
    expect(row).toEqual({ day: null, list_id: 'list' });
  });
});
