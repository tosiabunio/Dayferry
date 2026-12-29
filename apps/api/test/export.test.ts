import sharp from 'sharp';
import type { ExportFile, Todo } from '@dayferry/domain';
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

it('needs a session', async () => {
  expect((await t.app.inject({ method: 'GET', url: '/api/export' })).statusCode).toBe(401);
});

it('gives everything as a file to save, deleted rows included', async () => {
  const tab = (await call('POST', '/api/tabs', { name: 'Someday' })).json<{ id: string }>();
  const list = (await call('POST', '/api/lists', { tabId: tab.id, name: 'Books' })).json<{
    id: string;
  }>();
  const kept = (await call('POST', '/api/todos', { listId: list.id, text: 'Dune' })).json<Todo>();
  await call('PATCH', `/api/todos/${kept.id}`, { notes: 'The **first** one', done: true });
  const gone = (
    await call('POST', '/api/todos', { day: '2026-12-08', text: 'Old idea' })
  ).json<Todo>();
  await call('DELETE', `/api/todos/${gone.id}`);
  await call('POST', '/api/rules', {
    text: 'Water the plants',
    unit: 'week',
    every: 1,
    startDate: '2026-12-08',
    endDate: null,
  });
  await call('PATCH', '/api/settings', { theme: 'light' });

  const res = await call('GET', '/api/export');
  expect(res.statusCode).toBe(200);
  expect(res.headers['content-type']).toMatch(/^application\/json/);
  expect(res.headers['content-disposition']).toMatch(
    /^attachment; filename="dayferry-\d{4}-\d{2}-\d{2}\.json"$/,
  );
  expect(res.headers['cache-control']).toBe('no-store');

  const file = res.json<ExportFile>();
  expect(file.app).toBe('dayferry');
  expect(file.schemaVersion).toMatch(/^\d{4}_/);
  expect(file.settings.theme).toBe('light');
  expect(file.tabs).toMatchObject([{ name: 'Someday', deletedAt: null }]);
  expect(file.lists).toMatchObject([{ name: 'Books', tabId: tab.id, deletedAt: null }]);
  expect(file.rules).toMatchObject([{ text: 'Water the plants', unit: 'week', deletedAt: null }]);
  expect(file.todos.find((todo) => todo.id === kept.id)).toMatchObject({
    text: 'Dune',
    notes: 'The **first** one',
    done: true,
    listId: list.id,
    deletedAt: null,
  });
  expect(file.todos.find((todo) => todo.id === gone.id)?.deletedAt).toEqual(expect.any(String));
  // Nothing about sign-in leaves with it.
  expect(res.body).not.toMatch(/session|owner@example\.com/i);
});

const exported = async () => (await call('GET', '/api/export')).json<ExportFile>();
const preview = async (file: ExportFile, preferences = false) =>
  call('POST', '/api/import/preview', { file, preferences });
const apply = (file: ExportFile, confirmation: string, preferences = false) =>
  call('POST', '/api/import', { file, preferences, confirmation });

it('authorizes preview and import separately', async () => {
  for (const url of ['/api/import/preview', '/api/import']) {
    expect((await t.app.inject({ method: 'POST', url, payload: {} })).statusCode).toBe(401);
  }
});

async function backup() {
  const source = await startApp({ DEV_SIGN_IN: 'true' });
  try {
    const headers = { cookie: await devSignIn(source) };
    const post = async (url: string, payload: object) =>
      (await source.app.inject({ method: 'POST', url, headers, payload })).json();
    const tab = await post('/api/tabs', { name: 'Imported' });
    const list = await post('/api/lists', { name: 'Reading', tabId: tab.id });
    const task = await post('/api/todos', { listId: list.id, text: 'Book', highlight: 'purple' });
    await source.app.inject({
      method: 'PATCH',
      url: '/api/todos/' + task.id,
      headers,
      payload: { done: true, notes: 'a note' },
    });
    const gone = await post('/api/todos', { day: '2026-12-09', text: 'Deleted' });
    await source.app.inject({ method: 'DELETE', url: '/api/todos/' + gone.id, headers });
    await post('/api/rules', {
      text: 'Repeat',
      notes: 'Shared',
      highlight: 'pink',
      weekdays: [2, 3],
      unit: 'week',
      every: 1,
      startDate: '2026-12-08',
    });
    await source.app.inject({
      method: 'GET',
      url: '/api/days?from=2026-12-08&to=2026-12-09',
      headers,
    });
    const file = (
      await source.app.inject({ method: 'GET', url: '/api/export', headers })
    ).json<ExportFile>();
    file.settings.theme = 'light';
    return file;
  } finally {
    await source.close();
  }
}

it('imports previous My2do exports and re-exports them as Dayferry', async () => {
  const file = await backup();
  const payload = { file: { ...file, app: 'my2do' }, preferences: true };
  const plan = await call('POST', '/api/import/preview', payload);
  expect(plan.statusCode).toBe(200);
  const result = await call('POST', '/api/import', {
    ...payload,
    confirmation: plan.json().confirmation,
  });
  expect(result.statusCode).toBe(200);
  expect(await exported()).toEqual(file);
});

it('previews without writing, round-trips the backup, and skips existing IDs and occurrences', async () => {
  const file = await backup();
  const before = await exported();
  const plan = await preview(file, true);
  expect(plan.statusCode, plan.body).toBe(200);
  expect(plan.json()).toMatchObject({
    tabs: 1,
    lists: 1,
    rules: 1,
    todos: file.todos.length,
    skipped: 0,
    deleted: 1,
    preferences: true,
  });
  expect(await exported()).toEqual(before);
  expect((await apply(file, plan.json().confirmation, true)).statusCode).toBe(200);
  expect(await exported()).toEqual(file);
  await call('GET', '/api/days?from=2026-12-08&to=2026-12-09');
  const instance = file.todos.find((todo) => todo.ruleId)!;
  instance.id = crypto.randomUUID();
  expect((await preview(file)).json()).toMatchObject({ todos: 0, skipped: file.todos.length + 3 });
});

it('preserves local edits and preferences and rejects stale or altered confirmations', async () => {
  const file = await backup();
  const plan = (await preview(file)).json();
  expect((await apply(file, plan.confirmation, true)).statusCode).toBe(409);
  const tab = file.tabs[0]!;
  await call('POST', '/api/tabs', { id: tab.id, name: 'Local' });
  expect((await apply(file, plan.confirmation)).statusCode).toBe(409);
  expect((await exported()).todos).toHaveLength(0);
  const fresh = (await preview(file)).json();
  expect((await apply(file, fresh.confirmation)).statusCode).toBe(200);
  const result = await exported();
  expect(result.tabs[0]?.name).toBe('Local');
  expect(result.settings.theme).toBe('dark');
  expect(result.todos).toEqual(file.todos);
});

it('rejects invalid files and does not trust validation from preview', async () => {
  const file = await backup();
  const confirmation = (await preview(file)).json().confirmation;
  const task = file.todos[0]!;
  for (const invalid of [
    { ...file, schemaVersion: 'future' },
    { ...file, lists: [] },
    { ...file, tabs: [] },
    { ...file, rules: [] },
    { ...file, todos: [task, task] },
    { ...file, todos: [{ ...task, position: 'bad!' }] },
    { ...file, todos: [{ ...task, day: null, listId: null }] },
    { ...file, settings: { ...file.settings, timezone: 'Not/Here' } },
  ]) {
    expect((await preview(invalid)).statusCode).toBe(400);
    expect((await apply(invalid, confirmation)).statusCode).toBe(400);
  }
  expect((await exported()).tabs).toHaveLength(0);
});

it('rolls back earlier inserts if a later task cannot be written', async () => {
  const file = await backup();
  const before = await exported();
  const confirmation = (await preview(file, true)).json().confirmation;
  t.db.exec(
    "CREATE TRIGGER stop_import BEFORE INSERT ON todos BEGIN SELECT RAISE(ABORT,'test failure'); END",
  );
  expect((await apply(file, confirmation, true)).statusCode).toBe(500);
  expect(await exported()).toEqual(before);
});

it('accepts edits after importing a backup made on a fast clock', async () => {
  const file = await backup();
  const todo = file.todos.find((row) => row.listId)!;
  todo.updatedAt = '2099-12-01T10:00:00.000Z';
  const plan = (await preview(file)).json();
  expect((await apply(file, plan.confirmation)).statusCode).toBe(200);
  const edited = await t.app.inject({
    method: 'PATCH',
    url: '/api/todos/' + todo.id,
    headers: { cookie, 'x-my2do-changed-at': t.clock.now.toISOString() },
    payload: { text: 'New title' },
  });
  expect(edited.json().text).toBe('New title');
});

it('rechecks preference changes and only announces a committed import', async () => {
  const events: unknown[] = [];
  const file = await backup();
  const stale = (await preview(file, true)).json();
  await call('PATCH', '/api/settings', { spacing: 'l' });
  const remove = t.app.events.subscribe({ send: (event) => events.push(event), end: () => {} });
  try {
    expect((await apply(file, stale.confirmation, true)).statusCode).toBe(409);
    const plan = (await preview(file, true)).json();
    expect(events).toHaveLength(0);
    expect((await apply(file, plan.confirmation, true)).statusCode).toBe(200);
    expect(events).toEqual([
      expect.objectContaining({
        settings: true,
        lists: true,
        rules: true,
        days: expect.arrayContaining(['2026-12-09']),
      }),
    ]);
  } finally {
    remove();
  }
});

it('accepts phase 11 exports without importing or replacing access tokens', async () => {
  const file = await backup();
  file.schemaVersion = '0004_rollover_origin';
  const key = await call('POST', '/api/agents', { name: 'Local', scope: 'read', days: 30 });
  const plan = await preview(file);
  expect(plan.statusCode).toBe(200);
  expect((await apply(file, plan.json().confirmation)).statusCode).toBe(200);
  expect((await call('GET', '/api/agents')).json().tokens).toMatchObject([{ id: key.json().id }]);
});

it('restores legacy weekly rules using the start weekday', async () => {
  const file = await backup();
  file.schemaVersion = '0005_agent_access';
  const rule = file.rules[0]!;
  delete rule.notes;
  delete rule.weekdays;
  delete rule.anchorDay;
  const plan = await preview(file);
  expect((await apply(file, plan.json().confirmation)).statusCode).toBe(200);
  expect((await exported()).rules[0]).toMatchObject({ notes: '', weekdays: [], anchorDay: null });
});

it('merges day labels without replacing local labels or requiring preference import', async () => {
  const file = await backup();
  const id = crypto.randomUUID(),
    other = crypto.randomUUID();
  const label = {
    title: 'Wedding',
    date: '2026-05-01',
    kind: 'anniversary',
    yearly: true,
  } as const;
  file.settings.dayLabels = { [id]: label, [other]: label };
  await call('PATCH', '/api/settings', {
    labelChange: { id, value: { ...label, title: 'Local' } },
  });
  const plan = await preview(file);
  expect(plan.json()).toMatchObject({ labels: 1, skipped: 1 });
  expect((await apply(file, plan.json().confirmation)).statusCode).toBe(200);
  expect((await exported()).settings.dayLabels).toEqual({
    [id]: { ...label, title: 'Local' },
    [other]: label,
  });
  expect((await preview(file, true)).json()).toMatchObject({ labels: 0 });
});
it('accepts phase 13 exports without calendar settings', async () => {
  const file = await backup();
  file.schemaVersion = '0006_repeating_tasks';
  for (const key of ['dayLabels', 'swipeTasks', 'polishHolidays', 'bulletStyle'])
    Reflect.deleteProperty(file.settings, key);
  const plan = await preview(file, true);
  expect(plan.statusCode).toBe(200);
  expect((await apply(file, plan.json().confirmation, true)).statusCode).toBe(200);
  expect((await exported()).settings).toMatchObject({
    dayLabels: {},
    swipeTasks: false,
    polishHolidays: true,
    bulletStyle: 'plain',
  });
});

it('exports active tasks as spreadsheet-safe CSV with per-column positions', async () => {
  expect((await t.app.inject({ url: '/api/export.csv' })).statusCode).toBe(401);
  const tab = (await call('POST', '/api/tabs', { name: '@read' })).json();
  const list = (await call('POST', '/api/lists', { tabId: tab.id, name: 'Książki' })).json();
  const item = (
    await call('POST', '/api/todos', { listId: list.id, text: '=1+2', highlight: 'green' })
  ).json();
  await call('PATCH', '/api/todos/' + item.id, { notes: 'one, "two"\nthree', done: true });
  const day = '2026-12-08';
  const removed = (await call('POST', '/api/todos', { day, text: 'Deleted' })).json();
  await call('DELETE', '/api/todos/' + removed.id);
  for (const text of ['First', 'Second']) await call('POST', '/api/todos', { day, text });
  const response = await call('GET', '/api/export.csv');
  expect(response.headers['cache-control']).toBe('no-store');
  expect(response.headers['content-type']).toContain('text/csv');
  expect(response.headers['content-disposition']).toContain('.csv');
  expect(response.body.split('\r\n')).toEqual([
    '\uFEFF"Date","Tab","List","Position","Text","Notes","Complete","Highlight"',
    '"2026-12-08","","","1","First","","false",""',
    '"2026-12-08","","","2","Second","","false",""',
    '"","\'@read","Książki","1","\'=1+2","one, ""two""\nthree","true","green"',
    '',
  ]);
});

it('imports 1.0 backups without highlights', async () => {
  const file = await backup();
  file.schemaVersion = '0007_calendar';
  for (const row of [...file.todos, ...file.rules]) delete row.highlight;
  const plan = await preview(file);
  expect((await apply(file, plan.json().confirmation)).statusCode).toBe(200);
  const result = await exported();
  expect([...result.todos, ...result.rules].every((row) => row.highlight === null)).toBe(true);
});

it('checks image access and formats, restores JSON and protects a deleted task', async () => {
  const create = await call('POST', '/api/todos', { text: 'Photo', day: '2026-12-08' });
  const task = create.json<Todo>();
  const url = '/api/todos/' + task.id + '/images';
  const upload = (payload: Buffer) =>
    t.app.inject({
      url,
      method: 'POST',
      payload,
      headers: { cookie, 'content-type': 'image/png' },
    });
  const data = await sharp({
    create: { width: 2400, height: 1200, channels: 3, background: 'green' },
  })
    .png()
    .toBuffer();
  expect(
    (
      await t.app.inject({
        method: 'POST',
        url,
        headers: { 'content-type': 'image/png' },
        payload: data,
      })
    ).statusCode,
  ).toBe(401);
  expect((await upload(Buffer.from('<svg></svg>'))).statusCode).toBe(400);
  const res = await upload(data);
  expect(res.statusCode, res.body).toBe(201);
  const image = '/api/images/' + res.json().id;
  expect((await t.app.inject({ url: image })).statusCode).toBe(401);
  expect((await t.app.inject({ url: image, method: 'DELETE' })).statusCode).toBe(401);
  const full = await call('GET', image);
  expect(full.headers['cache-control']).toContain('no-store');
  expect(await sharp(full.rawPayload).metadata()).toMatchObject({
    format: 'webp',
    width: 1920,
    height: 960,
  });
  const mini = await call('GET', image + '?size=thumb');
  expect((await sharp(mini.rawPayload).metadata()).width).toBe(240);
  const file = await exported();
  const fresh = crypto.randomUUID();
  file.todos[0]!.id = fresh;
  const plan = await preview(file);
  expect(plan.statusCode, plan.body).toBe(200);
  expect((await apply(file, plan.json().confirmation)).statusCode).toBe(200);
  const copy = (await exported()).todos.find((row) => row.id === fresh);
  expect(copy?.images).toEqual([full.rawPayload.toString('base64')]);
  const params = {
    id: crypto.randomUUID(),
    day: '2026-12-10',
    text: 'Copy',
    notes: 'Original',
    highlight: 'yellow',
    copyImagesFrom: task.id,
  };
  const duplicate = (await call('POST', '/api/todos', params)).json();
  expect(duplicate).toMatchObject({ notes: 'Original', highlight: 'yellow', done: false });
  expect(duplicate.imageIds).toHaveLength(1);
  expect(duplicate.imageIds[0]).not.toBe(res.json().id);
  expect((await call('POST', '/api/todos', params)).json().imageIds).toEqual(duplicate.imageIds);
  file.todos[0]!.images = ['bm90IGFuIGltYWdl'];
  expect((await preview(file)).statusCode).toBe(400);
  await call('DELETE', '/api/todos/' + task.id);
  expect((await call('GET', image)).statusCode).toBe(404);
  await call('POST', '/api/todos/' + task.id + '/restore');
  expect((await call('GET', image)).statusCode).toBe(200);
  expect((await call('DELETE', image)).statusCode).toBe(204);
  expect((await call('GET', image)).statusCode).toBe(404);
});
it('refuses checklist updates if the item was replaced', async () => {
  const todo = (await call('POST', '/api/todos', { day: '2026-12-08', text: 'Book' })).json<Todo>();
  const path = '/api/todos/' + todo.id;
  await call('PATCH', path, { notes: '- [ ] new' });
  expect(
    (await call('PATCH', path, { checklist: { index: 0, text: 'old', checked: true } })).statusCode,
  ).toBe(409);
  expect((await exported()).todos[0]?.notes).toBe('- [ ] new');
});

it('preserves reset preferences on restore and accepts 1.2 backups without them', async () => {
  const file = await backup();
  const old = { ...file, schemaVersion: '0009_images' };
  expect((await preview(old)).statusCode).toBe(200);
  file.rules[0]!.resetChecks = true;
  const plan = await preview(file);
  expect((await apply(file, plan.json().confirmation)).statusCode).toBe(200);
  expect((await exported()).rules[0]?.resetChecks).toBe(true);
});

it('accepts 1.3 backups and preserves the Polish calendar preference without enabling new services', async () => {
  const file = await backup();
  file.schemaVersion = '0010_routines_and_shares';
  Reflect.deleteProperty(file.settings, 'calendars');
  file.settings.polishHolidays = false;
  const plan = await preview(file, true);
  expect(plan.statusCode).toBe(200);
  expect((await apply(file, plan.json().confirmation, true)).statusCode).toBe(200);
  expect((await exported()).settings).toMatchObject({ calendars: [], polishHolidays: false });
  expect((await call('GET', '/api/integrations')).json()).toMatchObject({
    agenda: { enabled: false },
    mailbox: null,
    subscribed: false,
  });
});
