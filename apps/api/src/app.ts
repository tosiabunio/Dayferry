import { registerIntegrations } from './integrations.ts';
import { registerShares } from './shares.ts';
import fastifyCookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import type { Health } from '@dayferry/domain';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import path from 'node:path';
import type { CustomFetch } from 'openid-client';
import { deleteExpiredSessions, registerAuth, servedOverHttps } from './auth.ts';
import type { Config } from './config.ts';
import type { Db } from './db.ts';
import { HttpError } from './errors.ts';
import { EventHub } from './events.ts';
import { currentVersion } from './migrate.ts';
import { COSTLY, RateLimiter } from './rateLimit.ts';
import { registerAgentAuth, registerAgentRoutes } from './routes/agents.ts';
import { registerEventRoutes } from './routes/events.ts';
import { registerExportRoutes } from './routes/export.ts';
import { registerListRoutes } from './routes/lists.ts';
import { registerRuleRoutes } from './routes/rules.ts';
import { registerSearchRoutes } from './routes/search.ts';
import { registerSettingsRoutes } from './routes/settings.ts';
import { registerImages } from './images.ts';
import { registerTodoRoutes } from './routes/todos.ts';
import { purgeDeleted } from './todos.ts';

export interface AppContext {
  config: Config;
  db: Db;
  /** The current moment. Tests replace it to move the clock. */
  now: () => Date;
  /** Replaces the network for Google sign-in in tests. */
  oidcFetch?: CustomFetch;
}

declare module 'fastify' {
  interface FastifyInstance {
    ctx: AppContext;
    /** Tells open tabs about changes. */
    events: EventHub;
    /** Headers every answer carries; a route that writes its answer itself adds them. */
    securityHeaders: Record<string, string>;
  }
}

/**
 * The application loads its own scripts, styles, fonts, and pictures and talks to its own API.
 * Styles may be inline, as some set by scripts are.
 */
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

/**
 * What the browser is told about every answer: to take its type as given, to show the app in no
 * frame, to load everything only from the instance, and, over HTTPS, to come back that way.
 */
function securityHeaders(https: boolean): Record<string, string> {
  return {
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'same-origin',
    'content-security-policy': CONTENT_SECURITY_POLICY,
    ...(https ? { 'strict-transport-security': 'max-age=31536000' } : {}),
  };
}

export async function buildApp(ctx: AppContext): Promise<FastifyInstance> {
  const app = Fastify({
    logger: ctx.config.appEnv !== 'test' && {
      serializers: {
        req: (req: { method: string; routeOptions?: { url?: string | undefined } }) => ({
          method: req.method,
          url: req.routeOptions?.url ?? 'unknown',
        }),
      },
    },
    // Traefik is in front and sets X-Forwarded-For itself.
    trustProxy: true,
  });
  app.decorate('ctx', ctx);
  const events = new EventHub();
  app.decorate('events', events);
  // Open event streams would keep the server from closing.
  app.addHook('preClose', async () => events.endAll());
  await app.register(fastifyCookie);

  // When the instance starts and every hour after: sessions past their time go, and so do
  // to-dos deleted long enough ago that nobody will undo it.
  const sweep = () => {
    try {
      deleteExpiredSessions(ctx.db, ctx.now());
      purgeDeleted(ctx.db, ctx.now());
    } catch (err) {
      app.log.error(err, 'the hourly sweep failed');
    }
  };
  app.addHook('onReady', async () => sweep());
  const sweeper = setInterval(sweep, 60 * 60 * 1000);
  sweeper.unref();
  app.addHook('onClose', async () => clearInterval(sweeper));

  const headers = securityHeaders(servedOverHttps(ctx.config));
  app.decorate('securityHeaders', headers);
  app.addHook('onSend', async (_req, reply) => {
    reply.headers(headers);
  });

  // Must precede route registration: child contexts inherit the handler that exists at that time.
  app.setErrorHandler((err: FastifyError | HttpError, _req, reply) => {
    const status = ('statusCode' in err ? err.statusCode : undefined) ?? 500;
    if (status >= 500) app.log.error(err);
    return reply.status(status).send({
      message: status >= 500 ? 'Internal error' : err.message,
      ...(err instanceof HttpError && err.details !== undefined ? { details: err.details } : {}),
    });
  });

  app.get('/api/health', { config: { public: true } }, async (): Promise<Health> => ({
    ok: true,
    env: ctx.config.appEnv,
    schemaVersion: currentVersion(ctx.db),
  }));

  registerAuth(app);

  // Strangers may ask only so much in a minute; the owner is not limited.
  const limiter =
    ctx.config.rateLimitPerMinute === null ? null : new RateLimiter(ctx.config.rateLimitPerMinute);
  if (limiter)
    app.addHook('onRequest', async (req, reply) => {
      if (req.user || !req.url.startsWith('/api/')) return;
      const wait = limiter.take(req.ip, req.routeOptions.config?.costly ? COSTLY : 1);
      if (wait === 0) return;
      return reply
        .status(429)
        .header('retry-after', String(wait))
        .send({ message: 'Too many requests from your address. Try again in a minute.' });
    });

  registerAgentAuth(app);
  // Agent authorization above is restricted to methods and paths in the tool catalog.
  app.addHook('onRequest', async (req, reply) => {
    if (!req.url.startsWith('/api/') || req.user || req.agent || req.routeOptions.config?.public)
      return;
    return reply.status(401).send({ message: 'Sign in required' });
  });

  registerAgentRoutes(app);
  registerTodoRoutes(app);
  registerImages(app);
  registerListRoutes(app);
  registerShares(app);
  registerIntegrations(app);
  registerRuleRoutes(app);
  registerSearchRoutes(app);
  registerSettingsRoutes(app);
  registerEventRoutes(app);
  registerExportRoutes(app);

  if (ctx.config.webDist) {
    const root = path.resolve(ctx.config.webDist);
    await app.register(fastifyStatic, { root, wildcard: false });
    // Single-page application fallback for everything that is not an API route or a built file:
    // a missing script must not come back as the page, which the service worker would keep.
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/') || req.url.startsWith('/assets/'))
        return reply.status(404).send({ message: 'Not found' });
      return reply.sendFile('index.html');
    });
  } else {
    app.setNotFoundHandler((_req, reply) => reply.status(404).send({ message: 'Not found' }));
  }

  return app;
}
