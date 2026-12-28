import type { Settings } from '@dayferry/domain';
import type { FastifyInstance } from 'fastify';
import { sourceOf } from '../events.ts';
import { z } from 'zod';
import { parse, settingsFields, dayLabel, uuid } from '../input.ts';
import { getSettings, updateSettings } from '../settings.ts';

const patchBody = settingsFields
  .extend({ labelChange: z.strictObject({ id: uuid, value: dayLabel.nullable() }).optional() })
  .refine((b) => Object.keys(b).length > 0, 'Nothing to change');

export function registerSettingsRoutes(app: FastifyInstance): void {
  const { db } = app.ctx;
  app.get('/api/settings', async (): Promise<Settings> => getSettings(db));
  app.patch('/api/settings', async (req): Promise<Settings> => {
    const { labelChange, ...patch } = parse(patchBody, req.body);
    // Merge one label against the latest state, including on offline replay.
    const settings = db
      .transaction(() => {
        if (labelChange) {
          const labels = getSettings(db).dayLabels;
          if (labelChange.value) labels[labelChange.id] = labelChange.value;
          else delete labels[labelChange.id];
          patch.dayLabels = labels;
        }
        return updateSettings(db, patch);
      })
      .immediate();
    app.events.publish({
      days: [],
      lists: false,
      rules: false,
      settings: true,
      source: sourceOf(req),
    });
    return settings;
  });
}
