import {
  addDays,
  setChecked,
  dateParts,
  nextOccurrences,
  occurrences,
  positionAfter,
  type Highlight,
  type CalendarDate,
  type RecurrenceUnit,
  type Rule,
} from '@dayferry/domain';
import { randomUUID } from 'node:crypto';
import { stamp, type Db } from './db.ts';
import { getTodo } from './todos.ts';
import { badRequest, conflict, notFound } from './errors.ts';

/**
 * Repeating to-dos. Each date of a rule gets a real to-do, made by the server when a day in
 * range is first asked for, never for a day before today. `(rule_id, occurrence)` is unique, so
 * making them again makes no second copy, and a deleted one keeps its row, so it does not come
 * back. From then on each to-do is on its own: edited, moved, done, or rolled over alone.
 *
 * `settings.generated_until` says how far ahead the to-dos of every rule exist; a new or changed
 * rule fills in its own up to there at once.
 */

/** How far ahead of today rules make their to-dos, however far ahead the days asked for are. */
export const GENERATE_AHEAD_DAYS = 731;

export interface RuleRow {
  id: string;
  text: string;
  unit: RecurrenceUnit;
  every: number;
  highlight: Highlight | null;
  reset_checks: number;
  notes: string;
  weekdays: string;
  anchor_day: number | null;
  split_from: string | null;
  start_date: string;
  end_date: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export const toRule = (row: RuleRow): Rule => ({
  id: row.id,
  text: row.text,
  unit: row.unit,
  every: row.every,
  highlight: row.highlight,
  ...(row.reset_checks ? { resetChecks: true } : {}),
  notes: row.notes,
  weekdays: JSON.parse(row.weekdays) as number[],
  anchorDay: row.anchor_day,
  startDate: row.start_date,
  endDate: row.end_date,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

/** Every rule that is not deleted, oldest first. */
export function listRules(db: Db): Rule[] {
  return db
    .prepare<[], RuleRow>(
      'SELECT * FROM recurring_rules WHERE deleted_at IS NULL ORDER BY created_at, id',
    )
    .all()
    .map(toRule);
}

/** Whether a repeating to-do with this id was ever made, deleted or not. */
export const ruleExists = (db: Db, id: string): boolean => ruleRow(db, id) !== undefined;

function ruleRow(db: Db, id: string): RuleRow | undefined {
  return db.prepare<[string], RuleRow>('SELECT * FROM recurring_rules WHERE id = ?').get(id);
}

/** A rule that is not deleted, or 404. */
export function getRule(db: Db, id: string): Rule {
  const row = ruleRow(db, id);
  if (!row || row.deleted_at) throw notFound('No such repeating to-do');
  return toRule(row);
}

const occurrenceNotes = (rule: Rule) =>
  rule.resetChecks ? setChecked(rule.notes ?? '', 'all', false) : (rule.notes ?? '');
const generatedUntil = (db: Db): CalendarDate | null =>
  db
    .prepare<[], { generated_until: string | null }>(
      'SELECT generated_until FROM settings WHERE id = 1',
    )
    .get()?.generated_until ?? null;

/**
 * Makes the to-dos of a rule for these dates, each at the end of its day, leaving out dates
 * that have one already, deleted or not. Returns the days that got one.
 */
function addInstances(db: Db, rule: Rule, dates: CalendarDate[], at: string): CalendarDate[] {
  const exists = db.prepare<[string, string], { id: string }>(
    'SELECT id FROM todos WHERE rule_id = ? AND occurrence = ?',
  );
  const last = db.prepare<[string], { position: string }>(
    `SELECT position FROM todos WHERE day = ? AND deleted_at IS NULL
      ORDER BY position DESC, created_at DESC, id DESC LIMIT 1`,
  );
  const insert = db.prepare(
    `INSERT INTO todos (id, text, day, position, rule_id, occurrence, created_at, updated_at, notes, highlight)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const added: CalendarDate[] = [];
  for (const day of dates) {
    if (exists.get(rule.id, day)) continue;
    const position = positionAfter(last.get(day)?.position ?? null);
    insert.run(
      randomUUID(),
      rule.text,
      day,
      position,
      rule.id,
      day,
      at,
      at,
      occurrenceNotes(rule),
      rule.highlight ?? null,
    );
    added.push(day);
  }
  return added;
}

/**
 * The to-dos of a rule from today on that are still as it made them: not done, not deleted,
 * not edited, and on their own date. These follow a change to the rule; any other is the
 * owner's now and stays.
 */
function untouched(db: Db, rule: Rule, today: CalendarDate): { id: string; occurrence: string }[] {
  return db
    .prepare<
      [string, string, string, string, Highlight | null],
      { id: string; occurrence: string }
    >(
      `SELECT id, occurrence FROM todos
        WHERE rule_id = ? AND occurrence >= ? AND text = ?
          AND deleted_at IS NULL AND done = 0 AND notes = ? AND highlight IS ? AND day = occurrence
          AND NOT EXISTS (SELECT 1 FROM task_images WHERE todo_id=todos.id)`,
    )
    .all(rule.id, today, rule.text, occurrenceNotes(rule), rule.highlight ?? null);
}

/**
 * Makes the to-dos of every rule up to `to`, or as far as `GENERATE_AHEAD_DAYS` allows, from
 * today on. Days already done are not looked at again. Returns the days that got to-dos.
 */
export function generateInstances(
  db: Db,
  today: CalendarDate,
  to: CalendarDate,
  now: Date,
): CalendarDate[] {
  const horizon = addDays(today, GENERATE_AHEAD_DAYS);
  const until = to < horizon ? to : horizon;
  return db
    .transaction((): CalendarDate[] => {
      const done = generatedUntil(db);
      const from = done !== null && done >= today ? addDays(done, 1) : today;
      if (from > until) return [];
      const at = stamp(now);
      const days = new Set<CalendarDate>();
      for (const rule of listRules(db))
        for (const day of addInstances(db, rule, occurrences(rule, from, until), at)) days.add(day);
      db.prepare('UPDATE settings SET generated_until = ? WHERE id = 1').run(until);
      return [...days].sort();
    })
    .immediate();
}

export interface RuleInput {
  highlight?: Highlight | null | undefined;
  resetChecks?: boolean | undefined;
  notes?: string | undefined;
  weekdays?: number[] | undefined;
  text: string;
  unit: RecurrenceUnit;
  every: number;
  startDate: CalendarDate;
  endDate: CalendarDate | null;
}

/** Any of a rule's fields; those left out stay as they are. */
export type RulePatch = { [K in keyof RuleInput]?: RuleInput[K] | undefined };

function assertSpan(rule: RuleInput): void {
  if (rule.unit !== 'week' && rule.weekdays?.length)
    throw badRequest('Choose weekdays only for weekly rules');
  if (rule.endDate !== null && rule.endDate < rule.startDate)
    throw badRequest('The end date is before the start date');
}

/**
 * Adds a rule and makes its to-dos as far ahead as those of the other rules. Sent again with
 * the same id, because its answer was lost, the request gets the rule as it is.
 */
export function createRule(
  db: Db,
  input: RuleInput & { id?: string | undefined; sourceTodoId?: string | undefined },
  today: CalendarDate,
  now: Date,
  editedAt: string | null = null,
): { rule: Rule; days: CalendarDate[] } {
  assertSpan(input);
  return db
    .transaction(() => {
      const id = input.id?.toLowerCase() ?? randomUUID();
      const existing = ruleRow(db, id);
      if (existing) return { rule: toRule(existing), days: [] };
      const at = stamp(now);
      const source = input.sourceTodoId ? getTodo(db, input.sourceTodoId) : null;
      if (
        source &&
        editedAt &&
        db.prepare('SELECT 1 FROM todos WHERE id=? AND edited_at>?').get(source.id, editedAt)
      )
        throw conflict('This task changed on another device. Reopen it before converting.');
      if (source?.ruleId) throw conflict('This task already repeats.');
      db.prepare(
        `INSERT INTO recurring_rules
           (id,text,unit,every,start_date,end_date,created_at,updated_at,notes,weekdays,highlight,reset_checks)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      ).run(
        id,
        input.text,
        input.unit,
        input.every,
        input.startDate,
        input.endDate,
        at,
        at,
        input.notes ?? source?.notes ?? '',
        JSON.stringify(input.weekdays ?? []),
        input.highlight === undefined ? (source?.highlight ?? null) : input.highlight,
        Number(!!input.resetChecks),
      );
      const rule = getRule(db, id);
      const until = generatedUntil(db);
      const changed = new Set<string>();
      const [first] = nextOccurrences(rule, rule.startDate, 1);
      if (!first) throw badRequest('No date matches this schedule.');
      if (source) {
        if (source.day) changed.add(source.day);
        changed.add(first);
        const last = db
          .prepare<[string], { position: string }>(
            'SELECT position FROM todos WHERE day=? AND deleted_at IS NULL ORDER BY position DESC LIMIT 1',
          )
          .get(first);
        const position =
          source.day === first ? source.position : positionAfter(last?.position ?? null);
        db.prepare(
          `UPDATE todos SET rule_id=?,occurrence=?,day=?,list_id=NULL,position=?,text=?,notes=?,highlight=?,updated_at=?,edited_at=?,rolled_from=NULL WHERE id=?`,
        ).run(
          id,
          first,
          first,
          position,
          rule.text,
          rule.notes,
          rule.highlight,
          at,
          editedAt ?? at,
          source.id,
        );
      }
      if (until)
        for (const d of addInstances(db, rule, occurrences(rule, today, until), at)) changed.add(d);
      return { rule, days: [...changed].sort() };
    })
    .immediate();
}

type ScopedPatch = RulePatch & {
  scope?: 'future' | 'all' | undefined;
  fromOccurrence?: string | undefined;
  splitId?: string | undefined;
};

/** A future edit creates an independent tail. Transfer exceptions and deletion
 * markers as well, so regeneration cannot produce a second copy. */
function split(db: Db, old: Rule, from: string, id: string, at: string) {
  const before = addDays(from, -1);
  db.prepare(
    `INSERT INTO recurring_rules
    (id,text,unit,every,start_date,end_date,created_at,updated_at,notes,weekdays,anchor_day,highlight,reset_checks,split_from)
    SELECT ?,text,unit,every,?,end_date,?,?,notes,weekdays,anchor_day,highlight,reset_checks,id FROM recurring_rules WHERE id=?`,
  ).run(id, from, at, at, old.id);
  db.prepare('UPDATE recurring_rules SET end_date=?,updated_at=? WHERE id=?').run(
    before,
    at,
    old.id,
  );
  db.prepare('UPDATE todos SET rule_id=? WHERE rule_id=? AND occurrence>=?').run(id, old.id, from);
}

export function updateRule(db: Db, id: string, patch: ScopedPatch, today: CalendarDate, now: Date) {
  return db
    .transaction(() => {
      const old = getRule(db, id);
      const at = stamp(now);
      const from = patch.fromOccurrence;
      const days = new Set<string>();
      let lists = false;
      let target = id;
      if (from) {
        if (patch.scope !== 'future' || !patch.splitId)
          throw badRequest('A future edit needs a split ID and date.');
        const existing = ruleRow(db, patch.splitId);
        if (existing) {
          if (existing.split_from !== id || existing.deleted_at)
            throw conflict('Split ID already used.');
          return { rule: toRule(existing), days: [], lists: false };
        }
        if (from < old.startDate || !occurrences(old, from, from).length)
          throw badRequest('Choose an occurrence of this series.');
        if (patch.startDate && patch.startDate < from)
          throw badRequest('The new series cannot precede this occurrence.');
        if (from > old.startDate) {
          target = patch.splitId;
          split(db, old, from, target, at);
          for (const row of db
            .prepare<[string], { day: string | null }>(
              'SELECT day FROM todos WHERE rule_id=? AND deleted_at IS NULL',
            )
            .all(target)) {
            if (row.day) days.add(row.day);
            else lists = true;
          }
        }
      } else if (patch.splitId || patch.scope === 'future')
        throw badRequest('Choose a starting occurrence.');
      const unit = patch.unit ?? old.unit;
      const next: RuleInput = {
        text: patch.text ?? old.text,
        highlight: patch.highlight === undefined ? old.highlight : patch.highlight,
        resetChecks: patch.resetChecks ?? old.resetChecks,
        notes: patch.notes ?? old.notes ?? '',
        weekdays: patch.weekdays ?? (unit === 'week' ? old.weekdays : []),
        unit,
        every: patch.every ?? old.every,
        startDate: patch.startDate ?? from ?? old.startDate,
        endDate: patch.endDate === undefined ? old.endDate : patch.endDate,
      };
      assertSpan(next);
      const anchor =
        unit === old.unit &&
        (unit === 'month' || unit === 'year') &&
        next.startDate === (from ?? old.startDate)
          ? (old.anchorDay ?? (from ? dateParts(old.startDate)[2] : null))
          : null;
      db.prepare(
        `UPDATE recurring_rules SET text=?,notes=?,weekdays=?,unit=?,every=?,start_date=?,end_date=?,updated_at=?,anchor_day=?,highlight=?,reset_checks=? WHERE id=?`,
      ).run(
        next.text,
        next.notes,
        JSON.stringify(next.weekdays ?? []),
        unit,
        next.every,
        next.startDate,
        next.endDate,
        at,
        anchor,
        next.highlight ?? null,
        Number(!!next.resetChecks),
        target,
      );
      const rule = getRule(db, target);
      if (!nextOccurrences(rule, rule.startDate, 1).length)
        throw badRequest('No date matches this schedule.');
      const until = generatedUntil(db);
      const wanted = until ? occurrences(rule, today, until) : [];
      const retext = db.prepare(
        'UPDATE todos SET text=?,notes=?,highlight=?,updated_at=? WHERE id=?',
      );
      const remove = db.prepare('DELETE FROM todos WHERE id=?');
      const boundary = from ?? (patch.scope === 'all' ? '0000-01-01' : today);
      for (const todo of untouched(db, { ...old, id: target }, boundary)) {
        if (!occurrences(rule, todo.occurrence, todo.occurrence).length) remove.run(todo.id);
        else if (
          rule.text !== old.text ||
          occurrenceNotes(rule) !== occurrenceNotes(old) ||
          rule.highlight !== old.highlight
        )
          retext.run(rule.text, occurrenceNotes(rule), rule.highlight, at, todo.id);
        else continue;
        days.add(todo.occurrence);
      }
      for (const day of addInstances(db, rule, wanted, at)) days.add(day);
      return { rule, days: [...days].sort(), lists };
    })
    .immediate();
}

/**
 * Deletes a rule. Its untouched to-dos from today on go with it; the others stay as ordinary
 * to-dos. Returns the days and whether the lists changed.
 */
export function deleteRule(
  db: Db,
  id: string,
  today: CalendarDate,
  now: Date,
): { days: CalendarDate[]; lists: boolean } {
  return db
    .transaction(() => {
      const rule = getRule(db, id);
      const at = stamp(now);
      const days = new Set<CalendarDate>();
      const remove = db.prepare('DELETE FROM todos WHERE id = ?');
      for (const todo of untouched(db, rule, today)) {
        remove.run(todo.id);
        days.add(todo.occurrence);
      }
      // The rest lose their marker, wherever they are now.
      const kept = db
        .prepare<[string], { day: string | null; list_id: string | null }>(
          'SELECT day, list_id FROM todos WHERE rule_id = ? AND deleted_at IS NULL',
        )
        .all(id);
      for (const todo of kept) if (todo.day) days.add(todo.day);
      db.prepare(
        'UPDATE todos SET rule_id = NULL, occurrence = NULL, updated_at = ? WHERE rule_id = ?',
      ).run(at, id);
      db.prepare('UPDATE recurring_rules SET deleted_at = ?, updated_at = ? WHERE id = ?').run(
        at,
        at,
        id,
      );
      return { days: [...days].sort(), lists: kept.some((todo) => todo.list_id !== null) };
    })
    .immediate();
}
