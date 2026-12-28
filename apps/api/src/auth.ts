import type { CurrentUser, SessionInfo, SignInError } from '@dayferry/domain';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Config } from './config.ts';
import { stamp, type Db } from './db.ts';
import { OidcProvider, type OidcChecks, type OidcClaims } from './oidc.ts';

declare module 'fastify' {
  interface FastifyRequest {
    user: CurrentUser | null;
  }
  interface FastifyContextConfig {
    /** The route answers without a session. Every other /api route needs one. */
    public?: boolean;
  }
}

/**
 * Whether people reach the instance over HTTPS. The cookies are then `Secure`, and the session
 * cookie takes the `__Host-` prefix, which binds it to this exact host: it is never sent to
 * the parent domain or sibling subdomains, and none of them can set it.
 */
export const servedOverHttps = (config: Config): boolean =>
  config.appEnv === 'production' || config.publicUrl?.startsWith('https://') === true;

export const sessionCookieName = (config: Config): string =>
  servedOverHttps(config) ? '__Host-my2do_session' : 'my2do_session';

/** Holds a sign-in's state, nonce, and PKCE verifier between leaving for Google and coming back. */
const oidcCookieName = (config: Config): string =>
  servedOverHttps(config) ? '__Secure-my2do_oidc' : 'my2do_oidc';

/** Sessions are long random strings, so a fast hash is enough to keep them. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

interface SessionRow {
  id: string;
  email: string;
  name: string | null;
  expires_at: string;
}

export function createSession(
  db: Db,
  userId: string,
  now: Date,
  ttlMs: number,
): { token: string; expiresAt: Date } {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(now.getTime() + ttlMs);
  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
  ).run(hashToken(token), userId, stamp(now), stamp(expiresAt));
  return { token, expiresAt };
}

/** The user a session token belongs to, and when the session ends; null if it is not valid. */
export function userForSession(
  db: Db,
  token: string,
  now: Date,
): { user: CurrentUser; expiresAt: Date } | null {
  const row = db
    .prepare<[string, string], SessionRow>(
      `SELECT u.id, u.email, u.name, s.expires_at
         FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ? AND s.expires_at > ?`,
    )
    .get(hashToken(token), stamp(now));
  if (!row) return null;
  return {
    user: { id: row.id, email: row.email, name: row.name },
    expiresAt: new Date(row.expires_at),
  };
}

/** Removes the sessions whose time is up; returns how many. */
export function deleteExpiredSessions(db: Db, now: Date): number {
  return db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(stamp(now)).changes;
}

export type Admission = { userId: string } | { refused: SignInError; email: string | null };

/**
 * Whether the person Google vouched for may come in: only the allowed address, and only once
 * Google has verified it. The owner's row is made on the first sign-in and kept up to date.
 */
export function admit(
  db: Db,
  claims: OidcClaims,
  allowedEmail: string | null,
  now: Date,
): Admission {
  if (!claims.email || !allowedEmail || claims.email !== allowedEmail)
    return { refused: 'refused', email: claims.email };
  if (!claims.emailVerified) return { refused: 'unverified', email: claims.email };
  return { userId: upsertUser(db, claims.email, claims.name, claims.subject, now) };
}

/** Finds the user by Google subject or by address, or makes one; records the sign-in. */
export function upsertUser(
  db: Db,
  email: string,
  name: string | null,
  googleSubject: string | null,
  now: Date,
): string {
  return db.transaction(() => {
    const existing = db
      .prepare<[string | null, string], { id: string }>(
        'SELECT id FROM users WHERE google_subject = ? OR email = ? ORDER BY google_subject IS NULL LIMIT 1',
      )
      .get(googleSubject, email);
    if (existing) {
      db.prepare(
        `UPDATE users
            SET email = ?, name = coalesce(?, name),
                google_subject = coalesce(?, google_subject), last_sign_in_at = ?
          WHERE id = ?`,
      ).run(email, name, googleSubject, stamp(now), existing.id);
      return existing.id;
    }
    const id = randomUUID();
    db.prepare(
      `INSERT INTO users (id, email, name, google_subject, created_at, last_sign_in_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(id, email, name, googleSubject, stamp(now), stamp(now));
    return id;
  })();
}

export function registerAuth(app: FastifyInstance): void {
  const { config, db, now } = app.ctx;
  const sessionCookie = sessionCookieName(config);
  const oidcCookie = oidcCookieName(config);
  const secure = servedOverHttps(config);
  const google = config.google ? new OidcProvider(config.google, app.ctx.oidcFetch) : null;

  const setSessionCookie = (reply: FastifyReply, token: string, expiresAt: Date) =>
    reply.setCookie(sessionCookie, token, {
      path: '/',
      httpOnly: true,
      // Lax, not strict: coming back from Google is a navigation from another site.
      sameSite: 'lax',
      secure,
      expires: expiresAt,
    });

  const startSession = (reply: FastifyReply, userId: string) => {
    const session = createSession(db, userId, now(), config.sessionTtlMs);
    setSessionCookie(reply, session.token, session.expiresAt);
  };

  app.decorateRequest('user', null);
  app.addHook('onRequest', async (req, reply) => {
    const token = req.cookies[sessionCookie];
    if (!token) return;
    const at = now();
    const found = userForSession(db, token, at);
    if (!found) return;
    req.user = found.user;
    // A session in use is renewed once half its time is gone, so the owner, who opens the app
    // every day, signs in again only after months away from it.
    if (found.expiresAt.getTime() - at.getTime() < config.sessionTtlMs / 2) {
      const expiresAt = new Date(at.getTime() + config.sessionTtlMs);
      db.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?').run(
        stamp(expiresAt),
        hashToken(token),
      );
      setSessionCookie(reply, token, expiresAt);
    }
  });

  const open = { config: { public: true } } as const;

  app.get('/api/session', open, async (req): Promise<SessionInfo> => ({
    user: req.user,
    signIn: { google: google !== null, dev: config.devSignIn },
  }));

  app.post('/api/auth/sign-out', open, async (req, reply) => {
    const token = req.cookies[sessionCookie];
    if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
    reply.clearCookie(sessionCookie, { path: '/', secure });
    return reply.status(204).send();
  });

  // Development sign-in: the route does not exist at all unless DEV_SIGN_IN is on, which
  // production refuses at startup.
  if (config.devSignIn) {
    app.post(
      '/api/auth/dev/sign-in',
      { config: { public: true, costly: true } },
      async (_req, reply) => {
        const email = config.allowedEmail ?? 'dev@localhost';
        startSession(reply, upsertUser(db, email, 'Developer', null, now()));
        return reply.status(204).send();
      },
    );
  }

  if (!google) return;

  // Both routes are full-page navigations, not API calls: they end by sending the browser on,
  // to Google or back to the application.
  const back = (reply: FastifyReply, error: SignInError) =>
    reply.redirect(`/?${new URLSearchParams({ auth_error: error })}`);
  const checksSchema = z.object({ state: z.string(), nonce: z.string(), verifier: z.string() });

  app.get(
    '/api/auth/google/start',
    { config: { public: true, costly: true } },
    async (req, reply) => {
      let started: { url: string; checks: OidcChecks };
      try {
        started = await google.start();
      } catch (err) {
        req.log.error(err, 'Google sign-in could not reach the provider');
        return back(reply, 'unavailable');
      }
      reply.setCookie(
        oidcCookie,
        Buffer.from(JSON.stringify(started.checks)).toString('base64url'),
        { path: '/api/auth', httpOnly: true, sameSite: 'lax', secure, maxAge: 10 * 60 },
      );
      return reply.redirect(started.url);
    },
  );

  app.get('/api/auth/google/callback', open, async (req, reply) => {
    const raw = req.cookies[oidcCookie];
    reply.clearCookie(oidcCookie, { path: '/api/auth', secure });
    // Choosing Cancel at Google is not a failure: back to the sign-in page, quietly.
    if ((req.query as { error?: string }).error) return reply.redirect('/');

    let checks: OidcChecks | null = null;
    try {
      const parsed = checksSchema.safeParse(
        JSON.parse(Buffer.from(raw ?? '', 'base64url').toString()),
      );
      if (parsed.success) checks = parsed.data;
    } catch {
      // Missing or unreadable: treated as expired below.
    }
    if (!checks) return back(reply, 'expired');

    let admission: Admission;
    try {
      // The address Google sent the browser to, rebuilt from PUBLIC_URL rather than from
      // headers a proxy may have rewritten.
      const claims = await google.finish(new URL(req.url, config.publicUrl!), checks);
      admission = admit(db, claims, config.allowedEmail, now());
    } catch (err) {
      req.log.error(err, 'Google sign-in failed');
      return back(reply, 'failed');
    }
    if ('refused' in admission) {
      req.log.warn({ email: admission.email, reason: admission.refused }, 'sign-in refused');
      return back(reply, admission.refused);
    }
    startSession(reply, admission.userId);
    return reply.redirect('/');
  });
}
