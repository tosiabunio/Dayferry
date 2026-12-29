import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

/** The repository root, for defaults that point into it when running from source. */
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

/** An empty value (as Compose and some panels pass an unset variable) means unset. */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    schema.optional(),
  );

const schema = z.object({
  APP_ENV: z.enum(['local', 'test', 'production']).default('local'),
  DATABASE_PATH: optional(z.string()),
  PORT: z.coerce.number().int().positive().default(3000),
  HOST: z.string().default('0.0.0.0'),
  WEB_DIST: optional(z.string()),
  PUBLIC_URL: optional(z.string()),
  GOOGLE_CLIENT_ID: optional(z.string().trim()),
  GOOGLE_CLIENT_SECRET: optional(z.string().trim()),
  ALLOWED_EMAIL: optional(z.string().trim().pipe(z.email())),
  DEV_SIGN_IN: z.enum(['true', 'false']).default('false'),
  SESSION_TTL_DAYS: z.coerce.number().positive().default(90),
  CALENDAR_FEED: z.enum(['true', 'false']).default('false'),
  SMTP_HOST: optional(z.string().trim()),
  SMTP_PORT: optional(z.coerce.number().int().min(1).max(65535)),
  SMTP_FROM: optional(z.email()),
  SMTP_USER: optional(z.string()),
  SMTP_PASSWORD: optional(z.string()),
  MAIL_DOMAIN: optional(z.hostname()),
  MAIL_WEBHOOK_SECRET: optional(z.string().min(32)),
  LIST_SHARING: z.enum(['true', 'false']).optional(),
  RATE_LIMIT_PER_MINUTE: optional(z.coerce.number().int().min(0)),
});

/** An OpenID Connect provider. Google is the only one. */
export interface OidcProviderConfig {
  id: string;
  label: string;
  issuer: string;
  clientId: string;
  clientSecret: string;
  /** Where the provider sends the browser back: `PUBLIC_URL` + `/api/auth/<id>/callback`. */
  redirectUri: string;
}

export interface Config {
  appEnv: 'local' | 'test' | 'production';
  /** The SQLite file, or `:memory:`. */
  databasePath: string;
  port: number;
  host: string;
  webDist: string | null;
  /** The address people open, without a trailing slash; null when nothing needs it. */
  publicUrl: string | null;
  google: OidcProviderConfig | null;
  /** The one Google address that may sign in. Lower-cased. */
  allowedEmail: string | null;
  /** Sign in without a provider, as allowedEmail. Never in production. */
  devSignIn: boolean;
  sessionTtlMs: number;
  listSharing: boolean;
  calendarFeed: boolean;
  smtp: {
    host: string;
    port: number;
    from: string;
    auth: { user: string; pass: string } | null;
  } | null;
  inbound: { domain: string; secret: string } | null;
  rateLimitPerMinute: number | null;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid configuration: ${issues}`);
  }
  const e = parsed.data;
  const publicUrl = parsePublicUrl(e.PUBLIC_URL, e.APP_ENV);

  let google: OidcProviderConfig | null = null;
  if (e.GOOGLE_CLIENT_ID || e.GOOGLE_CLIENT_SECRET) {
    if (!e.GOOGLE_CLIENT_ID || !e.GOOGLE_CLIENT_SECRET)
      throw new Error(
        'Invalid configuration: set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, or neither',
      );
    if (!publicUrl)
      throw new Error(
        'Invalid configuration: Google sign-in needs PUBLIC_URL, the address people open (for example https://todo.example.com)',
      );
    if (!e.ALLOWED_EMAIL)
      throw new Error(
        'Invalid configuration: Google sign-in needs ALLOWED_EMAIL, the one address that may sign in',
      );
    google = {
      id: 'google',
      label: 'Google',
      issuer: 'https://accounts.google.com',
      clientId: e.GOOGLE_CLIENT_ID,
      clientSecret: e.GOOGLE_CLIENT_SECRET,
      redirectUri: `${publicUrl}/api/auth/google/callback`,
    };
  }

  if (
    e.SMTP_HOST &&
    (!e.ALLOWED_EMAIL || !e.SMTP_FROM || !publicUrl || !!e.SMTP_USER !== !!e.SMTP_PASSWORD)
  )
    throw new Error('SMTP requires ALLOWED_EMAIL, SMTP_FROM, PUBLIC_URL and paired credentials');
  if (e.MAIL_DOMAIN && (!e.MAIL_WEBHOOK_SECRET || !e.ALLOWED_EMAIL))
    throw new Error('MAIL_DOMAIN requires MAIL_WEBHOOK_SECRET and ALLOWED_EMAIL');
  const config: Config = {
    calendarFeed: e.CALENDAR_FEED === 'true',
    smtp: e.SMTP_HOST
      ? {
          host: e.SMTP_HOST,
          port: e.SMTP_PORT ?? 587,
          from: e.SMTP_FROM!,
          auth: e.SMTP_USER ? { user: e.SMTP_USER, pass: e.SMTP_PASSWORD! } : null,
        }
      : null,
    inbound: e.MAIL_DOMAIN
      ? { domain: e.MAIL_DOMAIN.toLowerCase(), secret: e.MAIL_WEBHOOK_SECRET! }
      : null,
    appEnv: e.APP_ENV,
    databasePath:
      e.DATABASE_PATH ??
      (e.APP_ENV === 'test' ? ':memory:' : path.join(repoRoot, 'data', 'my2do.db')),
    port: e.PORT,
    host: e.HOST,
    webDist: e.WEB_DIST ?? null,
    publicUrl,
    google,
    allowedEmail: e.ALLOWED_EMAIL?.toLowerCase() ?? null,
    devSignIn: e.DEV_SIGN_IN === 'true',
    sessionTtlMs: e.SESSION_TTL_DAYS * 24 * 60 * 60 * 1000,
    listSharing:
      e.LIST_SHARING === undefined ? e.APP_ENV !== 'production' : e.LIST_SHARING === 'true',
    rateLimitPerMinute: (e.RATE_LIMIT_PER_MINUTE ?? 120) || null,
  };
  assertSafe(config);
  return config;
}

/**
 * The public address, checked early because a wrong one surfaces only as Google's
 * redirect_uri_mismatch page. Production needs HTTPS; plain HTTP is for localhost.
 */
function parsePublicUrl(value: string | undefined, appEnv: string): string | null {
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`Invalid configuration: PUBLIC_URL is not an address: ${value}`);
  }
  if (url.pathname !== '/' || url.search || url.hash)
    throw new Error(
      `Invalid configuration: PUBLIC_URL must be only the scheme and host, like https://todo.example.com (got ${value})`,
    );
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local && appEnv !== 'production'))
    throw new Error(`Invalid configuration: PUBLIC_URL must start with https:// (got ${value})`);
  return url.origin;
}

/**
 * A production configuration must let exactly its owner in: Google sign-in for one address, and
 * no development shortcut. Anything else is refused at startup rather than served.
 */
export function assertSafe(config: Config): void {
  if (config.appEnv !== 'production') return;
  if (config.devSignIn)
    throw new Error('Refusing to start: DEV_SIGN_IN must not be enabled when APP_ENV=production');
  if (!config.google)
    throw new Error(
      'Refusing to start: no sign-in is configured, so nobody could sign in. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, PUBLIC_URL, and ALLOWED_EMAIL (see docs/deployment.md)',
    );
}
