import type { ChangeEvent, DaysResponse, Rule, Todo } from '@dayferry/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { purgeDeleted } from '../src/todos.ts';
import { devSignIn, startApp, type TestApp } from './helpers.ts';

let t: TestApp;
let cookie: string;

// The clock starts at 2026-12-08, a Tuesday, ten in the morning in Warsaw.
beforeEach(async () => {
  t = await startApp({ DEV_SIGN_IN: 'true' });
  cookie = await devSignIn(t);
});
afterEach(async () => {
  await t.close();
});

const call = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) =>
  t.app.inject({ method, url, headers: { cookie }, ...(payload ? { payload } : {}) });

async function addRule(body: object): Promise<Rule> {
  const res = await call('POST', '/api/rules', body);
  expect(res.statusCode, res.body).toBe(201);
  return res.json();
}

async function days(from: string, to: string): Promise<DaysResponse> {
  const res = await call('GET', `/api/days?from=${from}&to=${to}`);
  expect(res.statusCode, res.body).toBe(200);
  return res.json();
}

/** The to-dos of a rule in a response, by the day they are on. */
const instances = (res: DaysResponse, rule: Rule) =>
  res.todos.filter((todo) => todo.ruleId === rule.id);
const daysOf = (todos: Todo[]) => todos.map((todo) => todo.day);
const on = (res: DaysResponse, day: string) => res.todos.filter((todo) => todo.day === day);

const daily = { text: 'Water the plants', unit: 'day', every: 1, startDate: '2026-12-08' };

it('needs a session', async () => {
  const res = await t.app.inject({ method: 'GET', url: '/api/rules' });
  expect(res.statusCode).toBe(401);
});

describe('making the to-dos of a rule', () => {
  it('makes one on each date in the days asked for, none before today', async () => {
    const rule = await addRule({ ...daily, startDate: '2026-12-01' });
    expect(rule).toMatchObject({ ...daily, startDate: '2026-12-01', endDate: null });
    expect((await call('GET', '/api/rules')).json()).toEqual([rule]);

    const res = await days('2026-12-01', '2026-12-12');
    const made = instances(res, rule);
    expect(daysOf(made)).toEqual([
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
      '2026-12-12',
    ]);
    expect(made[0]).toMatchObject({ text: daily.text, occurrence: '2026-12-08', done: false });
  });

  it('gives a monthly rule on the 31st the right dates all year', async () => {
    const rule = await addRule({ ...daily, unit: 'month', startDate: '2027-01-31' });
    const made: Todo[] = [];
    for (const [from, to] of [
      ['2027-01-01', '2027-03-31'],
      ['2027-04-01', '2027-06-30'],
      ['2027-07-01', '2027-09-30'],
      ['2027-10-01', '2027-12-31'],
    ] as const)
      made.push(...instances(await days(from, to), rule));
    expect(daysOf(made)).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
      '2027-05-31',
      '2027-06-30',
      '2027-07-31',
      '2027-08-31',
      '2027-09-30',
      '2027-10-31',
      '2027-11-30',
      '2027-12-31',
    ]);
  });

  it('does not bring back a deleted one', async () => {
    const rule = await addRule(daily);
    const first = await days('2026-12-08', '2026-12-10');
    const gone = instances(first, rule).find((todo) => todo.day === '2026-12-09')!;
    expect((await call('DELETE', `/api/todos/${gone.id}`)).statusCode).toBe(204);

    const again = await days('2026-12-08', '2026-12-20');
    expect(daysOf(instances(again, rule))).not.toContain('2026-12-09');
    expect(instances(again, rule)).toHaveLength(12);
  });

  it('makes no second copy, even for two loads at once', async () => {
    const rule = await addRule(daily);
    const [a, b] = await Promise.all([
      days('2026-12-08', '2026-12-12'),
      days('2026-12-08', '2026-12-14'),
    ]);
    expect(instances(a, rule)).toHaveLength(5);
    expect(instances(b, rule)).toHaveLength(7);
    expect(instances(await days('2026-12-08', '2026-12-14'), rule)).toHaveLength(7);
  });

  it('fills in a new rule at once as far as the days already loaded', async () => {
    await days('2026-12-08', '2026-12-14');
    const rule = await addRule({ ...daily, unit: 'week', startDate: '2026-12-10' });
    // The days were loaded before, so nothing more is made now: the rule made its own.
    expect(daysOf(instances(await days('2026-12-08', '2026-12-14'), rule))).toEqual(['2026-12-10']);
  });

  it('puts each at the end of its day', async () => {
    const res = await call('POST', '/api/todos', { day: '2026-12-09', text: 'Already there' });
    expect(res.statusCode).toBe(201);
    await addRule(daily);
    expect(on(await days('2026-12-09', '2026-12-09'), '2026-12-09').map((t) => t.text)).toEqual([
      'Already there',
      daily.text,
    ]);
  });

  it('stops at the end date', async () => {
    const rule = await addRule({ ...daily, endDate: '2026-12-10' });
    expect(daysOf(instances(await days('2026-12-08', '2026-12-20'), rule))).toEqual([
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
    ]);
  });

  it('does not go more than two years ahead', async () => {
    const rule = await addRule(daily);
    expect(instances(await days('2029-01-01', '2029-01-05'), rule)).toEqual([]);
    expect(daysOf(instances(await days('2028-12-06', '2028-12-10'), rule))).toEqual([
      '2028-12-06',
      '2028-12-07',
      '2028-12-08',
    ]);
  });

  it('rolls an unfinished one over, and the next still comes on its own date', async () => {
    const rule = await addRule(daily);
    await days('2026-12-08', '2026-12-10');
    t.clock.set('2026-12-09T09:00:00Z');
    const today = on(await days('2026-12-09', '2026-12-09'), '2026-12-09');
    expect(today.map((todo) => [todo.ruleId, todo.occurrence])).toEqual([
      [rule.id, '2026-12-08'],
      [rule.id, '2026-12-09'],
    ]);
  });
});

describe('changing a rule', () => {
  /** A daily rule with to-dos up to the 14th, some of them changed by hand. */
  async function setUp() {
    const rule = await addRule(daily);
    const made = instances(await days('2026-12-08', '2026-12-14'), rule);
    const of = (day: string) => made.find((todo) => todo.occurrence === day)!;
    await call('PATCH', `/api/todos/${of('2026-12-09').id}`, { done: true });
    await call('PATCH', `/api/todos/${of('2026-12-10').id}`, { text: 'Water the cactus' });
    await call('POST', `/api/todos/${of('2026-12-11').id}/move`, {
      day: '2026-12-13',
      after: null,
    });
    await call('DELETE', `/api/todos/${of('2026-12-12').id}`);
    return rule;
  }

  /** What each to-do of the rule says, by the date it stands for. */
  async function texts(rule: Rule, to = '2026-12-14'): Promise<Record<string, string>> {
    const res = await days('2026-12-08', to);
    return Object.fromEntries(instances(res, rule).map((todo) => [todo.occurrence, todo.text]));
  }

  it('changes the text of the to-dos still as it made them, and leaves the others', async () => {
    const rule = await setUp();
    const res = await call('PATCH', `/api/rules/${rule.id}`, { text: 'Water the garden' });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toMatchObject({ text: 'Water the garden' });
    expect(await texts(rule)).toEqual({
      '2026-12-08': 'Water the garden',
      '2026-12-09': 'Water the plants', // done
      '2026-12-10': 'Water the cactus', // edited
      '2026-12-11': 'Water the plants', // moved to the 13th
      '2026-12-13': 'Water the garden',
      '2026-12-14': 'Water the garden',
    });
  });

  it('moves the untouched to-dos to the new dates', async () => {
    const rule = await setUp();
    await call('PATCH', `/api/rules/${rule.id}`, { unit: 'week', startDate: '2026-12-10' });
    expect(Object.keys(await texts(rule, '2026-12-31')).sort()).toEqual([
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
      '2026-12-17',
      '2026-12-24',
      '2026-12-31',
    ]);
  });

  it('leaves the to-dos of days gone by as they are', async () => {
    const rule = await addRule(daily);
    await days('2026-12-08', '2026-12-10');
    t.clock.set('2026-12-10T09:00:00Z');
    await call('PATCH', `/api/rules/${rule.id}`, { text: 'Water the garden' });
    const res = await days('2026-12-10', '2026-12-10');
    expect(instances(res, rule).map((todo) => [todo.occurrence, todo.text])).toEqual([
      ['2026-12-08', 'Water the plants'],
      ['2026-12-09', 'Water the plants'],
      ['2026-12-10', 'Water the garden'],
    ]);
  });

  it('refuses what is not a rule', async () => {
    const bad = [
      { ...daily, endDate: '2026-12-07' },
      { ...daily, unit: 'fortnight' },
      { ...daily, every: 0 },
      { ...daily, every: 1.5 },
      { ...daily, startDate: '2026-02-30' },
      { ...daily, text: '   ' },
    ];
    for (const body of bad) expect((await call('POST', '/api/rules', body)).statusCode).toBe(400);

    const rule = await addRule(daily);
    expect((await call('PATCH', `/api/rules/${rule.id}`, {})).statusCode).toBe(400);
    expect(
      (await call('PATCH', `/api/rules/${rule.id}`, { endDate: '2026-12-01' })).statusCode,
    ).toBe(400);
    const missing = '00000000-0000-4000-8000-000000000000';
    expect((await call('PATCH', `/api/rules/${missing}`, { every: 2 })).statusCode).toBe(404);
    // Sent again, the request gets the rule as it is.
    const again = await call('POST', '/api/rules', { ...daily, id: rule.id, text: 'Other' });
    expect(again.statusCode).toBe(200);
    expect(again.json()).toMatchObject({ id: rule.id, text: rule.text });
  });
});

describe('deleting a rule', () => {
  it('takes its untouched to-dos from today on, and leaves the rest as ordinary to-dos', async () => {
    const rule = await addRule(daily);
    const made = instances(await days('2026-12-08', '2026-12-12'), rule);
    const edited = made[2]!;
    await call('PATCH', `/api/todos/${edited.id}`, { text: 'Water the cactus' });

    expect((await call('DELETE', `/api/rules/${rule.id}`)).statusCode).toBe(204);
    expect((await call('GET', '/api/rules')).json()).toEqual([]);
    const res = await days('2026-12-08', '2026-12-20');
    expect(res.todos).toEqual([
      expect.objectContaining({ id: edited.id, ruleId: null, occurrence: null }),
    ]);
    expect((await call('DELETE', `/api/rules/${rule.id}`)).statusCode).toBe(404);
  });

  it('is purged a month later, once nothing refers to it', async () => {
    const rule = await addRule(daily);
    await call('DELETE', `/api/rules/${rule.id}`);
    t.clock.advance(31 * 24 * 60 * 60 * 1000);
    purgeDeleted(t.db, t.clock.now);
    expect(t.db.prepare('SELECT id FROM recurring_rules').all()).toEqual([]);
  });
});

it('tells the other tabs what changed', async () => {
  const events: ChangeEvent[] = [];
  t.app.events.subscribe({ send: (e) => events.push(e), end: () => {} });
  await days('2026-12-08', '2026-12-09');
  const rule = await addRule(daily);
  expect(events.at(-1)).toEqual({
    days: ['2026-12-08', '2026-12-09'],
    lists: false,
    rules: true,
    settings: false,
    source: null,
  });
  await days('2026-12-08', '2026-12-10');
  expect(events.at(-1)).toMatchObject({ days: ['2026-12-10'], rules: false });
  await call('PATCH', `/api/rules/${rule.id}`, { text: 'Water the garden' });
  expect(events.at(-1)).toMatchObject({
    days: ['2026-12-08', '2026-12-09', '2026-12-10'],
    rules: true,
  });
});

it('converts an existing task exactly once and shares notes with new occurrences', async () => {
  const source = (
    await call('POST', '/api/todos', { day: daily.startDate, text: 'Read' })
  ).json<Todo>();
  await call('PATCH', '/api/todos/' + source.id, { notes: 'Chapter 1' });
  const input = {
    ...daily,
    id: crypto.randomUUID(),
    unit: 'week',
    weekdays: [1, 3, 5],
    text: 'Read',
    sourceTodoId: source.id,
  };
  const rule = await addRule(input);
  expect((await call('POST', '/api/rules', input)).statusCode).toBe(200);
  expect((await call('POST', '/api/rules', { ...input, id: crypto.randomUUID() })).statusCode).toBe(
    409,
  );
  const todos = instances(await days(daily.startDate, '2026-12-14'), rule);
  expect(daysOf(todos)).toEqual(['2026-12-09', '2026-12-11', '2026-12-14']);
  expect(todos[0]?.id).toBe(source.id);
  expect(todos.map((t) => t.notes)).toEqual(Array(3).fill('Chapter 1'));
});

it('splits once and carries edits, completion and deletion markers into the new series', async () => {
  const rule = await addRule({ ...daily, notes: 'Original' });
  const read = () => days(daily.startDate, '2026-12-13');
  const before = instances(await read(), rule);
  await call('PATCH', '/api/todos/' + before[2]!.id, { notes: 'Mine' });
  await call('PATCH', '/api/todos/' + before[3]!.id, { done: true });
  await call('DELETE', '/api/todos/' + before[4]!.id);
  const change = {
    scope: 'future',
    fromOccurrence: '2026-12-09',
    splitId: crypto.randomUUID(),
    notes: 'New',
  };
  const url = '/api/rules/' + rule.id;
  expect((await call('PATCH', url, { ...change, endDate: '2026-12-08' })).statusCode).toBe(400);
  expect((await call('GET', '/api/rules')).json()).toEqual([rule]);
  const tail = (await call('PATCH', url, change)).json<Rule>();
  expect(tail).toMatchObject({
    id: change.splitId,
    startDate: change.fromOccurrence,
    notes: 'New',
  });
  expect((await call('PATCH', url, change)).json()).toEqual(tail);
  const after = await read();
  expect(instances(after, rule)).toMatchObject([{ notes: 'Original' }]);
  expect(instances(after, tail)).toMatchObject([
    { notes: 'New' },
    { notes: 'Mine' },
    { notes: 'Original', done: true },
    { day: '2026-12-13', notes: 'New' },
  ]);
  expect((await call('GET', '/api/rules')).json()).toContainEqual({
    ...rule,
    endDate: daily.startDate,
  });
});

it.each([[1, 1], [7], [-1], [1.5], [3]])(
  'rejects invalid or empty schedules %j',
  async (...weekdays) => {
    const res = await call('POST', '/api/rules', {
      ...daily,
      unit: 'week',
      weekdays,
      endDate: daily.startDate,
    });
    expect(res.statusCode).toBe(400);
    expect((await call('GET', '/api/rules')).json()).toEqual([]);
  },
);

it('includes earlier untouched tasks only when all is selected', async () => {
  const rule = await addRule(daily);
  const [first] = instances(await days(daily.startDate, '2026-12-10'), rule);
  t.clock.set('2026-12-09T09:00:00Z');
  const res = await call('PATCH', '/api/rules/' + rule.id, { scope: 'all', notes: 'Everywhere' });
  expect(res.statusCode).toBe(200);
  expect(t.db.prepare('select notes from todos where id=?').get(first!.id)).toEqual({
    notes: 'Everywhere',
  });
});

it('rejects stale offline conversion without losing newer notes', async () => {
  const source = (
    await call('POST', '/api/todos', { text: 'Old', day: daily.startDate })
  ).json<Todo>();
  await call('PATCH', '/api/todos/' + source.id, { notes: 'Keep' });
  const res = await t.app.inject({
    method: 'POST',
    url: '/api/rules',
    headers: { cookie, 'x-my2do-changed-at': '2026-12-07T10:00:00Z' },
    payload: { ...daily, sourceTodoId: source.id, notes: '' },
  });
  expect(res.statusCode).toBe(409);
  expect((await days(daily.startDate, daily.startDate)).todos).toMatchObject([
    { notes: 'Keep', ruleId: null },
  ]);
});

it('keeps the original month-end anchor when splitting on a shorter month', async () => {
  const rule = await addRule({ ...daily, unit: 'month', startDate: '2027-01-31' });
  const change = {
    scope: 'future',
    fromOccurrence: '2027-02-28',
    splitId: crypto.randomUUID(),
    notes: 'Month end',
  };
  const result = await call('PATCH', '/api/rules/' + rule.id, change);
  expect(result.statusCode).toBe(200);
  const tail = result.json<Rule>();
  expect(tail.anchorDay).toBe(31);
  expect(daysOf(instances(await days('2027-02-01', '2027-04-30'), tail))).toEqual([
    '2027-02-28',
    '2027-03-31',
    '2027-04-30',
  ]);
});

it('converts an undated task and notifies the old list and the new day', async () => {
  const tab = (await call('POST', '/api/tabs', { name: 'Books' })).json();
  const list = (await call('POST', '/api/lists', { tabId: tab.id, name: 'Read' })).json();
  const task = (await call('POST', '/api/todos', { listId: list.id, text: 'Read' })).json<Todo>();
  const events: ChangeEvent[] = [];
  t.app.events.subscribe({ send: (e) => events.push(e), end: () => {} });
  const rule = await addRule({ ...daily, text: 'Read', sourceTodoId: task.id });
  expect(events.at(-1)).toMatchObject({ days: [daily.startDate], lists: true, rules: true });
  expect((await call('GET', '/api/lists')).json().todos).toEqual([]);
  expect(instances(await days(daily.startDate, daily.startDate), rule)).toMatchObject([
    { id: task.id, listId: null },
  ]);
});

it('propagates highlights to untouched and new occurrences, keeping individual overrides', async () => {
  const rule = await addRule({ ...daily, highlight: 'yellow' });
  const read = async (to: string) => instances(await days(daily.startDate, to), rule);
  const initial = await read('2026-12-09');
  expect(initial.map((t) => t.highlight)).toEqual(['yellow', 'yellow']);
  const url = '/api/todos/' + initial[0]!.id;
  expect((await call('PATCH', url, { highlight: 'cyan' })).statusCode).toBe(400);
  await call('PATCH', url, { highlight: 'blue' });
  await call('PATCH', '/api/rules/' + rule.id, { highlight: 'orange', scope: 'all' });
  expect((await read('2026-12-10')).map((t) => t.highlight)).toEqual(['blue', 'orange', 'orange']);
  await call('PATCH', '/api/rules/' + rule.id, { highlight: null, scope: 'all' });
  expect((await read('2026-12-11')).map((t) => t.highlight)).toEqual(['blue', null, null, null]);
});

it('resets generated checks without erasing template, past completions or exceptions', async () => {
  const rule = await addRule({ ...daily, notes: '- [x] Walk' });
  const range = () => days('2026-12-08', '2026-12-11');
  const [first, second, third] = instances(await range(), rule);
  await call('PATCH', '/api/todos/' + first!.id, { done: true, notes: 'Walked' });
  await call('PATCH', '/api/todos/' + second!.id, { notes: 'Rest day' });
  const res = await call('PATCH', '/api/rules/' + rule.id, { resetChecks: true });
  expect(res.json()).toMatchObject({ notes: '- [x] Walk', resetChecks: true });
  expect(instances(await range(), rule).map((t) => t.notes)).toEqual([
    'Walked',
    'Rest day',
    '- [ ] Walk',
    '- [ ] Walk',
  ]);
  expect((await call('GET', '/api/todos/' + third!.id + '/previous')).json().previous.notes).toBe(
    'Rest day',
  );
  await call('PATCH', '/api/rules/' + rule.id, { notes: '- [x] Run' });
  expect(instances(await range(), rule).at(-1)?.notes).toBe('- [ ] Run');
});
it('rejects stale notes from an offline browser or indexed edit and accepts exact replay', async () => {
  const rule = await addRule({ ...daily, notes: '- [ ] A' });
  const url = '/api/todos/' + instances(await days(daily.startDate, daily.startDate), rule)[0]!.id;
  const patch = { expectedNotes: rule.notes, notes: '- [ ] B' };
  for (let i = 0; i < 2; i++) expect((await call('PATCH', url, patch)).statusCode).toBe(200);
  expect((await call('PATCH', url, { ...patch, notes: '- [x] A' })).statusCode).toBe(409);
  expect(
    (
      await call('PATCH', url, {
        expectedNotes: rule.notes,
        itemEdit: { action: 'delete', index: 0 },
      })
    ).statusCode,
  ).toBe(409);
  expect(
    (
      await call('PATCH', url, {
        expectedNotes: patch.notes,
        itemEdit: { action: 'rename', index: 0, value: 'C' },
      })
    ).json().notes,
  ).toBe('- [ ] C');
});
