import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import { defaultAgenda, defaultFeed, type Integrations } from '@dayferry/domain';
import { getSettings } from './settings.ts';
import { parse, repeatDays } from './input.ts';
import { HttpError, notFound } from './errors.ts';
import { hashToken as hash } from './auth.ts';
import { address, registerMailbox, runAgenda, sendAgenda } from './mail.ts';
import { calendarFeed } from './feed.ts';

const filters = {
  open: z.boolean(),
  completed: z.boolean(),
  recurring: z.boolean(),
  notes: z.boolean(),
};
const agenda = z.strictObject({
  ...filters,
  enabled: z.boolean(),
  language: z.enum(['en', 'pl']),
  weekdays: repeatDays.refine((d) => d.length > 0),
  time: z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/),
  empty: z.boolean(),
});
const feed = z.strictObject({
  ...filters,
  labels: z.boolean(),
  past: z.int().min(0).max(365),
  future: z.int().min(0).max(365),
});
const change = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('agenda'), value: agenda }),
  z.strictObject({ action: z.literal('test'), value: agenda }),
  z.strictObject({ action: z.literal('feed'), value: feed, rotate: z.boolean() }),
  z.strictObject({ action: z.enum(['disableFeed', 'mailbox', 'disableMailbox']) }),
]);
interface Row {
  agenda: string | null;
  feed: string | null;
  feed_hash: string | null;
  mailbox_nonce: string | null;
  last_error: string | null;
  last_sent: string | null;
}
export function registerIntegrations(app: FastifyInstance) {
  const { config, db, now } = app.ctx;
  const read = () => db.prepare<[], Row>('SELECT * FROM integrations').get()!;
  function overview(): Integrations {
    const row = read();
    return {
      agenda: row.agenda ? agenda.parse(JSON.parse(row.agenda)) : defaultAgenda,
      feed: row.feed ? feed.parse(JSON.parse(row.feed)) : defaultFeed,
      subscribed: !!row.feed_hash,
      mailbox: address(config, row.mailbox_nonce),
      smtp: !!config.smtp,
      incoming: !!config.inbound,
      calendar: config.calendarFeed,
      lastSent: row.last_sent,
      lastError: row.last_error,
      timezone: getSettings(db).timezone,
    };
  }
  registerMailbox(app);
  const path = '/api/integrations';
  app.get(path, async (_, reply) => reply.header('cache-control', 'no-store').send(overview()));
  let testAfter = 0;
  app.post(path, async (req, reply) => {
    reply.header('cache-control', 'no-store');
    const op = parse(change, req.body);
    let token: string | null = null;
    switch (op.action) {
      case 'agenda':
        if (op.value.enabled && !config.smtp) throw notFound();
        db.prepare('UPDATE integrations SET agenda=?').run(JSON.stringify(op.value));
        break;
      case 'test':
        if (!config.smtp) throw notFound();
        if (now().getTime() < testAfter) throw new HttpError(429, 'Please wait');
        testAfter = now().getTime() + 60000;
        try {
          await sendAgenda(app, op.value, overview().mailbox, true);
        } catch {
          throw new HttpError(502, 'Mail delivery failed');
        }
        break;
      case 'feed': {
        if (!config.calendarFeed) throw notFound();
        const existing = read().feed_hash;
        if (op.rotate || !existing) token = randomBytes(32).toString('base64url');
        db.prepare('UPDATE integrations SET feed=?,feed_hash=?').run(
          JSON.stringify(op.value),
          token ? hash(token) : existing,
        );
        break;
      }
      case 'disableFeed':
        db.prepare('UPDATE integrations SET feed_hash=NULL').run();
        break;
      case 'mailbox':
        if (!config.inbound) throw notFound();
        db.prepare('UPDATE integrations SET mailbox_nonce=?').run(randomBytes(32).toString('hex'));
        break;
      case 'disableMailbox':
        db.prepare('UPDATE integrations SET mailbox_nonce=NULL').run();
        break;
    }
    return { settings: overview(), token };
  });
  app.get('/api/calendar/:file', { config: { public: true, costly: true } }, async (req, reply) => {
    reply.header('cache-control', 'private, no-store').header('referrer-policy', 'no-referrer');
    const { file } = req.params as { file: string };
    if (
      !config.calendarFeed ||
      !file.endsWith('.ics') ||
      hash(file.slice(0, -4)) !== read().feed_hash
    )
      throw notFound();
    return reply
      .type('text/calendar; charset=utf-8')
      .send(calendarFeed(db, now(), overview().feed));
  });
  if (config.smtp) {
    let running: Promise<void> | undefined;
    const tick = () => {
      if (!running)
        running = Promise.resolve()
          .then(async () => {
            const settings = overview();
            await runAgenda(app, settings.agenda, settings.mailbox);
          })
          .catch(() => app.log.error('Agenda scheduler failed'))
          .finally(() => {
            running = undefined;
          });
    };
    let timer: NodeJS.Timeout;
    app.addHook('onReady', async () => {
      tick();
      timer = setInterval(tick, 30000).unref();
    });
    app.addHook('onClose', async () => {
      clearInterval(timer);
      await running;
    });
  }
}
