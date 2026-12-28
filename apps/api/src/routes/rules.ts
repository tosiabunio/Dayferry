import { EVERY_MAX, RECURRENCE_UNITS, todayIn, type Rule } from '@dayferry/domain';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { highlight } from '../highlight.ts';
import { sourceOf } from '../events.ts';
import { calendarDate, changedAt, idParam, parse, todoText, repeatDays, uuid } from '../input.ts';
import { createRule, deleteRule, listRules, ruleExists, updateRule } from '../rules.ts';
import { getSettings } from '../settings.ts';

const unit = z.enum(RECURRENCE_UNITS);
const every = z.int().min(1).max(EVERY_MAX);

const createBody = z.strictObject({
  id: uuid.optional(),
  sourceTodoId: uuid.optional(),
  highlight,
  resetChecks: z.boolean().optional(),
  notes: z.string().max(50000).optional(),
  weekdays: repeatDays.optional(),
  text: todoText,
  unit,
  every,
  startDate: calendarDate,
  endDate: calendarDate.nullable().optional(),
});

const updateBody = z
  .strictObject({
    text: todoText.optional(),
    highlight,
    resetChecks: z.boolean().optional(),
    notes: z.string().max(50000).optional(),
    weekdays: repeatDays.optional(),
    scope: z.enum(['all', 'future']).optional(),
    fromOccurrence: calendarDate.optional(),
    splitId: uuid.optional(),
    unit: unit.optional(),
    every: every.optional(),
    startDate: calendarDate.optional(),
    endDate: calendarDate.nullable().optional(),
  })
  .refine(
    (b) => Object.keys(b).some((key) => !['scope', 'fromOccurrence', 'splitId'].includes(key)),
    'Nothing to change',
  );

export function registerRuleRoutes(app: FastifyInstance): void {
  const { db, now } = app.ctx;
  const today = () => todayIn(getSettings(db).timezone, now());

  /** Tells the other tabs that the rules changed, and the days their to-dos are on. */
  const changed = (req: FastifyRequest, days: string[], lists = false) =>
    app.events.publish({ days, lists, rules: true, settings: false, source: sourceOf(req) });

  app.get('/api/rules', async (): Promise<Rule[]> => listRules(db));

  app.post('/api/rules', async (req, reply): Promise<Rule> => {
    const { endDate, ...body } = parse(createBody, req.body);
    // Sent again after its answer was lost, it finds the rule there already.
    const again = body.id !== undefined && ruleExists(db, body.id);
    const { rule, days } = createRule(
      db,
      { ...body, endDate: endDate ?? null },
      today(),
      now(),
      changedAt(req, now()),
    );
    if (again) return rule;
    changed(req, days, !!body.sourceTodoId);
    reply.status(201);
    return rule;
  });

  app.patch('/api/rules/:id', async (req): Promise<Rule> => {
    const id = idParam(req.params);
    const patch = parse(updateBody, req.body);
    const { rule, days, lists } = updateRule(db, id, patch, today(), now());
    changed(req, days, lists);
    return rule;
  });

  app.delete('/api/rules/:id', async (req, reply) => {
    const { days, lists } = deleteRule(db, idParam(req.params), today(), now());
    changed(req, days, lists);
    return reply.status(204).send();
  });
}
