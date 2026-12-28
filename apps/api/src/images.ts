import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { badRequest, notFound } from './errors.ts';
import { getTodo } from './todos.ts';
import { idParam } from './input.ts';
import { daysOf } from './events.ts';
import type { Db } from './db.ts';

const maxBytes = 12 * 1024 * 1024;
export const maxImages = 8;

// Restrict decoders before probing metadata. Strip EXIF and reject animated files.
export async function encodeImage(input: Buffer, restoring = false) {
  const webp =
    input.toString('latin1', 0, 4) === 'RIFF' && input.toString('latin1', 8, 12) === 'WEBP';
  const jpeg = input[0] === 255 && input[1] === 216 && input[2] === 255;
  const png = input.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'));
  if (!webp && (restoring || (!jpeg && !png))) throw badRequest('Unsupported image.');
  try {
    const source = sharp(input, { limitInputPixels: 50000000, failOn: 'warning' });
    const meta = await source.metadata();
    if (!['jpeg', 'png', 'webp'].includes(meta.format) || (meta.pages ?? 1) > 1) throw Error();
    if (restoring && (meta.width > 1920 || meta.height > 1920)) throw Error();
    const full = restoring
      ? input
      : await source
          .rotate()
          .resize(1920, 1920, { fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 84 })
          .toBuffer();
    const thumb = await sharp(full)
      .resize(240, 240, { fit: 'inside', withoutEnlargement: true })
      .webp()
      .toBuffer();
    return { full, thumb };
  } catch {
    throw badRequest('Invalid or oversized image.');
  }
}
export function insertImage(
  db: Db,
  id: string,
  task: string,
  image: { full: Buffer; thumb: Buffer },
) {
  db.prepare('INSERT INTO task_images (id,todo_id,full,thumb) VALUES(?,?,?,?)').run(
    id,
    task,
    image.full,
    image.thumb,
  );
}
export function registerImages(app: FastifyInstance) {
  const { db, now } = app.ctx;
  function changed(id: string) {
    const task = getTodo(db, id);
    db.prepare('UPDATE todos SET updated_at=? WHERE id=?').run(now().toISOString(), id);
    app.events.publish({
      days: daysOf(task.day),
      lists: !!task.listId,
      rules: false,
      settings: false,
      source: null,
    });
  }
  app.addContentTypeParser(
    ['image/png', 'image/jpeg', 'image/webp'],
    { parseAs: 'buffer', bodyLimit: maxBytes },
    (_req, body, done) => done(null, body),
  );
  app.post('/api/todos/:id/images', { bodyLimit: maxBytes }, async (req, reply) => {
    const task = idParam(req.params);
    getTodo(db, task);
    if (!Buffer.isBuffer(req.body)) throw badRequest('Expected an image.');
    const image = await encodeImage(req.body);
    const current = getTodo(db, task);
    if ((current.imageIds?.length ?? 0) >= maxImages) throw badRequest('Too many images.');
    const id = randomUUID();
    insertImage(db, id, task, image);
    changed(task);
    return reply.code(201).send({ id });
  });
  app.get('/api/images/:id', async (req, reply) => {
    const small = (req.query as { size?: string }).size === 'thumb';
    const found = db
      .prepare<[string], { todo_id: string; data: Buffer }>(
        'SELECT todo_id,' + (small ? 'thumb' : 'full') + ' AS data FROM task_images WHERE id=?',
      )
      .get(idParam(req.params));
    if (!found) throw notFound();
    getTodo(db, found.todo_id);
    return reply
      .header('cache-control', 'private, no-store')
      .header('cross-origin-resource-policy', 'same-origin')
      .type('image/webp')
      .send(found.data);
  });
  app.delete('/api/images/:id', async (req, reply) => {
    const id = idParam(req.params);
    const row = db
      .prepare<[string], { todo_id: string }>('SELECT todo_id FROM task_images WHERE id=?')
      .get(id);
    if (!row) throw notFound();
    getTodo(db, row.todo_id);
    db.prepare('DELETE FROM task_images WHERE id=?').run(id);
    changed(row.todo_id);
    return reply.code(204).send();
  });
}
