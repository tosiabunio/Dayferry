import { CLIENT_HEADER, type ChangeEvent } from '@dayferry/domain';
import type { AddressInfo } from 'node:net';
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

/** Opens the event stream over a real connection, as a browser would. */
async function listen() {
  await t.app.listen({ port: 0, host: '127.0.0.1' });
  const { port } = t.app.server.address() as AddressInfo;
  const abort = new AbortController();
  const res = await fetch(`http://127.0.0.1:${port}/api/events`, {
    headers: { cookie },
    signal: abort.signal,
  });
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';

  /** The next `change` event, skipping comments and the retry line. */
  async function next(): Promise<ChangeEvent> {
    for (;;) {
      const end = buffer.indexOf('\n\n');
      if (end >= 0) {
        const block = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        const data = block.split('\n').find((line) => line.startsWith('data: '));
        if (block.includes('event: change') && data) return JSON.parse(data.slice(6));
        continue;
      }
      const { value, done } = await reader.read();
      if (done) throw new Error('The stream ended');
      buffer += value;
    }
  }

  // The stream is open once the server has registered it.
  await expect.poll(() => t.app.events.size).toBe(1);
  return { res, next, close: () => abort.abort() };
}

const call = (method: 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) =>
  t.app.inject({
    method,
    url,
    headers: { cookie, [CLIENT_HEADER]: 'phone-tab' },
    ...(payload ? { payload } : {}),
  });

describe('the event stream', () => {
  it('needs the owner signed in', async () => {
    const res = await t.app.inject({ method: 'GET', url: '/api/events' });
    expect(res.statusCode).toBe(401);
  });

  it('is a stream of server-sent events with the usual safety headers', async () => {
    const stream = await listen();
    expect(stream.res.status).toBe(200);
    expect(stream.res.headers.get('content-type')).toMatch(/^text\/event-stream/);
    expect(stream.res.headers.get('cache-control')).toMatch(/no-cache/);
    expect(stream.res.headers.get('content-security-policy')).toMatch(/default-src 'self'/);
    expect(stream.res.headers.get('x-frame-options')).toBe('DENY');
    stream.close();
  });

  it('says which days changed, and which tab changed them', async () => {
    const stream = await listen();

    const created = await call('POST', '/api/todos', { day: '2026-12-08', text: 'Hello' });
    expect(await stream.next()).toEqual({
      days: ['2026-12-08'],
      lists: false,
      rules: false,
      settings: false,
      source: 'phone-tab',
    });

    const id = created.json().id;
    await call('PATCH', `/api/todos/${id}`, { done: true });
    expect((await stream.next()).days).toEqual(['2026-12-08']);

    await call('POST', `/api/todos/${id}/move`, { day: '2026-12-10', after: null });
    expect((await stream.next()).days).toEqual(['2026-12-08', '2026-12-10']);

    await call('DELETE', `/api/todos/${id}`);
    expect((await stream.next()).days).toEqual(['2026-12-10']);

    await call('POST', `/api/todos/${id}/restore`);
    expect((await stream.next()).days).toEqual(['2026-12-10']);

    await call('PATCH', '/api/settings', { columns: 3 });
    expect(await stream.next()).toEqual({
      days: [],
      lists: false,
      rules: false,
      settings: true,
      source: 'phone-tab',
    });
    stream.close();
  });

  it('reports a rollover, and leaves out a client id that is not plausible', async () => {
    await call('POST', '/api/todos', { day: '2026-12-07', text: 'Monday' });
    const stream = await listen();
    await t.app.inject({
      method: 'GET',
      url: '/api/days?from=2026-12-08&to=2026-12-08',
      headers: { cookie, [CLIENT_HEADER]: 'not a client id!' },
    });
    expect(await stream.next()).toEqual({
      days: ['2026-12-07', '2026-12-08'],
      lists: false,
      rules: false,
      settings: false,
      source: null,
    });
    stream.close();
  });

  it('stops listening when the tab goes away', async () => {
    const stream = await listen();
    stream.close();
    await expect.poll(() => t.app.events.size).toBe(0);
  });

  it('does not keep the server from closing', async () => {
    await listen();
    // afterEach closes the app with the stream still open; it must not hang.
  });
});
