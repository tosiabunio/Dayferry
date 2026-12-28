import type { FastifyInstance } from 'fastify';
import type { CustomFetch } from 'openid-client';
import { buildApp } from '../src/app.ts';
import { loadConfig } from '../src/config.ts';
import { openDatabase, type Db } from '../src/db.ts';
import { migrate } from '../src/migrate.ts';

export interface TestApp {
  app: FastifyInstance;
  db: Db;
  /** The clock the app reads. Move it with `clock.set` or `clock.advance`. */
  clock: { now: Date; set(at: string | Date): void; advance(ms: number): void };
  close(): Promise<void>;
}

/** A running app on a fresh in-memory database, with the given settings over test defaults. */
export async function startApp(
  env: Record<string, string> = {},
  extras: { oidcFetch?: CustomFetch } = {},
): Promise<TestApp> {
  const config = loadConfig({ APP_ENV: 'test', DATABASE_PATH: ':memory:', ...env });
  const db = openDatabase(config.databasePath);
  migrate(db);
  const clock = {
    now: new Date('2026-12-08T10:00:00Z'),
    set(at: string | Date) {
      this.now = new Date(at);
    },
    advance(ms: number) {
      this.now = new Date(this.now.getTime() + ms);
    },
  };
  const app = await buildApp({ config, db, now: () => clock.now, ...extras });
  await app.ready();
  return {
    app,
    db,
    clock,
    async close() {
      await app.close();
      db.close();
    },
  };
}

/** The `name=value` pairs of the Set-Cookie headers of a response, for sending back. */
export function cookiesFrom(headers: Record<string, unknown>): string {
  const raw = headers['set-cookie'];
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return list.map((c: string) => c.split(';')[0]).join('; ');
}

/** Signs in through the development route; returns the cookie header to send. */
export async function devSignIn(t: TestApp): Promise<string> {
  const res = await t.app.inject({ method: 'POST', url: '/api/auth/dev/sign-in' });
  if (res.statusCode !== 204) throw new Error(`dev sign-in failed: ${res.statusCode}`);
  return cookiesFrom(res.headers);
}
