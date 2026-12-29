import { afterEach, beforeEach, it, expect } from 'vitest';
import ICAL from 'ical.js';
import { SMTPServer } from 'smtp-server';
import type { AddressInfo } from 'node:net';
import { defaultAgenda, defaultFeed } from '@dayferry/domain';
import { devSignIn, startApp, type TestApp } from './helpers.ts';
import { buildApp } from '../src/app.ts';
import { runAgenda } from '../src/mail.ts';
import { createTodo, todosOnDays } from '../src/todos.ts';
import { exportAll } from '../src/export.ts';
import { loadConfig } from '../src/config.ts';

const secret = 'test-'.repeat(8),
  owner = 'owner@example.com';
const options = {
  DEV_SIGN_IN: 'true',
  ALLOWED_EMAIL: owner,
  MAIL_DOMAIN: 'in.example.com',
  MAIL_WEBHOOK_SECRET: secret,
  CALENDAR_FEED: 'true',
};
let t: TestApp, cookie: string;
beforeEach(async () => {
  t = await startApp(options);
  cookie = await devSignIn(t);
});
afterEach(async () => {
  await t.close();
});
const post = (payload: object, url = '/api/integrations') =>
  t.app.inject({ url, method: 'POST', payload, headers: { cookie } });
const read = () => t.app.inject({ url: '/api/integrations', headers: { cookie } });
const feed = async (value = defaultFeed) =>
  '/api/calendar/' + (await post({ action: 'feed', value, rotate: true })).json().token + '.ics';
const inbox = async () => (await post({ action: 'mailbox' })).json().settings.mailbox as string;
const day = '2026-12-08';
const incoming = (to: string, fields: object = {}, key = secret) =>
  t.app.inject({
    url: '/api/incoming',
    method: 'POST',
    headers: { 'x-dayferry-webhook': key },
    payload: {
      to,
      from: owner,
      id: 'one',
      verified: true,
      subject: 'Tickets',
      text: 'Book seats',
      ...fields,
    },
  });
it('keeps new integrations private and opt-in', async () => {
  expect((await t.app.inject({ url: '/api/integrations' })).statusCode).toBe(401);
  expect((await read()).json()).toMatchObject({
    agenda: { enabled: false },
    mailbox: null,
    subscribed: false,
  });
  expect(
    (await post({ action: 'agenda', value: { ...defaultAgenda, enabled: true } })).statusCode,
  ).toBe(404);
  expect(
    (await post({ action: 'agenda', value: { ...defaultAgenda, time: '27:00' } })).statusCode,
  ).toBe(400);
  expect(
    (await post({ action: 'feed', value: { ...defaultFeed, past: 366 }, rotate: true })).statusCode,
  ).toBe(400);
  expect(() => loadConfig({ MAIL_DOMAIN: 'example.com' })).toThrow();
  expect(() => loadConfig({ SMTP_HOST: 'example.com' })).toThrow();
  expect(loadConfig({}).calendarFeed).toBe(false);
});
it('authenticates gateway, recipient and sender, rejects malformed or oversized submissions', async () => {
  const to = await inbox();
  expect((await incoming(to, {}, 'bad')).statusCode).toBe(404);
  expect((await incoming(to, { from: 'other@example.com' })).statusCode).toBe(404);
  expect((await incoming(to, { verified: false })).statusCode).toBe(400);
  expect((await incoming(to, { text: 'x'.repeat(66000) })).statusCode).toBe(413);
  expect((await incoming(to, { multiple: true, text: 'line\n'.repeat(26) })).statusCode).toBe(400);
  await inbox();
  expect((await incoming(to)).statusCode).toBe(404);
  expect(todosOnDays(t.db, day, day)).toEqual([]);
});
it('captures only new content once, uses owner time, and revokes inboxes', async () => {
  t.clock.set('2026-12-07T23:15:00Z');
  const to = await inbox();
  expect((await incoming(to)).json().count).toBe(1);
  expect((await incoming(to)).json().count).toBe(0);
  expect(
    (
      await incoming(to, {
        id: 'two',
        reply: true,
        text: 'Milk\n\nLemons\nOn Mon, Team wrote:\n> private',
      })
    ).json().count,
  ).toBe(2);
  expect(todosOnDays(t.db, day, day).map((x) => [x.text, x.notes])).toEqual([
    ['Tickets', 'Book seats'],
    ['Milk', ''],
    ['Lemons', ''],
  ]);
  await post({ action: 'disableMailbox' });
  expect((await incoming(to, { id: 'three' })).statusCode).toBe(404);
});
it('serves valid all-day events without changing the board and rotates private links', async () => {
  const task = createTodo(
    t.db,
    { day: '2026-12-07', text: 'Tea, café; milk', notes: 'private' },
    t.clock.now,
  );
  await post({ text: 'Swim', unit: 'day', every: 1, startDate: day }, '/api/rules');
  const url = await feed({ ...defaultFeed, future: 2 });
  const token = url.split('/').pop()!.slice(0, -4);
  const to = await inbox();
  const snapshot = JSON.stringify(exportAll(t.db, t.clock.now));
  for (const s of [secret, to, token]) expect(snapshot).not.toContain(s);
  const res = await t.app.inject({ url });
  expect(res.statusCode).toBe(200);
  expect(res.headers['content-type']).toContain('text/calendar');
  expect(res.body).not.toContain('private');
  const events = new ICAL.Component(ICAL.parse(res.body))
    .getAllSubcomponents('vevent')
    .map((c) => new ICAL.Event(c));
  expect(events.filter((e) => e.summary === 'Swim')).toHaveLength(3);
  const event = events.find((e) => e.uid === task.id + '@dayferry')!;
  expect(event.summary).toBe(task.text);
  expect(event.startDate.isDate).toBe(true);
  expect(event.startDate.toString()).toBe(day);
  expect(event.endDate.toString()).toBe('2026-12-09');
  expect(JSON.stringify(exportAll(t.db, t.clock.now))).toBe(snapshot);
  const another = await feed({ ...defaultFeed, notes: true, recurring: false });
  expect((await t.app.inject({ url })).statusCode).toBe(404);
  const body = (await t.app.inject({ url: another })).body;
  expect(body).toContain('private');
  expect(body).not.toContain('Swim');
  await post({ action: 'disableFeed' });
  expect((await t.app.inject({ url: another })).statusCode).toBe(404);
});
it('delivers once across the repeated hour, including rollover, HTML and Reply-To via local SMTP', async () => {
  const messages: string[] = [];
  let reject = true;
  const server = new SMTPServer({
    disabledCommands: ['AUTH', 'STARTTLS'],
    onData(stream, _, done) {
      let raw = '';
      stream.on('data', (chunk) => {
        raw += chunk.toString();
      });
      stream.on('end', () => {
        if (reject) return done(new Error('Unavailable'));
        messages.push(raw);
        done();
      });
    },
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = (server.server.address() as AddressInfo).port;
    await t.close();
    t = await startApp({
      ...options,
      SMTP_HOST: '127.0.0.1',
      SMTP_PORT: String(port),
      SMTP_FROM: 'hello@example.com',
      PUBLIC_URL: 'https://example.com',
    });
    cookie = await devSignIn(t);
    const to = await inbox();
    const a = {
      ...defaultAgenda,
      enabled: true,
      time: '02:10',
      language: 'pl' as const,
      weekdays: [0],
    };
    expect((await post({ action: 'agenda', value: a })).statusCode).toBe(200);
    const tick = () => runAgenda(t.app, a, to);
    t.clock.set('2026-10-25T00:05:00Z');
    createTodo(t.db, { day: '2026-10-24', text: 'Bread <b>', notes: 'private' }, t.clock.now);
    await tick();
    expect(t.db.prepare('select * from agenda_runs').all()).toHaveLength(0);
    t.clock.advance(300000);
    await tick();
    expect((await read()).json().lastError).toBeTruthy();
    reject = false;
    await tick();
    expect(messages).toHaveLength(0);
    t.clock.advance(300000);
    await Promise.all([tick(), tick()]);
    t.clock.advance(3600000);
    await tick();
    const restarted = await buildApp(t.app.ctx);
    await restarted.ready();
    await restarted.close();
    expect(messages).toHaveLength(1);
    const raw = messages[0]!.replace(/=\r\n/g, '');
    expect(raw).toContain('Plan dnia');
    expect(raw).toContain('text/plain');
    expect(raw).toContain('text/html');
    expect(raw).toContain('Bread &lt;b&gt;');
    expect(raw).toContain(to);
    expect(raw).not.toContain('private');
    expect((await read()).json().lastError).toBeNull();
    expect(todosOnDays(t.db, '2026-10-25', '2026-10-25')).toHaveLength(1);
  } finally {
    server.close();
  }
});

it('denies access to integrations even with a write-capable MCP token', async () => {
  const token = (await post({ name: 'Writer', scope: 'write', days: 7 }, '/api/agents')).json()
    .token;
  const headers = { authorization: 'Bearer ' + token };
  expect((await t.app.inject({ url: '/api/integrations', headers })).statusCode).toBe(403);
  expect(
    (
      await t.app.inject({
        url: '/api/integrations',
        headers,
        method: 'POST',
        payload: { action: 'mailbox' },
      })
    ).statusCode,
  ).toBe(403);
  expect((await read()).json().mailbox).toBeNull();
});

it('preserves the published UID when a recurring task moves and never republishes skipped tasks', async () => {
  await post({ text: 'Swim', unit: 'day', every: 1, startDate: day }, '/api/rules');
  const url = await feed({ ...defaultFeed, future: 2 });
  const events = async () =>
    new ICAL.Component(ICAL.parse((await t.app.inject({ url })).body))
      .getAllSubcomponents('vevent')
      .map((c) => new ICAL.Event(c));
  const before = await events();
  const id = before.find((e) => e.startDate.toString() === day)!.uid;
  await t.app.inject({ url: '/api/days?from=' + day + '&to=2026-12-10', headers: { cookie } });
  const [first, second] = todosOnDays(t.db, day, '2026-12-10');
  expect(
    (await post({ day: '2026-12-10', after: null }, '/api/todos/' + first!.id + '/move'))
      .statusCode,
  ).toBe(200);
  await t.app.inject({ url: '/api/todos/' + second!.id, method: 'DELETE', headers: { cookie } });
  const after = await events();
  expect(after).toHaveLength(2);
  expect(after.find((e) => e.uid === id)!.startDate.toString()).toBe('2026-12-10');
});

it('retains the calendar URL for filter edits and keeps notes, labels and done tasks opt-in', async () => {
  const t1 = createTodo(t.db, { day, text: 'Done' }, t.clock.now);
  await t.app.inject({
    method: 'PATCH',
    url: '/api/todos/' + t1.id,
    headers: { cookie },
    payload: { done: true },
  });
  await t.app.inject({
    method: 'PATCH',
    url: '/api/settings',
    headers: { cookie },
    payload: {
      dayLabels: {
        [crypto.randomUUID()]: { date: day, title: 'Party', yearly: true, kind: 'birthday' },
      },
    },
  });
  const url = await feed();
  const get = async () => (await t.app.inject({ url })).body;
  expect(await get()).not.toMatch(/Done|Party/);
  const result = await post({
    action: 'feed',
    rotate: false,
    value: { ...defaultFeed, labels: true, completed: true },
  });
  expect(result.json().token).toBeNull();
  expect(await get()).toContain('Done');
  expect(await get()).toContain('Party');
});

it('applies the public request budget before inspecting the mailbox', async () => {
  const to = await inbox();
  // Development sign-in has already consumed one of the twelve costly requests.
  for (let n = 0; n < 11; n++) expect((await incoming(to, {}, 'incorrect')).statusCode).toBe(404);
  expect((await incoming(to)).statusCode).toBe(429);
  expect(todosOnDays(t.db, day, day)).toEqual([]);
});
it('limits new messages, without counting duplicate retries', async () => {
  await t.close();
  t = await startApp({ ...options, RATE_LIMIT_PER_MINUTE: '0' });
  cookie = await devSignIn(t);
  const to = await inbox();
  for (let n = 0; n < 30; n++) expect((await incoming(to, { id: String(n) })).json().count).toBe(1);
  expect((await incoming(to, { id: '0' })).json().count).toBe(0);
  expect((await incoming(to)).statusCode).toBe(429);
  t.clock.advance(3600001);
  expect((await incoming(to)).json().count).toBe(1);
});
