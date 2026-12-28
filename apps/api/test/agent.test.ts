import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';
import { startApp } from './helpers.ts';

const script = resolve(import.meta.dirname, '../../../scripts/agent.mjs');
async function run(port: number, ...args: string[]) {
  const result = await promisify(execFile)(process.execPath, [script, ...args], {
    env: { ...process.env, DAYFERRY_PORT: String(port) },
  }).catch((error: { code: number; stdout: string }) => {
    expect(error.code).toBe(1);
    return error;
  });
  return JSON.parse(result.stdout);
}

it('documents operations and blocks writes before connecting without explicit intent', async () => {
  expect((await run(1, 'help')).data.commands).toContainEqual(
    expect.objectContaining({ command: 'edit', write: true }),
  );
  expect(await run(1, 'delete', '{}')).toMatchObject({
    ok: false,
    error: expect.stringContaining('--write'),
  });
  expect(await run(1, 'add', '{', '--write')).toMatchObject({ ok: false, error: 'Invalid JSON.' });
  expect(await run(1, 'https://example.com')).toMatchObject({ ok: false });
});

it('controls a local development board through the API and closes each session', async () => {
  const t = await startApp({ DEV_SIGN_IN: 'true', RATE_LIMIT_PER_MINUTE: '0' });
  try {
    const port = Number(new URL(await t.app.listen({ host: '127.0.0.1', port: 0 })).port);
    const input = { id: crypto.randomUUID(), day: '2026-12-10', text: 'Żółw' };
    const add = () => run(port, 'add', JSON.stringify(input), '--write');
    expect(await add()).toMatchObject({ ok: true, data: input });
    expect(await add()).toMatchObject({ ok: true, data: input });
    expect((await run(port, 'search', JSON.stringify({ q: 'zolw' }))).data.todos).toHaveLength(1);
    expect(
      await run(port, 'edit', JSON.stringify({ id: input.id, done: true }), '--write'),
    ).toMatchObject({ ok: true, data: { done: true } });
    const tab = (await run(port, 'addTab', JSON.stringify({ name: 'Agent' }), '--write')).data;
    const list = (
      await run(port, 'addList', JSON.stringify({ name: 'Books', tabId: tab.id }), '--write')
    ).data;
    expect(
      await run(port, 'renameList', JSON.stringify({ id: list.id, name: 'Read' }), '--write'),
    ).toMatchObject({ ok: true, data: { name: 'Read' } });
    expect(
      await run(
        port,
        'move',
        JSON.stringify({ id: input.id, listId: list.id, after: null }),
        '--write',
      ),
    ).toMatchObject({ ok: true, data: { todo: { day: null, listId: list.id } } });
    const id = JSON.stringify({ id: input.id });
    expect(await run(port, 'delete', id, '--write')).toEqual({ ok: true, data: null });
    expect(await run(port, 'restore', id, '--write')).toMatchObject({
      ok: true,
      data: { id: input.id },
    });
    const file = (await run(port, 'export')).data;
    const preview = await run(port, 'preview', JSON.stringify({ file, preferences: false }));
    expect(preview.data).toMatchObject({ skipped: 3, todos: 0 });
    expect(t.db.prepare('SELECT * FROM sessions').all()).toHaveLength(0);
  } finally {
    await t.close();
  }
});

it('fails closed if development sign-in is unavailable', async () => {
  const t = await startApp();
  try {
    const port = Number(new URL(await t.app.listen({ host: '127.0.0.1', port: 0 })).port);
    expect(await run(port, 'lists')).toMatchObject({ ok: false });
  } finally {
    await t.close();
  }
});
