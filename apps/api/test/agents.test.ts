import { hashToken } from '../src/auth.ts';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import type { AgentOverview, AgentScope } from '@dayferry/domain';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { resolve } from 'node:path';
import { beforeEach, afterEach, it, expect } from 'vitest';
import { agentTools } from '../src/agentTools.ts';
import { startApp, devSignIn, type TestApp } from './helpers.ts';

let t: TestApp;
let cookie: string;
beforeEach(async () => {
  t = await startApp({ DEV_SIGN_IN: 'true' });
  cookie = await devSignIn(t);
});
afterEach(async () => {
  await t.close();
});

async function issue(scope: AgentScope = 'read') {
  const res = await t.app.inject({
    method: 'POST',
    url: '/api/agents',
    headers: { cookie },
    payload: { name: 'MCP', scope, days: 7 },
  });
  expect(res.statusCode).toBe(201);
  expect(res.headers['cache-control']).toBe('no-store');
  return res.json<{ id: string; token: string }>();
}
const overview = async () =>
  (await t.app.inject({ url: '/api/agents', headers: { cookie } })).json<AgentOverview>();
const revoke = (id: string) =>
  t.app.inject({ url: '/api/agents/' + id, method: 'DELETE', headers: { cookie } });
const auth = (token: string) => ({ authorization: 'Bearer ' + token });

it('limits token management to owner sessions and validates name, scope and lifetime', async () => {
  for (const method of ['GET', 'POST', 'DELETE'] as const) {
    const res = await t.app.inject({
      method,
      url: method === 'DELETE' ? '/api/agents/' + crypto.randomUUID() : '/api/agents',
    });
    expect(res.statusCode).toBe(401);
  }
  for (const change of [
    { name: ' ' },
    { scope: 'admin' },
    { days: 0 },
    { days: 366 },
    { days: 2.5 },
    { extra: 1 },
  ]) {
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/agents',
      headers: { cookie },
      payload: { name: 'MCP', scope: 'read', days: 7, ...change },
    });
    expect(res.statusCode).toBe(400);
  }
  expect((await overview()).tokens).toEqual([]);
});

it('shows a secret only at issuance, checks expiry and clears the hash on revocation', async () => {
  const { token, id } = await issue();
  const second = await issue();
  expect(token).not.toBe(second.token);
  const stored = t.db.prepare('SELECT * FROM agent_tokens').all();
  expect(JSON.stringify(stored)).not.toContain(token);
  expect(JSON.stringify(await overview())).not.toContain(token);
  const file = await t.app.inject({ url: '/api/export', headers: { cookie } });
  expect(file.body).not.toContain(id);
  expect(file.body).not.toContain(token);
  const access = async (key: string) =>
    (await t.app.inject({ url: '/api/agent/access', headers: auth(key) })).statusCode;
  expect(await access(token)).toBe(200);
  expect(await access(token + 'x')).toBe(401);
  expect((await revoke(id)).statusCode).toBe(204);
  expect((await revoke(id)).statusCode).toBe(204);
  expect(t.db.prepare('SELECT token_hash FROM agent_tokens WHERE id=?').get(id)).toEqual({
    token_hash: null,
  });
  expect(await access(token)).toBe(401);
  expect(await access(second.token)).toBe(200);
  t.clock.set('2026-12-15T10:00:00.000Z');
  expect(await access(second.token)).toBe(401);
});

it('rejects all write operations for read tokens even alongside a session cookie', async () => {
  const headers = { cookie, ...auth((await issue()).token) };
  for (const tool of agentTools.filter((tool) => tool.method !== 'GET')) {
    const res = await t.app.inject({
      method: tool.method,
      url: tool.path.replace(':id', crypto.randomUUID()),
      headers,
    });
    expect(res.statusCode, tool.name).toBe(403);
  }
  expect((await overview()).history.every((h) => h.status === 403)).toBe(true);
});

it('never grants write tokens account, backup, token or settings access', async () => {
  const headers = auth((await issue('write')).token);
  for (const url of ['/api/agents', '/api/settings', '/api/export', '/api/events', '/api/days']) {
    expect((await t.app.inject({ headers, url })).statusCode, url).toBe(403);
  }
  for (const url of ['/api/agents', '/api/import', '/api/import/preview']) {
    expect(
      (await t.app.inject({ method: 'POST', headers, url, payload: {} })).statusCode,
      url,
    ).toBe(403);
  }
  expect(
    (await t.app.inject({ method: 'DELETE', headers, url: '/api/agents/' + crypto.randomUUID() }))
      .statusCode,
  ).toBe(403);
});

it('keeps calendar reads side-effect free, validates ranges and omits payloads from activity', async () => {
  const { id, token } = await issue('write');
  const headers = auth(token);
  const text = 'private task';
  const res = await t.app.inject({
    method: 'POST',
    url: '/api/todos',
    headers,
    payload: { day: '2026-12-07', text },
  });
  expect(res.statusCode).toBe(201);
  const task = res.json().id;
  const read = await t.app.inject({ url: '/api/agent/calendar?from=2026-12-07', headers });
  expect(read.json()).toMatchObject({
    today: '2026-12-08',
    todos: [{ id: task, day: '2026-12-07' }],
  });
  expect(t.db.prepare('SELECT last_rollover FROM settings').get()).toEqual({ last_rollover: null });
  expect(
    (await t.app.inject({ url: '/api/agent/calendar?from=2026-01-01&to=2026-12-31', headers }))
      .statusCode,
  ).toBe(400);
  await t.app.inject({
    method: 'PATCH',
    url: '/api/todos/' + task,
    headers,
    payload: { notes: 'private note' },
  });
  await t.app.inject({ url: '/api/search?q=confidential', headers });
  const { history } = await overview();
  expect(history).toHaveLength(5);
  expect(history[1]).toMatchObject({
    operation: 'edit_task',
    status: 200,
    target: task,
    tokenId: id,
  });
  expect(history[2]?.status).toBe(400);
  expect(JSON.stringify(history)).not.toMatch(/private|confidential|dayferry_|my2do_/);
});

async function connect(token: string, legacy = false) {
  const url = await t.app.listen({ host: '127.0.0.1', port: 0 });
  const client = new Client({ name: 'dayferry-test', version: '1' });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [resolve(import.meta.dirname, '../../../scripts/mcp.ts')],
    env: legacy
      ? { MY2DO_TOKEN: token, MY2DO_URL: url }
      : { DAYFERRY_TOKEN: token, DAYFERRY_URL: url },
  });
  await client.connect(transport);
  return client;
}

it('keeps existing My2do tokens and MCP configurations working', async () => {
  const key = await issue();
  expect(key.token).toMatch(/^dayferry_/);
  const old = key.token.replace(/^dayferry_/, 'my2do_');
  t.db.prepare('UPDATE agent_tokens SET token_hash=? WHERE id=?').run(hashToken(old), key.id);
  const client = await connect(old, true);
  try {
    expect(client.getServerVersion()?.name).toBe('dayferry');
    expect((await client.listTools()).tools.length).toBeGreaterThan(0);
  } finally {
    await client.close();
  }
});

it('exposes only read tools over MCP and rechecks authorization on every call', async () => {
  const key = await issue();
  const client = await connect(key.token);
  try {
    const catalog = await client.listTools();
    const structured = await client.callTool({
      name: 'preview_rule',
      arguments: { unit: 'week', weekdays: [1, 3], startDate: '2026-12-08', endDate: '2026-12-14' },
    });
    expect(structured.structuredContent).toMatchObject({
      data: { dates: ['2026-12-09', '2026-12-14'] },
    });
    const invalid = await client.callTool({
      name: 'preview_rule',
      arguments: { unit: 'week', weekdays: [1, 1], startDate: '2026-12-08' },
    });
    expect(invalid.isError).toBe(true);
    expect(catalog.tools.map((tool) => tool.name)).toEqual([
      'preview_rule',
      'calendar',
      'search_tasks',
      'list_boards',
      'list_rules',
      'list_trash',
    ]);
    expect(
      (await client.callTool({ name: 'calendar', arguments: {} })).structuredContent,
    ).toMatchObject({ data: { today: '2026-12-08' } });
    await revoke(key.id);
    const denied = await client.callTool({ name: 'calendar', arguments: {} });
    expect(denied.isError).toBe(true);
    expect(JSON.stringify(denied)).not.toContain(key.token);
  } finally {
    await client.close();
  }
});

it('runs the SDK client against the real stdio server for lists, tasks, calendar and rules', async () => {
  const client = await connect((await issue('write')).token);
  try {
    const call = async (name: string, args: Record<string, unknown> = {}) => {
      const result = await client.callTool({ name, arguments: args });
      expect(result.isError, JSON.stringify(result.content)).not.toBe(true);
      return JSON.parse((result.content as { text: string }[])[0]!.text);
    };
    expect((await client.listTools()).tools).toHaveLength(agentTools.length + 1);
    const preview = await call('preview_rule', {
      phrase: 'Spacer w weekendy',
      startDate: '2026-12-08',
    });
    expect(preview.dates.slice(0, 2)).toEqual(['2026-12-12', '2026-12-13']);
    expect(await call('list_rules')).toEqual([]);
    const task = await call('create_task', { text: 'Spacer', day: '2026-12-08' });
    const made = await call('create_rule', {
      ...preview.rule,
      sourceTodoId: task.id,
      notes: 'Park',
      highlight: 'blue',
    });
    expect(made.highlight).toBe('blue');
    const tail = await call('edit_rule', {
      highlight: 'orange',
      id: made.id,
      scope: 'future',
      fromOccurrence: '2026-12-13',
      splitId: crypto.randomUUID(),
      notes: 'Las',
    });
    expect(tail).toMatchObject({ highlight: 'orange', notes: 'Las', weekdays: [6, 0] });
    await call('delete_rule', { id: tail.id });
    await call('delete_rule', { id: made.id });
    const tab = await call('create_tab', { name: 'Books' });
    const list = await call('create_list', { tabId: tab.id, name: 'Read' });
    const todo = await call('create_task', { text: 'Dune', listId: list.id, highlight: 'green' });
    expect((await call('list_boards')).todos[0]).toMatchObject({ id: todo.id, highlight: 'green' });
    await call('move_task', { id: todo.id, day: '2026-12-08', after: null });
    await call('edit_task', { id: todo.id, notes: '- [ ] Read' });
    expect(
      await call('edit_task', {
        id: todo.id,
        checklist: { index: 0, text: 'Read', checked: true },
      }),
    ).toMatchObject({ notes: '- [x] Read', done: false });
    expect(
      await call('edit_task', {
        id: todo.id,
        expectedNotes: '- [x] Read',
        itemEdit: { action: 'add', index: 0, value: 'Discuss' },
      }),
    ).toMatchObject({ notes: '- [x] Read\n- [ ] Discuss' });
    await call('edit_task', { id: todo.id, done: true, highlight: null });
    expect((await call('calendar')).todos[0]).toMatchObject({ done: true, highlight: null });
    expect((await call('search_tasks', { q: 'Dune' })).todos[0].id).toBe(todo.id);
    await call('delete_task', { id: todo.id });
    expect((await call('list_trash'))[0].id).toBe(todo.id);
    await call('restore_task', { id: todo.id });
    const rule = await call('create_rule', {
      text: 'Walk',
      unit: 'day',
      every: 1,
      startDate: '2026-12-08',
    });
    await call('edit_rule', { id: rule.id, every: 2 });
    expect((await call('list_rules'))[0].every).toBe(2);
    await call('delete_rule', { id: rule.id });
    expect(await call('list_rules')).toEqual([]);
  } finally {
    await client.close();
  }
});

it('rejects remote plain HTTP and URL credentials before sending a secret', async () => {
  const { token } = await issue();
  for (const url of [
    'http://dayferry.example.org',
    'https://user:pass@example.org',
    'https://example.org/path',
  ]) {
    const run = promisify(execFile)(
      process.execPath,
      [resolve(import.meta.dirname, '../../../scripts/mcp.ts')],
      { env: { DAYFERRY_TOKEN: token, DAYFERRY_URL: url }, timeout: 5000 },
    );
    await expect(run).rejects.toMatchObject({
      code: 1,
      stdout: '',
      stderr: 'Use an HTTPS origin or local HTTP for DAYFERRY_URL.\n',
    });
  }
});

it('does not allow agent writes to impersonate browser sync events', async () => {
  const headers = {
    ...auth((await issue('write')).token),
    'x-my2do-client': 'browser',
    'x-my2do-changed-at': '2001-01-01T00:00:00.000Z',
  };
  const events: unknown[] = [];
  const remove = t.app.events.subscribe({ send: (event) => events.push(event), end: () => {} });
  try {
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/todos',
      headers,
      payload: { text: 'New', day: '2026-12-08' },
    });
    expect(res.statusCode).toBe(201);
    expect(events).toMatchObject([{ source: null, days: ['2026-12-08'] }]);
    expect(t.db.prepare('SELECT edited_at FROM todos WHERE id=?').get(res.json().id)).toEqual({
      edited_at: t.clock.now.toISOString(),
    });
  } finally {
    remove();
  }
});

it('limits the visible history to the latest 100 calls and preserves it after revocation', async () => {
  const key = await issue();
  const headers = auth(key.token);
  await t.app.inject({ headers, url: '/api/trash' });
  for (let i = 0; i < 100; i++) await t.app.inject({ headers, url: '/api/lists' });
  await revoke(key.id);
  const { history } = await overview();
  expect(history).toHaveLength(100);
  expect(history[0]?.id).toBeGreaterThan(history[99]!.id);
  expect(history.every((h) => h.operation === 'list_boards')).toBe(true);
});

it('keeps bearer and browser sessions independent and fails closed on mixed credentials', async () => {
  const { token } = await issue();
  const res = await t.app.inject({ url: '/api/agent/access', headers: { cookie } });
  expect(res.statusCode).toBe(401);
  const bad = await t.app.inject({ url: '/api/lists', headers: { cookie, ...auth(token + 'x') } });
  expect(bad.statusCode).toBe(401);
  await t.app.inject({ url: '/api/auth/sign-out', method: 'POST', headers: { cookie } });
  expect((await t.app.inject({ url: '/api/agents', headers: { cookie } })).statusCode).toBe(401);
  expect((await t.app.inject({ url: '/api/lists', headers: auth(token) })).statusCode).toBe(200);
});

it('denies list sharing even to a write agent', async () => {
  const headers = auth((await issue('write')).token);
  expect(
    (
      await t.app.inject({
        method: 'POST',
        url: '/api/lists/' + crypto.randomUUID() + '/share',
        headers,
        payload: {},
      })
    ).statusCode,
  ).toBe(403);
});
