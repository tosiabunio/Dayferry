import { EVERY_MAX, RECURRENCE_UNITS, positionAfter, type ImportPreview } from '@dayferry/domain';
import { randomUUID } from 'node:crypto';
import { encodeImage, maxImages, insertImage } from './images.ts';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { highlight } from './highlight.ts';
import type { Db } from './db.ts';
import { badRequest, conflict } from './errors.ts';
import { calendarDate, repeatDays, listName, settingsFields, todoText, uuid } from './input.ts';
import { currentVersion } from './migrate.ts';
import { getSettings, updateSettings } from './settings.ts';

const date = z.iso.datetime({ precision: 3 });
const base = { id: uuid, createdAt: date, updatedAt: date, deletedAt: date.nullable() };
const position = z
  .string()
  .regex(/^[A-Za-z][0-9A-Za-z]+$/)
  .refine((key) => {
    try {
      positionAfter(key);
      return true;
    } catch {
      return false;
    }
  }, 'Invalid position');
const named = { ...base, name: listName, position };
const fileSchema = z.strictObject({
  app: z.enum(['dayferry', 'my2do']),
  exportedAt: date,
  schemaVersion: z.string(),
  settings: settingsFields.required().extend({
    calendars: settingsFields.shape.calendars.default([]),
    polishHolidays: z.boolean().default(true),
    swipeTasks: z.boolean().default(false),
    bulletStyle: settingsFields.shape.bulletStyle.default('plain'),
    dayLabels: settingsFields.shape.dayLabels.default({}),
  }),
  tabs: z.array(z.strictObject(named)),
  lists: z.array(z.strictObject({ ...named, tabId: uuid })),
  rules: z.array(
    z
      .strictObject({
        ...base,
        text: todoText,
        unit: z.enum(RECURRENCE_UNITS),
        highlight,
        resetChecks: z.boolean().optional(),
        notes: z.string().max(50000).default(''),
        weekdays: repeatDays.default([]),
        anchorDay: z.int().min(1).max(31).nullable().default(null),
        every: z.int().min(1).max(EVERY_MAX),
        startDate: calendarDate,
        endDate: calendarDate.nullable(),
      })
      .refine((r) => !r.weekdays.length || r.unit === 'week', 'Weekdays require a weekly rule')
      .refine(
        (r) => !r.anchorDay || r.unit === 'month' || r.unit === 'year',
        'Invalid monthly anchor',
      )
      .refine((r) => !r.endDate || r.endDate >= r.startDate, 'Invalid recurrence range'),
  ),
  todos: z.array(
    z
      .strictObject({
        ...base,
        position,
        text: todoText,
        highlight,
        notes: z.string().max(50000),
        images: z
          .array(
            z
              .base64()
              .min(4)
              .max(8 * 1024 * 1024),
          )
          .max(maxImages)
          .optional(),
        done: z.boolean(),
        doneAt: date.nullable(),
        day: calendarDate.nullable(),
        listId: uuid.nullable(),
        ruleId: uuid.nullable(),
        occurrence: calendarDate.nullable(),
      })
      .refine(
        (t) =>
          (t.day === null) !== (t.listId === null) &&
          (t.ruleId === null) === (t.occurrence === null) &&
          t.done === (t.doneAt !== null),
        'Invalid task location, recurrence or completion',
      ),
  ),
});
const request = z.strictObject({
  file: fileSchema,
  preferences: z.boolean(),
  confirmation: z.string().length(64).optional(),
});
type Backup = z.infer<typeof fileSchema>;

function validateLinks(file: Backup) {
  const ids = new Set<string>();
  for (const rows of [file.tabs, file.lists, file.rules, file.todos])
    for (const row of rows) {
      if (ids.has(row.id)) throw badRequest('Duplicate ID in backup.');
      ids.add(row.id);
    }
  const tabs = new Set(file.tabs.map((t) => t.id));
  const lists = new Set(file.lists.map((l) => l.id));
  const rules = new Set(file.rules.map((r) => r.id));
  const seen = new Set<string>();
  for (const l of file.lists)
    if (!tabs.has(l.tabId)) throw badRequest('A list refers to a missing tab.');
  for (const t of file.todos) {
    if (t.listId && !lists.has(t.listId)) throw badRequest('A task refers to a missing list.');
    if (t.ruleId) {
      if (!rules.has(t.ruleId)) throw badRequest('A task refers to a missing rule.');
      const key = t.ruleId + t.occurrence;
      if (seen.has(key)) throw badRequest('Duplicate recurring occurrence.');
      seen.add(key);
    }
  }
}

function additions(db: Db, file: Backup) {
  const existing = new Set(
    db
      .prepare<[], { id: string }>(
        'SELECT id FROM tabs UNION ALL SELECT id FROM lists UNION ALL SELECT id FROM recurring_rules UNION ALL SELECT id FROM todos',
      )
      .all()
      .map((row) => row.id),
  );
  const fresh = (row: { id: string }) => !existing.has(row.id);
  const tabs = file.tabs.filter(fresh);
  const rules = file.rules.filter(fresh);
  // A local deletion must not be undone by restoring an older backup.
  const targetTabs = new Set(
    db
      .prepare<[], { id: string }>('SELECT id FROM tabs WHERE deleted_at IS NULL')
      .all()
      .map((r) => r.id),
  );
  // Keep the hierarchy of newly imported tombstones, too.
  for (const t of tabs) targetTabs.add(t.id);
  const lists = file.lists.filter((l) => fresh(l) && targetTabs.has(l.tabId));
  const targets = new Set(
    db
      .prepare<[], { id: string }>(
        'SELECT lists.id FROM lists JOIN tabs ON tabs.id=lists.tab_id WHERE lists.deleted_at IS NULL AND tabs.deleted_at IS NULL',
      )
      .all()
      .map((r) => r.id),
  );
  for (const l of lists) targets.add(l.id);
  const occurrences = new Set(
    db
      .prepare<[], { key: string }>(
        'SELECT rule_id || occurrence AS key FROM todos WHERE rule_id IS NOT NULL',
      )
      .all()
      .map((r) => r.key),
  );
  const validRules = new Set(
    db
      .prepare<[], { id: string }>('SELECT id FROM recurring_rules WHERE deleted_at IS NULL')
      .all()
      .map((r) => r.id),
  );
  for (const r of rules) validRules.add(r.id);
  const todos = file.todos.filter(
    (t) =>
      fresh(t) &&
      (!t.listId || targets.has(t.listId)) &&
      (!t.ruleId || (validRules.has(t.ruleId) && !occurrences.has(t.ruleId + t.occurrence))),
  );
  return { tabs, lists, rules, todos };
}

function insert(db: Db, rows: ReturnType<typeof additions>, now: string) {
  const tab = db.prepare(
    'INSERT INTO tabs(id,name,position,created_at,updated_at,deleted_at) VALUES(?,?,?,?,?,?)',
  );
  for (const t of rows.tabs)
    tab.run(t.id, t.name, t.position, t.createdAt, t.updatedAt, t.deletedAt);
  const list = db.prepare(
    'INSERT INTO lists(id,tab_id,name,position,created_at,updated_at,deleted_at) VALUES(?,?,?,?,?,?,?)',
  );
  for (const l of rows.lists)
    list.run(l.id, l.tabId, l.name, l.position, l.createdAt, l.updatedAt, l.deletedAt);
  const rule = db.prepare(
    'INSERT INTO recurring_rules(id,text,unit,every,start_date,end_date,created_at,updated_at,deleted_at,notes,weekdays,anchor_day,highlight,reset_checks) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
  );
  for (const r of rows.rules)
    rule.run(
      r.id,
      r.text,
      r.unit,
      r.every,
      r.startDate,
      r.endDate,
      r.createdAt,
      r.updatedAt,
      r.deletedAt,
      r.notes,
      JSON.stringify(r.weekdays),
      r.anchorDay,
      r.highlight ?? null,
      Number(!!r.resetChecks),
    );
  const task = db.prepare(
    'INSERT INTO todos(id,text,notes,done,done_at,day,list_id,position,rule_id,occurrence,created_at,updated_at,edited_at,deleted_at,highlight) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
  );
  for (const t of rows.todos)
    task.run(
      t.id,
      t.text,
      t.notes,
      Number(t.done),
      t.doneAt,
      t.day,
      t.listId,
      t.position,
      t.ruleId,
      t.occurrence,
      t.createdAt,
      t.updatedAt,
      // A backup from a fast clock must not block later edits.
      t.updatedAt > now ? now : t.updatedAt,
      t.deletedAt,
      t.highlight ?? null,
    );
  if (rows.rules.length) db.prepare('UPDATE settings SET generated_until = NULL WHERE id=1').run();
}

export async function importBackup(db: Db, body: unknown, apply: boolean, now: Date) {
  const parsed = request.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0]!;
    throw badRequest('Invalid Dayferry backup at ' + issue.path.join('.') + '.');
  }
  const { file, preferences, confirmation } = parsed.data;
  // Agent tokens and history are private to the server and never part of a JSON backup.
  if (
    file.schemaVersion !== currentVersion(db) &&
    ![
      '0004_rollover_origin',
      '0005_agent_access',
      '0006_repeating_tasks',
      '0007_calendar',
      '0008_highlights',
      '0009_images',
      '0010_routines_and_shares',
    ].includes(file.schemaVersion)
  )
    throw badRequest('Unsupported backup version.');
  validateLinks(file);
  const images = new Map<string, Awaited<ReturnType<typeof encodeImage>>[]>();
  for (const task of file.todos) {
    if (!task.images?.length) continue;
    const encoded = [];
    for (const data of task.images)
      encoded.push(await encodeImage(Buffer.from(data, 'base64'), true));
    images.set(task.id, encoded);
  }
  return db
    .transaction(() => {
      const rows = additions(db, file);
      const { tabs, lists, rules, todos } = rows;
      const current = getSettings(db);
      const labels = Object.fromEntries(
        Object.entries(file.settings.dayLabels).filter(([id]) => !current.dayLabels[id]),
      );
      const labelCount = Object.keys(labels).length;
      const added = [...tabs, ...lists, ...rules, ...todos];
      const preview: ImportPreview = {
        confirmation: createHash('sha256')
          .update(
            JSON.stringify([
              file,
              preferences,
              preferences ? current : null,
              Object.keys(labels),
              added.map((r) => r.id),
            ]),
          )
          .digest('hex'),
        exportedAt: file.exportedAt,
        preferences,
        tabs: tabs.length,
        lists: lists.length,
        rules: rules.length,
        labels: labelCount,
        todos: todos.length,
        deleted: added.filter((row) => row.deletedAt).length,
        skipped:
          Object.keys(file.settings.dayLabels).length -
          labelCount +
          file.tabs.length +
          file.lists.length +
          file.rules.length +
          file.todos.length -
          added.length,
      };
      if (apply) {
        if (confirmation !== preview.confirmation)
          throw conflict('Import changed. Preview the file again.');
        insert(db, rows, now.toISOString());
        for (const todo of todos)
          for (const image of images.get(todo.id) ?? [])
            insertImage(db, randomUUID(), todo.id, image);
        if (preferences || labelCount)
          updateSettings(db, {
            ...(preferences ? file.settings : {}),
            dayLabels: { ...current.dayLabels, ...labels },
          });
      }
      return { preview, days: [...new Set(todos.flatMap((t) => (t.day ? [t.day] : [])))] };
    })
    .immediate();
}
