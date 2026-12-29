import ical from 'ical-generator';
import {
  addDays,
  labelsOn,
  occurrences,
  rowKind,
  setChecked,
  todayIn,
  type Feed,
} from '@dayferry/domain';
import type { Db } from './db.ts';
import { getSettings } from './settings.ts';
import { listRules } from './rules.ts';

// Project rollover and future occurrences without giving a subscriber write access.
export function calendarFeed(db: Db, now: Date, options: Feed) {
  const settings = getSettings(db);
  const today = todayIn(settings.timezone, now);
  const from = addDays(today, -options.past),
    until = addDays(today, options.future);
  const calendar = ical({ name: 'Dayferry' });
  const add = (id: string, day: string, summary: string, notes = '') => {
    calendar.createEvent({
      id: id + '@dayferry',
      summary,
      allDay: true,
      start: new Date(day + 'T00:00:00Z'),
      end: new Date(addDays(day, 1) + 'T00:00:00Z'),
      ...(notes && options.notes ? { description: notes } : {}),
    });
  };
  const occurrenceId = (id: string, day: string) => id + '-' + day;
  // Only project overdue tasks if the board has not rolled over yet.
  const pending = db
    .prepare<[], { last_rollover: string | null }>('SELECT last_rollover FROM settings WHERE id=1')
    .get()!.last_rollover;
  const includeOverdue = options.open && (!pending || pending < today);
  const rows = db.prepare<
    [string, string, number, string],
    {
      id: string;
      day: string;
      text: string;
      done: number;
      notes: string;
      ruleId: string | null;
      occurrence: string | null;
    }
  >(`SELECT id,day,text,done,notes,rule_id AS ruleId,occurrence FROM todos
 WHERE deleted_at IS NULL AND (day BETWEEN ? AND ? OR (? AND done=0 AND day<?)) ORDER BY day,position,id`);
  for (const t of rows.iterate(from, until, Number(includeOverdue), from)) {
    if (
      rowKind(t.text) !== 'todo' ||
      (t.ruleId && !options.recurring) ||
      (t.done ? !options.completed : !options.open)
    )
      continue;
    const day = includeOverdue && !t.done && t.day < today ? today : t.day;
    if (day < from) continue;
    add(
      t.ruleId && t.occurrence ? occurrenceId(t.ruleId, t.occurrence) : t.id,
      day,
      (t.done ? '✓ ' : '') + t.text,
      t.notes,
    );
  }
  if (options.recurring && options.open) {
    // Moved or skipped instances suppress the template too.
    const taken = db.prepare('SELECT 1 FROM todos WHERE rule_id=? AND occurrence=?');
    for (const r of listRules(db)) {
      if (rowKind(r.text) !== 'todo') continue;
      for (const day of occurrences(r, today, until)) {
        if (!taken.get(r.id, day))
          add(
            occurrenceId(r.id, day),
            day,
            r.text,
            r.resetChecks ? setChecked(r.notes ?? '', 'all', false) : r.notes,
          );
      }
    }
  }
  if (options.labels)
    for (let day = from; day <= until; day = addDays(day, 1)) {
      for (const [id, label] of labelsOn(day, settings.dayLabels))
        add(id + '-' + day, day, label.title);
    }
  return calendar.toString();
}
