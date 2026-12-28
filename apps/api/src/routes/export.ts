import { sourceOf } from '../events.ts';
import { importBackup } from '../import.ts';
import { IMPORT_LIMIT, todayIn } from '@dayferry/domain';
import type { FastifyInstance } from 'fastify';
import { tasksCsv } from '../csv.ts';
import { exportAll } from '../export.ts';

export function registerExportRoutes(app: FastifyInstance): void {
  const { db, now } = app.ctx;
  const options = { bodyLimit: IMPORT_LIMIT + 1024 };
  app.post('/api/import/preview', options, async (req, reply) => {
    reply.header('cache-control', 'no-store');
    return (await importBackup(db, req.body, false, now())).preview;
  });
  app.post('/api/import', options, async (req, reply) => {
    reply.header('cache-control', 'no-store');
    const { preview, days } = await importBackup(db, req.body, true, now());
    app.events.publish({
      days,
      lists: true,
      rules: preview.rules > 0,
      settings: preview.preferences || preview.labels > 0,
      source: sourceOf(req),
    });
    return preview;
  });
  app.get('/api/export.csv', async (_req, reply) => {
    const at = now();
    const file = exportAll(db, at, false);
    return reply
      .header('cache-control', 'no-store')
      .type('text/csv; charset=utf-8')
      .header(
        'content-disposition',
        `attachment; filename="dayferry-${todayIn(file.settings.timezone, at)}.csv"`,
      )
      .send(tasksCsv(file));
  });
  // A file to save, named for the day it was made in the owner's timezone.
  app.get('/api/export', async (_req, reply) => {
    const at = now();
    const file = exportAll(db, at);
    return reply
      .header('content-type', 'application/json; charset=utf-8')
      .header(
        'content-disposition',
        `attachment; filename="dayferry-${todayIn(file.settings.timezone, at)}.json"`,
      )
      .header('cache-control', 'no-store')
      .send(JSON.stringify(file, null, 2));
  });
}
