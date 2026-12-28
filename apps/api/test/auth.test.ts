import { afterEach, describe, expect, it } from 'vitest';
import { cookiesFrom, devSignIn, startApp, type TestApp } from './helpers.ts';

const DAY = 24 * 60 * 60 * 1000;
let t: TestApp | undefined;
afterEach(async () => {
  await t?.close();
  t = undefined;
});

describe('sessions', () => {
  it('nobody is signed in at first, and the page learns how to sign in', async () => {
    t = await startApp({ DEV_SIGN_IN: 'true' });
    const res = await t.app.inject({ url: '/api/session' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ user: null, signIn: { google: false, dev: true } });
  });

  it('every other API address needs a session, whether it exists or not', async () => {
    t = await startApp({ DEV_SIGN_IN: 'true' });
    for (const url of ['/api/days', '/api/anything', '/api/settings']) {
      const res = await t.app.inject({ url });
      expect(res.statusCode, url).toBe(401);
    }
    const cookie = await devSignIn(t);
    const res = await t.app.inject({ url: '/api/anything', headers: { cookie } });
    expect(res.statusCode).toBe(404);
  });

  it('health answers without a session', async () => {
    t = await startApp();
    const res = await t.app.inject({ url: '/api/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      ok: true,
      env: 'test',
      schemaVersion: '0010_routines_and_shares',
    });
  });

  it('development sign-in signs in as the allowed address', async () => {
    t = await startApp({ DEV_SIGN_IN: 'true', ALLOWED_EMAIL: 'owner@example.com' });
    const cookie = await devSignIn(t);
    expect(cookie).toMatch(/^my2do_session=/);
    const res = await t.app.inject({ url: '/api/session', headers: { cookie } });
    expect(res.json().user).toMatchObject({ email: 'owner@example.com' });
  });

  it('development sign-in does not exist unless switched on', async () => {
    t = await startApp();
    const res = await t.app.inject({ method: 'POST', url: '/api/auth/dev/sign-in' });
    expect(res.statusCode).toBe(401);
  });

  it('signing out ends the session', async () => {
    t = await startApp({ DEV_SIGN_IN: 'true' });
    const cookie = await devSignIn(t);
    const out = await t.app.inject({
      method: 'POST',
      url: '/api/auth/sign-out',
      headers: { cookie },
    });
    expect(out.statusCode).toBe(204);
    const res = await t.app.inject({ url: '/api/session', headers: { cookie } });
    expect(res.json().user).toBeNull();
  });

  it('a session ends when its time is up', async () => {
    t = await startApp({ DEV_SIGN_IN: 'true', SESSION_TTL_DAYS: '10' });
    const cookie = await devSignIn(t);
    t.clock.advance(10 * DAY + 1000);
    const res = await t.app.inject({ url: '/api/session', headers: { cookie } });
    expect(res.json().user).toBeNull();
  });

  it('a session in use is renewed once half its time is gone', async () => {
    t = await startApp({ DEV_SIGN_IN: 'true', SESSION_TTL_DAYS: '10' });
    const cookie = await devSignIn(t);

    t.clock.advance(4 * DAY);
    const early = await t.app.inject({ url: '/api/session', headers: { cookie } });
    expect(early.headers['set-cookie']).toBeUndefined();

    t.clock.advance(2 * DAY);
    const renewed = await t.app.inject({ url: '/api/session', headers: { cookie } });
    expect(cookiesFrom(renewed.headers)).toBe(cookie);

    // Ten days after signing in, but only four after the renewal: still signed in.
    t.clock.advance(4 * DAY + 1000);
    const later = await t.app.inject({ url: '/api/session', headers: { cookie } });
    expect(later.json().user).not.toBeNull();
  });

  it('expired sessions are swept away', async () => {
    t = await startApp({ DEV_SIGN_IN: 'true', SESSION_TTL_DAYS: '1' });
    await devSignIn(t);
    const { deleteExpiredSessions } = await import('../src/auth.ts');
    t.clock.advance(2 * DAY);
    expect(deleteExpiredSessions(t.db, t.clock.now)).toBe(1);
  });

  it('only a hash of the token is stored', async () => {
    t = await startApp({ DEV_SIGN_IN: 'true' });
    const cookie = await devSignIn(t);
    const token = cookie.split('=')[1]!;
    const rows = t.db.prepare('SELECT token_hash FROM sessions').all() as { token_hash: string }[];
    expect(rows).toHaveLength(1);
    expect(rows[0]!.token_hash).not.toContain(token);
  });
});

describe('rate limit', () => {
  it('limits strangers but not the owner', async () => {
    t = await startApp({ DEV_SIGN_IN: 'true', RATE_LIMIT_PER_MINUTE: '30' });
    const cookie = await devSignIn(t); // costs 10
    for (let i = 0; i < 20; i++) await t.app.inject({ url: '/api/session' });
    const refused = await t.app.inject({ url: '/api/session' });
    expect(refused.statusCode).toBe(429);
    expect(refused.headers['retry-after']).toBeDefined();
    const owner = await t.app.inject({ url: '/api/session', headers: { cookie } });
    expect(owner.statusCode).toBe(200);
  });
});
