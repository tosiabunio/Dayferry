import { createHash, randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { getList } from './lists.ts';
import { idParam, parse } from './input.ts';
import { notFound } from './errors.ts';

const digest = (token: string) => createHash('sha256').update(token).digest('hex');
const options = z.strictObject({
  message: z.string().trim().max(500).default(''),
  days: z.int().min(1).max(365).nullable().default(7),
});
export function registerShares(app: FastifyInstance) {
  const { db, now, config } = app.ctx;
  const path = '/api/lists/:id/share';
  app.get(path, async (req, reply) => {
    const list = getList(db, idParam(req.params));
    const share = db
      .prepare(
        'SELECT message,expires_at AS expiresAt FROM list_shares WHERE list_id=? AND (expires_at IS NULL OR expires_at>?)',
      )
      .get(list.id, now().toISOString());
    return reply
      .header('Cache-Control', 'no-store')
      .send({ enabled: config.listSharing, share: share ?? null });
  });
  app.delete(path, async (req, reply) => {
    db.prepare('DELETE FROM list_shares WHERE list_id=?').run(idParam(req.params));
    return reply.code(204).send();
  });
  app.post(path, async (req, reply) => {
    if (!config.listSharing) throw notFound();
    const list = getList(db, idParam(req.params));
    const { message, days } = parse(options, req.body);
    const token = randomBytes(32).toString('base64url');
    const expiresAt =
      days === null ? null : new Date(now().getTime() + days * 86400000).toISOString();
    db.prepare(
      'INSERT OR REPLACE INTO list_shares (list_id,token_hash,message,expires_at) VALUES (?,?,?,?)',
    ).run(list.id, digest(token), message, expiresAt);
    return reply.header('Cache-Control', 'no-store').code(201).send({ token, expiresAt });
  });
  // Never put the secret in a request URL, referrer, or an offline snapshot.
  app.post('/api/shared', { config: { public: true }, bodyLimit: 1024 }, async (req, reply) => {
    reply.header('Cache-Control', 'no-store').header('X-Robots-Tag', 'noindex');
    const body = z.strictObject({ token: z.string().length(43) }).safeParse(req.body);
    if (!config.listSharing || !body.success) throw notFound();
    const row = db
      .prepare<[string, string], { list_id: string; message: string }>(
        'SELECT list_id,message FROM list_shares WHERE token_hash=? AND (expires_at IS NULL OR expires_at>?)',
      )
      .get(digest(body.data.token), now().toISOString());
    if (!row) throw notFound();
    const list = getList(db, row.list_id);
    const items = db
      .prepare<[string], { text: string; done: number }>(
        'SELECT text,done FROM todos WHERE list_id=? AND deleted_at IS NULL ORDER BY position,created_at,id',
      )
      .all(list.id);
    return {
      name: list.name,
      message: row.message,
      items: items.map((t) => ({ text: t.text, done: !!t.done })),
    };
  });
}
