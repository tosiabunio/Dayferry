import { expect, it } from 'vitest';
import { devSignIn, startApp } from './helpers.ts';
async function setup(enabled = true) {
  const t = await startApp({ DEV_SIGN_IN: 'true', LIST_SHARING: String(enabled) });
  const cookie = await devSignIn(t);
  const call = (
    url: string,
    payload?: object,
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE' = payload ? 'POST' : 'GET',
  ) =>
    t.app.inject({
      url: '/api/' + url,
      method,
      headers: { cookie },
      ...(payload ? { payload } : {}),
    });
  const tabId = (await call('tabs', { name: 'Private' })).json().id;
  const listId = (await call('lists', { tabId, name: 'Books' })).json().id;
  const id = (await call('todos', { listId, text: 'Dune' })).json().id;
  await call('todos/' + id, { notes: 'SECRET', done: true }, 'PATCH');
  const path = 'lists/' + listId + '/share';
  const view = (token: string) =>
    t.app.inject({ method: 'POST', url: '/api/shared', payload: { token } });
  return { t, path, view, call, listId };
}
it('exposes only the selected list, with no private fields, and enforces rotation and revocation', async () => {
  const { t, path, view, call, listId } = await setup();
  try {
    expect(
      (await t.app.inject({ method: 'POST', url: '/api/' + path, payload: {} })).statusCode,
    ).toBe(401);
    const { token } = (await call(path, { message: 'Try this', days: null })).json();
    const response = await view(token);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.json()).toEqual({
      name: 'Books',
      message: 'Try this',
      items: [{ text: 'Dune', done: true }],
    });
    expect((await call(path)).body).not.toContain(token);
    expect((await call('export')).body).not.toContain(token);
    await call('todos', { listId, text: 'Lem' });
    expect((await view(token)).json().items.length).toBe(2);
    const second = (await call(path, {})).json().token;
    expect((await view(token)).statusCode).toBe(404);
    await call(path, undefined, 'DELETE');
    expect((await view(second)).statusCode).toBe(404);
  } finally {
    await t.close();
  }
});
it('rejects expired links, deleted lists and invalid tokens', async () => {
  const { t, path, view, call, listId } = await setup();
  try {
    expect((await view('wrong')).statusCode).toBe(404);
    const { token } = (await call(path, { days: 1 })).json();
    t.clock.advance(86400000);
    expect((await view(token)).statusCode).toBe(404);
    const next = (await call(path, {})).json().token;
    await call('lists/' + listId, undefined, 'DELETE');
    expect((await view(next)).statusCode).toBe(404);
  } finally {
    await t.close();
  }
});
it('allows administrators to turn off sharing', async () => {
  const { t, path, call } = await setup(false);
  try {
    expect((await call(path)).json().enabled).toBe(false);
    expect((await call(path, {})).statusCode).toBe(404);
  } finally {
    await t.close();
  }
});

it('keeps task notes, deleted tasks, unrelated lists and write access private', async () => {
  const { t, path, view, call, listId } = await setup();
  try {
    const otherTab = (await call('tabs', { name: 'Another tab' })).json().id;
    const other = (await call('lists', { tabId: otherTab, name: 'Private' })).json().id;
    await call('todos', { listId: other, text: 'Not visible' });
    const gone = (await call('todos', { listId, text: 'Deleted' })).json().id;
    await call('todos/' + gone, undefined, 'DELETE');
    const { token } = (await call(path, { message: 'Public message' })).json();
    expect((await view(token)).json().items).toEqual([{ text: 'Dune', done: true }]);
    const anon = await t.app.inject({
      method: 'PATCH',
      url: '/api/todos/' + gone,
      payload: { text: 'Edited' },
      headers: { authorization: 'Bearer ' + token },
    });
    expect(anon.statusCode).toBe(401);
    expect((await call('export')).body).not.toContain('Public message');
  } finally {
    await t.close();
  }
});
