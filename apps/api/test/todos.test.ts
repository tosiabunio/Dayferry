import type { Todo } from '@dayferry/domain';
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

async function add(day: string, text: string, id?: string): Promise<Todo> {
  const res = await call('POST', '/api/todos', { day, text, ...(id ? { id } : {}) });
  expect(res.statusCode, res.body).toBe(201);
  return res.json();
}

const days = async (from: string, to: string) =>
  (await call('GET', `/api/days?from=${from}&to=${to}`)).json();

describe('to-dos on days', () => {
  it('need the owner signed in', async () => {
    for (const [method, url] of [
      ['GET', '/api/days?from=2026-12-08&to=2026-12-08'],
      ['POST', '/api/todos'],
      ['PATCH', `/api/todos/${randomUUID()}`],
      ['DELETE', `/api/todos/${randomUUID()}`],
      ['GET', '/api/settings'],
    ] as const) {
      const res = await t.app.inject({ method, url, payload: {} });
      expect(res.statusCode, `${method} ${url}`).toBe(401);
    }
  });

  it('are added at the end of their day and listed in order', async () => {
    const a = await add('2026-12-08', 'First');
    const b = await add('2026-12-08', 'Second');
    const c = await add('2026-12-09', 'Tomorrow');
    await add('2026-12-20', 'Outside the range');

    expect(a.position < b.position).toBe(true);
    const res = await days('2026-12-08', '2026-12-09');
    expect(res.today).toBe('2026-12-08');
    expect(res.todos.map((x: Todo) => x.text)).toEqual(['First', 'Second', 'Tomorrow']);
    expect(res.todos[2].id).toBe(c.id);
  });

  it('get strictly growing positions however many are added', async () => {
    const positions: string[] = [];
    for (let i = 0; i < 30; i++) positions.push((await add('2026-12-08', `Item ${i}`)).position);
    expect(new Set(positions).size).toBe(30);
    expect([...positions].sort()).toEqual(positions);
    const listed = (await days('2026-12-08', '2026-12-08')).todos.map((x: Todo) => x.text);
    expect(listed).toEqual(positions.map((_, i) => `Item ${i}`));
  });

  it('give today in the owner timezone', async () => {
    // 23:30 UTC is already the next day in Warsaw, the default timezone.
    t.clock.set('2026-12-08T23:30:00Z');
    expect((await days('2026-12-08', '2026-12-09')).today).toBe('2026-12-09');
    await call('PATCH', '/api/settings', { timezone: 'America/New_York' });
    expect((await days('2026-12-08', '2026-12-09')).today).toBe('2026-12-08');
  });

  it('keep the id the client chose; sent again, the request changes nothing', async () => {
    const id = randomUUID();
    expect((await add('2026-12-08', 'Mine', id)).id).toBe(id);
    const again = await call('POST', '/api/todos', { id, day: '2026-12-09', text: 'Again' });
    expect(again.statusCode).toBe(200);
    expect(again.json()).toMatchObject({ id, day: '2026-12-08', text: 'Mine' });
    expect((await days('2026-12-08', '2026-12-09')).todos).toHaveLength(1);
  });

  it('make text one trimmed line', async () => {
    const todo = await add('2026-12-08', '  Buy\nmilk\r\nand bread  ');
    expect(todo.text).toBe('Buy milk and bread');
  });

  it('refuse empty, overlong, or misdated to-dos', async () => {
    for (const payload of [
      { day: '2026-12-08', text: '   ' },
      { day: '2026-12-08', text: 'x'.repeat(1001) },
      { day: '2026-02-30', text: 'No such day' },
      { day: '8.12.2026', text: 'Wrong shape' },
      { text: 'No day' },
      { day: '2026-12-08', text: 'Extra', done: true },
      { id: 'not-a-uuid', day: '2026-12-08', text: 'Bad id' },
    ]) {
      const res = await call('POST', '/api/todos', payload);
      expect(res.statusCode, JSON.stringify(payload)).toBe(400);
      expect(res.json().message).toBeTruthy();
    }
  });

  it('refuse a range that is backwards, too wide, or not dates', async () => {
    for (const query of [
      'from=2026-12-09&to=2026-12-08',
      'from=2026-01-01&to=2026-12-31',
      'from=2026-12-08',
      'from=yesterday&to=today',
    ]) {
      const res = await call('GET', `/api/days?${query}`);
      expect(res.statusCode, query).toBe(400);
    }
    expect((await call('GET', '/api/days?from=2026-12-01&to=2027-03-03')).statusCode).toBe(200);
  });

  it('are marked done and not done, recording when', async () => {
    const todo = await add('2026-12-08', 'Call mum');
    t.clock.set('2026-12-08T12:00:00Z');
    const done = (await call('PATCH', `/api/todos/${todo.id}`, { done: true })).json();
    expect(done).toMatchObject({ done: true, doneAt: '2026-12-08T12:00:00.000Z' });

    // Marking it done again keeps the first time.
    t.clock.set('2026-12-08T13:00:00Z');
    const again = (await call('PATCH', `/api/todos/${todo.id}`, { done: true })).json();
    expect(again.doneAt).toBe('2026-12-08T12:00:00.000Z');

    const undone = (await call('PATCH', `/api/todos/${todo.id}`, { done: false })).json();
    expect(undone).toMatchObject({ done: false, doneAt: null });
  });

  it('change text and notes, keeping the rest', async () => {
    const todo = await add('2026-12-08', 'Old');
    t.clock.set('2026-12-08T11:00:00Z');
    const res = await call('PATCH', `/api/todos/${todo.id}`, { text: 'New', notes: 'Details' });
    expect(res.json()).toMatchObject({
      text: 'New',
      notes: 'Details',
      day: '2026-12-08',
      position: todo.position,
      createdAt: todo.createdAt,
      updatedAt: '2026-12-08T11:00:00.000Z',
    });
  });

  it('refuse a change that is empty or unknown', async () => {
    const todo = await add('2026-12-08', 'Keep');
    for (const payload of [{}, { text: '' }, { day: '2026-12-09' }, { done: 'yes' }]) {
      const res = await call('PATCH', `/api/todos/${todo.id}`, payload);
      expect(res.statusCode, JSON.stringify(payload)).toBe(400);
    }
  });

  it('are not found by an id that names nothing', async () => {
    for (const id of [randomUUID(), 'not-a-uuid']) {
      expect((await call('PATCH', `/api/todos/${id}`, { done: true })).statusCode).toBe(404);
      expect((await call('DELETE', `/api/todos/${id}`)).statusCode).toBe(404);
      expect((await call('POST', `/api/todos/${id}/restore`)).statusCode).toBe(404);
    }
  });

  it('are deleted softly and restored in their place', async () => {
    await add('2026-12-08', 'One');
    const two = await add('2026-12-08', 'Two');
    await add('2026-12-08', 'Three');

    expect((await call('DELETE', `/api/todos/${two.id}`)).statusCode).toBe(204);
    expect((await days('2026-12-08', '2026-12-08')).todos.map((x: Todo) => x.text)).toEqual([
      'One',
      'Three',
    ]);
    // A deleted to-do cannot be changed, and deleting it again is harmless.
    expect((await call('PATCH', `/api/todos/${two.id}`, { done: true })).statusCode).toBe(404);
    expect((await call('DELETE', `/api/todos/${two.id}`)).statusCode).toBe(204);

    const restored = await call('POST', `/api/todos/${two.id}/restore`);
    expect(restored.statusCode).toBe(200);
    expect((await days('2026-12-08', '2026-12-08')).todos.map((x: Todo) => x.text)).toEqual([
      'One',
      'Two',
      'Three',
    ]);
    // Restoring one that is not deleted is harmless too.
    expect((await call('POST', `/api/todos/${two.id}/restore`)).statusCode).toBe(200);
  });

  it('a to-do added after the last one was deleted still goes to the end', async () => {
    await add('2026-12-08', 'Stays');
    const gone = await add('2026-12-08', 'Goes');
    await call('DELETE', `/api/todos/${gone.id}`);
    const next = await add('2026-12-08', 'Next');
    expect((await days('2026-12-08', '2026-12-08')).todos.map((x: Todo) => x.text)).toEqual([
      'Stays',
      'Next',
    ]);
    expect(next.position).toBeTruthy();
  });
});

describe('moving to-dos', () => {
  const texts = async (day: string) => (await days(day, day)).todos.map((x: Todo) => x.text);
  const move = (id: string, day: string, after: string | null) =>
    call('POST', `/api/todos/${id}/move`, { day, after });

  it('reorders within a day: to the top, after another, to the end', async () => {
    const a = await add('2026-12-08', 'A');
    const b = await add('2026-12-08', 'B');
    const c = await add('2026-12-08', 'C');

    let res = await move(c.id, '2026-12-08', null);
    expect(res.statusCode, res.body).toBe(200);
    expect(await texts('2026-12-08')).toEqual(['C', 'A', 'B']);

    await move(c.id, '2026-12-08', a.id);
    expect(await texts('2026-12-08')).toEqual(['A', 'C', 'B']);

    res = await move(a.id, '2026-12-08', b.id);
    expect(await texts('2026-12-08')).toEqual(['C', 'B', 'A']);
    expect(res.json()).toMatchObject({ todo: { id: a.id, day: '2026-12-08' }, others: [] });
  });

  it('moves to another day, past or future, keeping its done state', async () => {
    const a = await add('2026-12-08', 'A');
    const b = await add('2026-12-09', 'B');
    await call('PATCH', `/api/todos/${a.id}`, { done: true });

    await move(a.id, '2026-12-09', b.id);
    expect(await texts('2026-12-08')).toEqual([]);
    expect(await texts('2026-12-09')).toEqual(['B', 'A']);
    const moved = (await days('2026-12-09', '2026-12-09')).todos[1];
    expect(moved).toMatchObject({ done: true, day: '2026-12-09' });

    await move(a.id, '2026-12-01', null);
    expect(await texts('2026-12-01')).toEqual(['A']);
  });

  it('goes to the end when the to-do it was to follow has gone elsewhere', async () => {
    const a = await add('2026-12-08', 'A');
    await add('2026-12-08', 'B');
    const elsewhere = await add('2026-12-09', 'Elsewhere');
    await move(a.id, '2026-12-08', elsewhere.id);
    expect(await texts('2026-12-08')).toEqual(['B', 'A']);
  });

  it('numbers the day again when a restored to-do shares a position', async () => {
    const a = await add('2026-12-08', 'A');
    const b = await add('2026-12-08', 'B');
    // Made a second later, so that C sorts after B once they share a position.
    t.clock.advance(1000);
    const c = await add('2026-12-08', 'C');
    // Make B and C share a position, as a restore can.
    t.db.prepare('UPDATE todos SET position = ? WHERE id = ?').run(b.position, c.id);

    const res = await move(a.id, '2026-12-08', b.id);
    expect(res.statusCode, res.body).toBe(200);
    expect(
      res
        .json()
        .others.map((x: Todo) => x.text)
        .sort(),
    ).toEqual(['B', 'C']);
    expect(await texts('2026-12-08')).toEqual(['B', 'A', 'C']);
    const positions = (await days('2026-12-08', '2026-12-08')).todos.map((x: Todo) => x.position);
    expect(new Set(positions).size).toBe(3);
  });

  it('refuses a bad request and an unknown or deleted to-do', async () => {
    const a = await add('2026-12-08', 'A');
    expect((await move(a.id, 'tomorrow', null)).statusCode).toBe(400);
    expect((await call('POST', `/api/todos/${a.id}/move`, { day: '2026-12-08' })).statusCode).toBe(
      400,
    );
    expect((await move(a.id, '2026-12-08', 'not-an-id')).statusCode).toBe(400);
    expect((await move(randomUUID(), '2026-12-08', null)).statusCode).toBe(404);
    await call('DELETE', `/api/todos/${a.id}`);
    expect((await move(a.id, '2026-12-09', null)).statusCode).toBe(404);
  });
});

describe('deleted to-dos', () => {
  it('are kept for 30 days, then removed for good', async () => {
    const old = await add('2026-12-08', 'Old');
    await call('DELETE', `/api/todos/${old.id}`);
    t.clock.advance(29 * 24 * 60 * 60 * 1000);
    expect(purgeDeleted(t.db, t.clock.now)).toBe(0);
    t.clock.advance(2 * 24 * 60 * 60 * 1000);
    expect(purgeDeleted(t.db, t.clock.now)).toBe(1);
    expect((await call('POST', `/api/todos/${old.id}/restore`)).statusCode).toBe(404);
  });
});

describe('changes sent late, from a device that was offline', () => {
  /** A change made at `at` by the device's clock, as the client sends one. */
  const sentLate = (
    method: 'POST' | 'PATCH' | 'DELETE',
    url: string,
    at: string,
    payload?: object,
  ) =>
    t.app.inject({
      method,
      url,
      headers: { cookie, 'x-my2do-changed-at': at },
      ...(payload ? { payload } : {}),
    });

  beforeEach(() => t.clock.set('2026-12-08T12:00:00Z'));

  it('rejects stale undo and ignores a late delete after a newer restore', async () => {
    const day = '2026-12-08';
    const created = await sentLate('POST', '/api/todos', '2026-12-08T06:00:00Z', {
      day,
      text: 'Milk',
    });
    const url = '/api/todos/' + created.json().id;
    const restore = url + '/restore';
    const del = (hour: string) => sentLate('DELETE', url, '2026-12-08T' + hour + ':00:00Z');
    await del('09');
    await del('07');
    expect((await sentLate('POST', restore, '2026-12-08T07:01:00Z')).statusCode).toBe(409);
    expect((await days(day, day)).todos).toHaveLength(0);
    for (let i = 0; i < 2; i++)
      expect((await sentLate('POST', restore, '2026-12-08T11:00:00Z')).statusCode).toBe(200);
    expect((await del('10')).statusCode).toBe(200);
    expect((await days(day, day)).todos).toHaveLength(1);
  });

  it.each([true, false])(
    'handles overnight creations with morning board already opened = %s',
    async (opened) => {
      const day = '2026-12-07',
        today = '2026-12-08';
      if (opened) await days(day, today);
      const send = (text: string, at = '2026-12-07T22:00:00Z') =>
        sentLate('POST', '/api/todos', at, { text, day });
      const pending = await send('Pending');
      expect(pending.json().day).toBe(today);
      await send('Second');
      const done = await send('Done');
      await sentLate('PATCH', '/api/todos/' + done.json().id, '2026-12-07T22:50:00Z', {
        done: true,
      });
      await send('# Heading');
      await days(day, today);
      await send('Backdated', '2026-12-07T23:10:00Z');
      expect((await days(day, day)).todos.map((t: Todo) => t.text).sort()).toEqual([
        '# Heading',
        'Backdated',
        'Done',
      ]);
      expect((await days(today, today)).todos.map((t: Todo) => t.text)).toEqual([
        'Pending',
        'Second',
      ]);
    },
  );

  it('apply when nothing changed the to-do since they were made', async () => {
    const todo = await add('2026-12-08', 'Milk');
    t.clock.set('2026-12-08T15:00:00Z');
    const res = await sentLate('PATCH', `/api/todos/${todo.id}`, '2026-12-08T13:00:00Z', {
      done: true,
    });
    expect(res.json()).toMatchObject({ done: true });
  });

  it('give way to a later change from another device', async () => {
    const todo = await add('2026-12-08', 'Milk');
    // Another device changes it at 14:00; the change made offline at 13:00 arrives after.
    t.clock.set('2026-12-08T14:00:00Z');
    await call('PATCH', `/api/todos/${todo.id}`, { text: 'Oat milk' });
    t.clock.set('2026-12-08T15:00:00Z');

    const text = await sentLate('PATCH', `/api/todos/${todo.id}`, '2026-12-08T13:00:00Z', {
      text: 'Whole milk',
    });
    expect(text.statusCode).toBe(200);
    expect(text.json()).toMatchObject({ text: 'Oat milk' });

    const moved = await sentLate('POST', `/api/todos/${todo.id}/move`, '2026-12-08T13:00:00Z', {
      day: '2026-12-10',
      after: null,
    });
    expect(moved.json()).toMatchObject({ todo: { day: '2026-12-08' }, others: [] });

    // A late delete leaves the to-do, and answers with it.
    const deleted = await sentLate('DELETE', `/api/todos/${todo.id}`, '2026-12-08T13:00:00Z');
    expect(deleted.statusCode).toBe(200);
    expect(deleted.json()).toMatchObject({ id: todo.id, text: 'Oat milk' });
    expect((await days('2026-12-08', '2026-12-08')).todos).toHaveLength(1);
  });

  it('follow one another in the order they were made, however late they arrive', async () => {
    const id = randomUUID();
    t.clock.set('2026-12-08T18:00:00Z');
    await sentLate('POST', '/api/todos', '2026-12-08T13:00:00Z', {
      id,
      day: '2026-12-08',
      text: 'Bread',
    });
    await sentLate('PATCH', `/api/todos/${id}`, '2026-12-08T13:01:00Z', { text: 'Rye bread' });
    await sentLate('PATCH', `/api/todos/${id}`, '2026-12-08T13:02:00Z', { done: true });
    expect((await days('2026-12-08', '2026-12-08')).todos[0]).toMatchObject({
      text: 'Rye bread',
      done: true,
    });
  });

  it('are not beaten by what the server changes itself, such as a rollover', async () => {
    const todo = await add('2026-12-08', 'Call the bank');
    // The next morning another device loads the board, and the to-do rolls over to the 9th.
    t.clock.set('2026-12-09T08:00:00Z');
    expect((await days('2026-12-09', '2026-12-09')).todos[0]).toMatchObject({ id: todo.id });
    // It was ticked offline the evening before.
    const res = await sentLate('PATCH', `/api/todos/${todo.id}`, '2026-12-08T20:00:00Z', {
      done: true,
    });
    expect(res.json()).toMatchObject({ done: true, day: '2026-12-09' });
  });

  it('cannot win by a clock that runs fast, and need a real time', async () => {
    const todo = await add('2026-12-08', 'Milk');
    await sentLate('PATCH', `/api/todos/${todo.id}`, '2030-01-01T00:00:00Z', { text: 'Fast' });
    t.clock.set('2026-12-08T12:30:00Z');
    await call('PATCH', `/api/todos/${todo.id}`, { text: 'Later' });
    expect((await days('2026-12-08', '2026-12-08')).todos[0]).toMatchObject({ text: 'Later' });

    for (const bad of ['yesterday', '2026-13-45T00:00:00Z', ''])
      expect(
        (await sentLate('PATCH', `/api/todos/${todo.id}`, bad, { done: true })).statusCode,
        bad,
      ).toBe(400);
  });
});

describe('trash', () => {
  it('requires a session, lists newest first and restores notes and completion', async () => {
    expect((await t.app.inject({ method: 'GET', url: '/api/trash' })).statusCode).toBe(401);
    const day = '2026-12-08';
    const a = await add(day, 'Older');
    const b = await add(day, 'Newer');
    await add(day, 'Active');
    await call('PATCH', '/api/todos/' + a.id, { done: true, notes: 'Keep me' });
    await call('DELETE', '/api/todos/' + a.id);
    t.clock.advance(500);
    await call('DELETE', '/api/todos/' + b.id);
    const res = await call('GET', '/api/trash');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.json().map((x: Todo) => x.id)).toEqual([b.id, a.id]);
    expect(res.json()[0].deletedAt).toBe(t.clock.now.toISOString());
    const restored = await call('POST', '/api/todos/' + a.id + '/restore');
    expect(restored.json()).toMatchObject({
      day,
      notes: 'Keep me',
      done: true,
      position: a.position,
    });
    expect((await call('GET', '/api/trash')).json()).toHaveLength(1);
  });

  it('offers deleted list items only while their container is active', async () => {
    const tabId = (await call('POST', '/api/tabs', { name: 'Projects' })).json().id;
    const listId = (await call('POST', '/api/lists', { tabId, name: 'Plans' })).json().id;
    const item = (await call('POST', '/api/todos', { listId, text: 'Trip' })).json();
    await call('DELETE', '/api/todos/' + item.id);
    expect((await call('GET', '/api/trash')).json()[0]).toMatchObject({ listId, id: item.id });
    await call('DELETE', '/api/tabs/' + tabId);
    expect((await call('GET', '/api/trash')).json()).toEqual([]);
  });

  it('expires recurring deletions after 30 days while keeping the generation tombstone', async () => {
    const day = '2026-12-08';
    await call('POST', '/api/rules', { text: 'Daily', unit: 'day', every: 1, startDate: day });
    const { id } = (await days(day, day)).todos[0];
    t.db
      .prepare('INSERT INTO task_images (id,todo_id,full,thumb) VALUES(?,?,?,?)')
      .run(crypto.randomUUID(), id, Buffer.from('full'), Buffer.from('thumb'));
    const image = t.db.prepare('SELECT id FROM task_images WHERE todo_id=?');
    await call('DELETE', '/api/todos/' + id);
    t.clock.advance(30 * 86400000);
    expect((await call('GET', '/api/trash')).json()).toHaveLength(1);
    purgeDeleted(t.db, t.clock.now);
    expect(image.get(id)).toBeDefined();
    t.clock.advance(1);
    purgeDeleted(t.db, t.clock.now);
    expect(image.get(id)).toBeUndefined();
    expect((await call('GET', '/api/trash')).json()).toEqual([]);
    expect((await call('POST', '/api/todos/' + id + '/restore')).statusCode).toBe(404);
    expect(t.db.prepare('select id from todos where id=?').get(id)).toEqual({ id });
  });
});

it('prepends atomically and replaying the same creation keeps its position', async () => {
  const day = '2026-12-08';
  await add(day, 'Existing');
  const body = { id: randomUUID(), text: 'First', day, atTop: true };
  for (const data of [body, { ...body, id: randomUUID(), text: 'New first' }]) {
    const res = await call('POST', '/api/todos', data);
    expect(res.statusCode).toBe(201);
  }
  expect((await call('POST', '/api/todos', body)).statusCode).toBe(200);
  expect((await days(day, day)).todos.map((t: Todo) => t.text)).toEqual([
    'New first',
    'First',
    'Existing',
  ]);
  expect((await call('POST', '/api/todos', { ...body, atTop: 'true' })).statusCode).toBe(400);
});
