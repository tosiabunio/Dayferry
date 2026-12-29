import { calendarCodes } from '@dayferry/domain/holidays';
import {
  CHANGED_AT_HEADER,
  DAYS_RANGE_MAX,
  isCalendarDate,
  isTimeZone,
  LIST_NAME_MAX,
  TODO_TEXT_MAX,
} from '@dayferry/domain';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { badRequest, notFound } from './errors.ts';

export const repeatDays = z
  .array(z.int().min(0).max(6))
  .max(7)
  .refine((days) => new Set(days).size === days.length, 'Duplicate weekday');

export const dayLabel = z
  .strictObject({
    date: z
      .string()
      .refine(isCalendarDate)
      .refine((d) => d >= '0101-01-01' && d <= '9998-12-31'),
    title: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .regex(/^[^\r\n]+$/),
    kind: z.enum(['birthday', 'anniversary', 'custom']),
    yearly: z.boolean(),
  })
  .refine((l) => l.kind === 'custom' || l.yearly);
const size = z.enum(['s', 'm', 'l']);

export const settingsFields = z.strictObject({
  timezone: z.string().refine(isTimeZone, 'Not a timezone').optional(),
  theme: z.enum(['light', 'dark']).optional(),
  columns: z.union([z.literal(1), z.literal(3), z.literal(5), z.literal(7)]).optional(),
  textSize: size.optional(),
  spacing: size.optional(),
  showCompleted: z.boolean().optional(),
  ruledLines: z.boolean().optional(),
  polishHolidays: z.boolean().optional(),
  calendars: z
    .array(z.enum(calendarCodes))
    .max(5)
    .refine((a) => new Set(a.map((c) => c.split('.')[0])).size === a.length)
    .optional(),
  swipeTasks: z.boolean().optional(),
  bulletStyle: z.enum(['plain', 'circle', 'square', 'indent']).optional(),
  dayLabels: z.record(z.uuid(), dayLabel).optional(),
  startOn: z.enum(['today', 'yesterday']).optional(),
  accent: z
    .string()
    .regex(/^(#[0-9a-f]{6})?$/i, 'An accent is a colour like #e8743b, or empty')
    .optional(),
  listsCollapsed: z.boolean().optional(),
  listsHeight: z.int().min(80).max(2000).optional(),
});

/** A UUID, as the ids of rows are stored: in lower case. */
export const uuid = z.uuid().transform((id) => id.toLowerCase());

/** The name of a list or a tab: one line, trimmed, not empty. */
export const listName = z
  .string()
  .transform((s) => s.replace(/[\r\n\t]+/g, ' ').trim())
  .pipe(
    z
      .string()
      .min(1, 'A name needs some text')
      .max(LIST_NAME_MAX, `A name is at most ${LIST_NAME_MAX} characters`),
  );

/** A real calendar date written as `YYYY-MM-DD`. */
export const calendarDate = z.string().refine(isCalendarDate, 'Not a date (YYYY-MM-DD)');

/**
 * The text of a to-do: one line, trimmed. Line breaks become spaces, since a to-do is one line
 * and notes hold the rest.
 */
export const todoText = z
  .string()
  .transform((s) => s.replace(/[\r\n\t]+/g, ' ').trim())
  .pipe(
    z
      .string()
      .min(1, 'A to-do needs some text')
      .max(TODO_TEXT_MAX, `A to-do is at most ${TODO_TEXT_MAX} characters`),
  );

export const daysQuery = z
  .object({ from: calendarDate, to: calendarDate })
  .refine((q) => q.from <= q.to, 'from must not be after to')
  .refine(
    (q) => daysSpan(q.from, q.to) <= DAYS_RANGE_MAX,
    `At most ${DAYS_RANGE_MAX} days at a time`,
  );

function daysSpan(from: string, to: string): number {
  return (
    Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1
  );
}

/** Parses `value` or fails the request with 400 and what was wrong. */
export function parse<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issues = result.error.issues.map((i) => ({
    path: i.path.join('.'),
    message: i.message,
  }));
  throw badRequest(issues[0]?.message ?? 'Invalid input', issues);
}

/**
 * When the change in a request was made, from its `x-my2do-changed-at` header, or null without
 * one. A time ahead of the server's clock is taken as now: a device whose clock runs fast cannot
 * make its changes win over later ones.
 */
export function changedAt(req: FastifyRequest, now: Date): string | null {
  const value = req.headers[CHANGED_AT_HEADER];
  if (value === undefined) return null;
  const time =
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value) ? Date.parse(value) : NaN;
  if (Number.isNaN(time)) throw badRequest(`${CHANGED_AT_HEADER} is not a time`);
  return new Date(Math.min(time, now.getTime())).toISOString();
}

/** An id in the address: anything that is not a UUID cannot name a row, so it is not found. */
export function idParam(params: unknown): string {
  const result = z.object({ id: z.uuid() }).safeParse(params);
  if (!result.success) throw notFound();
  return result.data.id.toLowerCase();
}
