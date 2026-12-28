import { generateKeyPairSync, randomUUID, sign, type KeyObject } from 'node:crypto';
import type { CustomFetch } from 'openid-client';
import { afterEach, describe, expect, it } from 'vitest';
import { cookiesFrom, startApp, type TestApp } from './helpers.ts';

/**
 * Google sign-in against a stand-in for Google: its discovery document, token endpoint, and
 * signing keys answer through the fetch the provider is given, with ID tokens signed by a key
 * made for the test. Everything between the browser and the database is the real code.
 */
const ISSUER = 'https://accounts.google.com';
const CLIENT_ID = 'test-client.apps.googleusercontent.com';
const OWNER = 'owner@example.com';

interface Person {
  sub: string;
  email: string;
  email_verified?: boolean;
  name?: string;
}

class FakeGoogle {
  private readonly key: KeyObject;
  private readonly jwk: Record<string, unknown>;
  private readonly codes = new Map<string, { person: Person; nonce: string }>();
  reachable = true;

  constructor() {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    this.key = privateKey;
    this.jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test', alg: 'RS256', use: 'sig' };
  }

  /** What Google does when the person picks an account: remembers who, answers with a code. */
  issueCode(person: Person, nonce: string): string {
    const code = randomUUID();
    this.codes.set(code, { person, nonce });
    return code;
  }

  private idToken(person: Person, nonce: string): string {
    const enc = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const input = `${enc({ alg: 'RS256', kid: 'test', typ: 'JWT' })}.${enc({
      iss: ISSUER,
      aud: CLIENT_ID,
      azp: CLIENT_ID,
      iat: now,
      exp: now + 3600,
      nonce,
      email_verified: true,
      ...person,
    })}`;
    return `${input}.${sign('sha256', Buffer.from(input), this.key).toString('base64url')}`;
  }

  fetch: CustomFetch = async (url, options) => {
    if (!this.reachable) throw new TypeError('fetch failed');
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      });
    const { pathname, origin } = new URL(url);
    if (origin === ISSUER && pathname === '/.well-known/openid-configuration')
      return json({
        issuer: ISSUER,
        authorization_endpoint: `${ISSUER}/o/oauth2/v2/auth`,
        token_endpoint: 'https://oauth2.googleapis.com/token',
        jwks_uri: 'https://www.googleapis.com/oauth2/v3/certs',
        response_types_supported: ['code'],
        subject_types_supported: ['public'],
        id_token_signing_alg_values_supported: ['RS256'],
      });
    if (pathname === '/oauth2/v3/certs') return json({ keys: [this.jwk] });
    if (pathname === '/token') {
      const code = new URLSearchParams(String(options.body)).get('code') ?? '';
      const grant = this.codes.get(code);
      if (!grant) return json({ error: 'invalid_grant' }, 400);
      this.codes.delete(code);
      return json({
        access_token: 'access',
        token_type: 'Bearer',
        expires_in: 3600,
        id_token: this.idToken(grant.person, grant.nonce),
      });
    }
    return json({ error: 'not_found' }, 404);
  };
}

let t: TestApp | undefined;
let google: FakeGoogle;
afterEach(async () => {
  await t?.close();
  t = undefined;
});

async function start(publicUrl = 'http://localhost:3000') {
  google = new FakeGoogle();
  t = await startApp(
    {
      PUBLIC_URL: publicUrl,
      GOOGLE_CLIENT_ID: CLIENT_ID,
      GOOGLE_CLIENT_SECRET: 'secret',
      ALLOWED_EMAIL: OWNER,
    },
    { oidcFetch: google.fetch },
  );
  return t;
}

/** Goes to Google and back as `person`; returns the callback's answer. */
async function signInAs(t: TestApp, person: Person) {
  const started = await t.app.inject({ url: '/api/auth/google/start' });
  expect(started.statusCode).toBe(302);
  const to = new URL(started.headers.location as string);
  expect(to.origin).toBe(ISSUER);
  expect(to.searchParams.get('redirect_uri')).toMatch(/\/api\/auth\/google\/callback$/);
  expect(to.searchParams.get('code_challenge_method')).toBe('S256');
  const code = google.issueCode(person, to.searchParams.get('nonce')!);
  const query = new URLSearchParams({ code, state: to.searchParams.get('state')! });
  return t.app.inject({
    url: `/api/auth/google/callback?${query}`,
    headers: { cookie: cookiesFrom(started.headers) },
  });
}

describe('Google sign-in', () => {
  it('lets the allowed address in, whatever its case at Google', async () => {
    const t = await start();
    const res = await signInAs(t, { sub: 'g-1', email: 'Owner@Example.com', name: 'Owner' });
    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toBe('/');
    const cookie = cookiesFrom(res.headers)
      .split('; ')
      .filter((c) => c.startsWith('my2do_session='))
      .join('; ');
    expect(cookie).not.toBe('');
    const session = await t.app.inject({ url: '/api/session', headers: { cookie } });
    expect(session.json()).toMatchObject({
      user: { email: OWNER, name: 'Owner' },
      signIn: { google: true, dev: false },
    });
  });

  it('keeps one user across sign-ins', async () => {
    const t = await start();
    await signInAs(t, { sub: 'g-1', email: OWNER });
    await signInAs(t, { sub: 'g-1', email: OWNER, name: 'Renamed' });
    const users = t.db.prepare('SELECT email, name, google_subject FROM users').all();
    expect(users).toEqual([{ email: OWNER, name: 'Renamed', google_subject: 'g-1' }]);
  });

  it('refuses any other address and makes no user', async () => {
    const t = await start();
    const res = await signInAs(t, { sub: 'g-2', email: 'stranger@example.com' });
    expect(res.headers.location).toBe('/?auth_error=refused');
    expect(cookiesFrom(res.headers)).not.toMatch(/my2do_session=/);
    expect(t.db.prepare('SELECT count(*) AS n FROM users').get()).toEqual({ n: 0 });
  });

  it('refuses the allowed address until Google has verified it', async () => {
    const t = await start();
    const res = await signInAs(t, { sub: 'g-1', email: OWNER, email_verified: false });
    expect(res.headers.location).toBe('/?auth_error=unverified');
  });

  it('treats a callback without the sign-in cookie as expired', async () => {
    const t = await start();
    const res = await t.app.inject({ url: '/api/auth/google/callback?code=x&state=y' });
    expect(res.headers.location).toBe('/?auth_error=expired');
  });

  it('refuses a callback whose state does not match', async () => {
    const t = await start();
    const started = await t.app.inject({ url: '/api/auth/google/start' });
    const to = new URL(started.headers.location as string);
    const code = google.issueCode({ sub: 'g-1', email: OWNER }, to.searchParams.get('nonce')!);
    const res = await t.app.inject({
      url: `/api/auth/google/callback?code=${code}&state=forged`,
      headers: { cookie: cookiesFrom(started.headers) },
    });
    expect(res.headers.location).toBe('/?auth_error=failed');
  });

  it('goes back quietly when the person cancels at Google', async () => {
    const t = await start();
    const res = await t.app.inject({ url: '/api/auth/google/callback?error=access_denied' });
    expect(res.headers.location).toBe('/');
  });

  it('says so when Google cannot be reached', async () => {
    const t = await start();
    google.reachable = false;
    const res = await t.app.inject({ url: '/api/auth/google/start' });
    expect(res.headers.location).toBe('/?auth_error=unavailable');
  });

  it('over HTTPS, binds the session cookie to this host', async () => {
    const t = await start('https://todo.example.com');
    const res = await signInAs(t, { sub: 'g-1', email: OWNER });
    const raw = ([] as string[]).concat(res.headers['set-cookie'] as string | string[]);
    const session = raw.find((c) => c.startsWith('__Host-my2do_session='));
    expect(session).toBeDefined();
    expect(session).toMatch(/; Secure/);
    expect(session).toMatch(/; HttpOnly/);
    expect(session).toMatch(/; Path=\//);
    expect(session).not.toMatch(/Domain=/i);
  });
});
