import { hashToken as hash } from './auth.ts';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createTransport } from 'nodemailer';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { todayIn, rowKind, weekday, checklist, type Agenda } from '@dayferry/domain';
import { rollOver } from './rollover.ts';
import { generateInstances } from './rules.ts';
import { createTodo, todosOnDays } from './todos.ts';
import { getSettings } from './settings.ts';
import { parse, todoText } from './input.ts';
import { notFound, HttpError } from './errors.ts';
import type { Config } from './config.ts';

// The database alone cannot recover the reply address. Rotation replaces the nonce.
export function address(config: Config, nonce: string | null) {
  const inbound = config.inbound;
  if (!inbound || !nonce) return null;
  const token = createHmac('sha256', inbound.secret).update(nonce).digest('hex').slice(0, 48);
  return 'tasks+' + token + '@' + inbound.domain;
}
const envelope = z.strictObject({
  id: z.string().trim().min(1).max(512),
  from: z.email(),
  to: z.email(),
  verified: z.literal(true),
  subject: z.string().max(1100),
  text: z.string().max(50000),
  reply: z.boolean().default(false),
  multiple: z.boolean().default(false),
});
export function registerMailbox(app: FastifyInstance) {
  const { config, db, now } = app.ctx;
  app.post(
    '/api/incoming',
    { bodyLimit: 65536, config: { public: true, costly: true } },
    async (req) => {
      const secret = req.headers['x-dayferry-webhook'];
      if (
        !config.inbound ||
        typeof secret !== 'string' ||
        !timingSafeEqual(Buffer.from(hash(secret)), Buffer.from(hash(config.inbound.secret)))
      )
        throw notFound();
      const mail = parse(envelope, req.body);
      const nonce = db
        .prepare<[], { mailbox_nonce: string | null }>('SELECT mailbox_nonce FROM integrations')
        .get()!.mailbox_nonce;
      if (
        mail.from.toLowerCase() !== config.allowedEmail ||
        mail.to.toLowerCase() !== address(config, nonce)
      )
        throw notFound();
      const at = now();
      const day = todayIn(getSettings(db).timezone, at);
      const lines = mail.text.split(/\r?\n/);
      const quote = lines.findIndex((line) =>
        /^\s*(>|On .+ wrote:|W dniu .+ pisze:|Dnia .+ napisał.*:|--\s*$|-{2,}\s*(Original Message|Wiadomość oryginalna)|From:|Od:)/i.test(
          line,
        ),
      );
      const body = lines
        .slice(0, quote < 0 ? undefined : quote)
        .join('\n')
        .trim();
      const many = mail.reply || mail.multiple;
      const titles = parse(
        z.array(todoText).min(1).max(25),
        many ? body.split('\n').filter((t) => t.trim()) : [mail.subject],
      );
      const count = db
        .transaction(() => {
          const key = hash(mail.id);
          if (db.prepare('SELECT 1 FROM incoming_mail WHERE message_hash=?').get(key)) return 0;
          const recent = db
            .prepare<[number], { n: number }>(
              'SELECT count(*) n FROM incoming_mail WHERE received_at>?',
            )
            .get(at.getTime() - 3600000)!;
          if (recent.n >= 30) throw new HttpError(429, 'Hourly mail limit reached');
          db.prepare('INSERT INTO incoming_mail VALUES(?,?)').run(key, at.getTime());
          for (const text of titles) createTodo(db, { day, text, notes: many ? '' : body }, at);
          return titles.length;
        })
        .immediate();
      if (count)
        app.events.publish({
          days: [day],
          lists: false,
          rules: false,
          settings: false,
          source: null,
        });
      return { count };
    },
  );
}

const escapeHtml = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
export async function sendAgenda(
  app: FastifyInstance,
  a: Agenda,
  replyTo: string | null,
  test = false,
) {
  const { db, config, now } = app.ctx;
  const smtp = config.smtp!;
  const at = now();
  const day = todayIn(getSettings(db).timezone, at);
  const days = [...rollOver(db, day, at), ...generateInstances(db, day, day, at)];
  if (days.length)
    app.events.publish({
      days: [...new Set(days)],
      lists: false,
      rules: false,
      settings: false,
      source: null,
    });
  const lines: string[] = [];
  let heading = '',
    count = 0;
  for (const t of todosOnDays(db, day, day)) {
    if (rowKind(t.text) === 'heading') {
      heading = t.text.slice(2);
      continue;
    }
    if (
      rowKind(t.text) !== 'todo' ||
      (t.done ? !a.completed : !a.open) ||
      (t.ruleId && !a.recurring)
    )
      continue;
    if (heading) {
      lines.push('\n' + heading);
      heading = '';
    }
    const items = checklist(t.notes);
    const progress = items.length
      ? ' · ' + items.filter((i) => i.checked).length + '/' + items.length
      : '';
    lines.push((t.done ? '✓ ' : '○ ') + t.text + progress + (t.ruleId ? ' ↻' : ''));
    if (a.notes && t.notes) lines.push(t.notes);
    count++;
  }
  if (!count && !a.empty && !test) return false;
  const pl = a.language === 'pl';
  if (!count) lines.push(pl ? 'Brak zadań na dziś.' : 'No tasks today.');
  const subject =
    (test ? '[Test] ' : '') + 'Dayferry · ' + (pl ? 'Plan dnia' : 'Daily agenda') + ' · ' + day;
  const link = pl ? 'Otwórz Dayferry' : 'Open Dayferry';
  const body = lines.join('\n');
  const transport = createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.port === 465,
    requireTLS: config.appEnv === 'production' && smtp.port !== 465,
    ...(smtp.auth ? { auth: smtp.auth } : {}),
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  try {
    await transport.sendMail({
      from: smtp.from,
      to: config.allowedEmail!,
      ...(replyTo ? { replyTo } : {}),
      subject,
      text: body + '\n\n' + link + ' ' + config.publicUrl,
      html:
        '<h2>' +
        subject +
        '</h2><p>' +
        escapeHtml(body).replaceAll('\n', '<br>') +
        '</p><a href="' +
        escapeHtml(config.publicUrl!) +
        '">' +
        link +
        '</a>',
    });
  } finally {
    transport.close();
  }
  return true;
}

// Claim a local date before SMTP. A crash with unknown delivery stays claimed;
// SMTP failures can be retried, but never start a second run for a repeated hour.
export async function runAgenda(app: FastifyInstance, a: Agenda, mailbox: string | null) {
  const { db, now, config } = app.ctx;
  if (!a.enabled || !config.smtp) return;
  const at = now(),
    timeZone = getSettings(db).timezone,
    day = todayIn(timeZone, at);
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
  }).format(at);
  if (!a.weekdays.includes(weekday(day)) || time < a.time) return;
  const claim = db
    .prepare<[string, number], { attempts: number }>(
      "INSERT INTO agenda_runs VALUES(?,1,NULL,'sending') ON CONFLICT(day) DO UPDATE SET attempts=attempts+1,state='sending',retry_at=NULL WHERE state='failed' AND attempts<3 AND retry_at<=? RETURNING attempts",
    )
    .get(day, at.getTime());
  if (!claim) return;
  let sent: boolean;
  try {
    sent = await sendAgenda(app, a, mailbox);
  } catch {
    db.prepare("UPDATE agenda_runs SET state='failed',retry_at=? WHERE day=?").run(
      now().getTime() + claim.attempts * 300000,
      day,
    );
    db.prepare('UPDATE integrations SET last_error=?').run(now().toISOString());
    return;
  }
  // Persist success separately so a database failure after SMTP acceptance
  // cannot put an already delivered message back into the retry queue.
  db.transaction(() => {
    db.prepare('UPDATE agenda_runs SET state=? WHERE day=?').run(sent ? 'sent' : 'empty', day);
    if (sent)
      db.prepare('UPDATE integrations SET last_sent=?,last_error=NULL').run(now().toISOString());
  })();
}
