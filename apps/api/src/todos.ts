import {
  placeAfter,
  positionAfter,
  positionBetween,
  rowKind,
  todayIn,
  type Highlight,
  type CalendarDate,
  type MoveTodoResponse,
  type Placed,
  type Todo,
  TRASH_DAYS,
  type TrashedTodo,
} from '@dayferry/domain';
import { randomUUID } from 'node:crypto';
import { stamp, type Db } from './db.ts';
import { getSettings } from './settings.ts';
import { conflict, notFound } from './errors.ts';

export interface TodoRow {
  image_ids?: string;
  id: string;
  text: string;
  highlight: Highlight | null;
  notes: string;
  done: number;
  done_at: string | null;
  day: string | null;
  list_id: string | null;
  position: string;
  rule_id: string | null;
  occurrence: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  /** When the owner last changed it, by the clock of their device; see `isStale`. */
  edited_at: string | null;
  rolled_from: string | null;
}

export const toTodo = (row: TodoRow): Todo => ({
  id: row.id,
  text: row.text,
  highlight: row.highlight,
  notes: row.notes,
  ...(row.image_ids && row.image_ids !== '[]'
    ? { imageIds: JSON.parse(row.image_ids) as string[] }
    : {}),
  done: row.done === 1,
  doneAt: row.done_at,
  day: row.day,
  listId: row.list_id,
  position: row.position,
  ruleId: row.rule_id,
  occurrence: row.occurrence,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

/** The to-dos on the days from `from` to `to`, both included, in day and list order. */
export function todosOnDays(db: Db, from: CalendarDate, to: CalendarDate): Todo[] {
  return db
    .prepare<[string, string], TodoRow>(
      `SELECT * FROM todos_with_images
        WHERE day BETWEEN ? AND ? AND deleted_at IS NULL
        ORDER BY day, position, created_at, id`,
    )
    .all(from, to)
    .map(toTodo);
}

function row(db: Db, id: string): TodoRow | undefined {
  return db.prepare<[string], TodoRow>('SELECT * FROM todos_with_images WHERE id = ?').get(id);
}

/** Whether a to-do with this id was ever made, deleted or not. */
export const todoExists = (db: Db, id: string): boolean => row(db, id) !== undefined;

/**
 * Whether a change made at `editedAt` comes too late: the owner changed the to-do after that,
 * from another device, and the change got here first. The last change wins, so this one is
 * dropped. A change without a time is never late.
 */
const isStale = (found: TodoRow, editedAt: string | null): boolean =>
  editedAt !== null && found.edited_at !== null && editedAt < found.edited_at;

/** A to-do that has not been deleted, or 404. */
export function getTodo(db: Db, id: string): Todo {
  const found = row(db, id);
  if (!found || found.deleted_at) throw notFound('No such to-do');
  return toTodo(found);
}

/** The to-dos in every list that is not deleted, list by list, each in order. */
export function todosInLists(db: Db): Todo[] {
  return db
    .prepare<[], TodoRow>(
      `SELECT todos.* FROM todos_with_images todos
         JOIN lists ON lists.id = todos.list_id
         JOIN tabs ON tabs.id = lists.tab_id
        WHERE todos.deleted_at IS NULL AND lists.deleted_at IS NULL AND tabs.deleted_at IS NULL
        ORDER BY todos.list_id, todos.position, todos.created_at, todos.id`,
    )
    .all()
    .map(toTodo);
}

/** Where a to-do sits, as the API gives it: a day, or a list. */
export type TodoPlace =
  { day: CalendarDate; listId?: undefined } | { listId: string; day?: undefined };

/** Refuses a list that does not exist or was deleted, with its tab or alone. */
function assertListOpen(db: Db, listId: string): void {
  const open = db
    .prepare<[string], { id: string }>(
      `SELECT lists.id FROM lists JOIN tabs ON tabs.id = lists.tab_id
        WHERE lists.id = ? AND lists.deleted_at IS NULL AND tabs.deleted_at IS NULL`,
    )
    .get(listId);
  if (!open) throw notFound('No such list');
}

/** The to-dos of a day or a list in order, leaving one out, as positions to place among. */
function placesIn(db: Db, place: TodoPlace, except = ''): Placed[] {
  const [column, value] = place.day === undefined ? ['list_id', place.listId] : ['day', place.day];
  return db
    .prepare<[string, string], Placed>(
      `SELECT id, position FROM todos WHERE ${column} = ? AND deleted_at IS NULL AND id <> ?
        ORDER BY position, created_at, id`,
    )
    .all(value, except);
}

/**
 * Adds a to-do at the end of a day or a list. The client may bring its own id, so it can show
 * the to-do at once. A request sent again, because its answer was lost on the way, finds the
 * id taken: it gets the to-do as it is, and nothing is overwritten.
 */
export function createTodo(
  db: Db,
  input: TodoPlace & {
    atTop?: boolean | undefined;
    highlight?: Highlight | null | undefined;
    id?: string | undefined;
    notes?: string | undefined;
    text: string;
  },
  now: Date,
  editedAt: string | null = null,
): Todo {
  return db.transaction(() => {
    const id = input.id?.toLowerCase() ?? randomUUID();
    const existing = row(db, id);
    if (existing) return toTodo(existing);
    if (input.listId !== undefined) assertListOpen(db, input.listId);
    const at = stamp(now);
    let day = input.day ?? null;
    let rolledFrom: CalendarDate | null = null;
    if (day && editedAt && rowKind(input.text) === 'todo') {
      const zone = getSettings(db).timezone;
      const today = todayIn(zone, now);
      // The morning rollover may have run before an offline creation arrived.
      if (day < today && todayIn(zone, new Date(editedAt)) < today) {
        rolledFrom = day;
        day = today;
      }
    }
    let position: string;
    if (rolledFrom && day) {
      // Keep successive overnight additions in queue order ahead of planned work.
      const rows = db
        .prepare<[string], { position: string; rolled_from: string | null }>(
          'SELECT position, rolled_from FROM todos WHERE day = ? AND deleted_at IS NULL ORDER BY position, created_at, id',
        )
        .all(day);
      let before: string | null = null;
      let after: string | null = null;
      for (const row of rows) {
        if (
          !row.rolled_from ||
          row.rolled_from > rolledFrom ||
          (input.atTop && row.rolled_from === rolledFrom)
        ) {
          after = row.position;
          break;
        }
        before = row.position;
      }
      position = positionBetween(before === after ? null : before, after);
    } else {
      const rows = placesIn(db, input);
      position = input.atTop
        ? positionBetween(null, rows[0]?.position ?? null)
        : positionAfter(rows.at(-1)?.position ?? null);
    }
    db.prepare(
      `INSERT INTO todos (id, text, day, list_id, position, created_at, updated_at, edited_at, rolled_from, highlight,notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?,?)`,
    ).run(
      id,
      input.text,
      day,
      input.listId ?? null,
      position,
      at,
      at,
      editedAt ?? at,
      rolledFrom,
      input.highlight ?? null,
      input.notes ?? '',
    );
    return getTodo(db, id);
  })();
}

/**
 * Changes the text, notes, or done state of a to-do. Marking it done records when. A change
 * that comes too late (`isStale`) changes nothing, and the to-do is returned as it is.
 */
export function updateTodo(
  db: Db,
  id: string,
  patch: {
    highlight?: Highlight | null | undefined;
    text?: string | undefined;
    notes?: string | undefined;
    done?: boolean | undefined;
  },
  now: Date,
  editedAt: string | null = null,
  editedDay?: CalendarDate,
): Todo {
  return db.transaction(() => {
    const current = getTodo(db, id);
    const found = row(db, id)!;
    if (isStale(found, editedAt)) return current;
    const at = stamp(now);
    const done = patch.done ?? current.done;
    const doneAt = done ? (current.done ? current.doneAt : at) : null;
    // A task created and completed offline can arrive as two successive writes.
    if (
      patch.done &&
      !current.done &&
      found.rolled_from &&
      current.day &&
      editedDay &&
      editedDay < current.day
    ) {
      const day = editedDay < found.rolled_from ? found.rolled_from : editedDay;
      const position = positionAfter(placesIn(db, { day }).at(-1)?.position ?? null);
      db.prepare('UPDATE todos SET day = ?, position = ? WHERE id = ?').run(day, position, id);
    }
    if (patch.done !== undefined)
      db.prepare('UPDATE todos SET rolled_from = NULL WHERE id = ?').run(id);
    db.prepare(
      `UPDATE todos SET text = ?, notes = ?, highlight = ?, done = ?, done_at = ?, updated_at = ?, edited_at = ?
        WHERE id = ?`,
    ).run(
      patch.text ?? current.text,
      patch.notes ?? current.notes,
      patch.highlight === undefined ? current.highlight : patch.highlight,
      done ? 1 : 0,
      doneAt,
      at,
      editedAt ?? at,
      id,
    );
    return getTodo(db, id);
  })();
}

/**
 * Deletes a to-do softly, so it can be restored. Deleting it again changes nothing. Returns the
 * to-do as it was, and whether it is gone: a delete that comes too late (`isStale`) leaves it.
 */
export function deleteTodo(
  db: Db,
  id: string,
  now: Date,
  editedAt: string | null = null,
): { todo: Todo; deleted: boolean } {
  const found = row(db, id);
  if (!found) throw notFound('No such to-do');
  if (found.deleted_at) {
    if (editedAt && (!found.edited_at || editedAt > found.edited_at))
      db.prepare('UPDATE todos SET edited_at = ? WHERE id = ?').run(editedAt, id);
    return { todo: toTodo(found), deleted: true };
  }
  if (isStale(found, editedAt)) return { todo: toTodo(found), deleted: false };
  const at = stamp(now);
  db.prepare('UPDATE todos SET deleted_at = ?, updated_at = ?, edited_at = ? WHERE id = ?').run(
    at,
    at,
    editedAt ?? at,
    id,
  );
  return { todo: toTodo(found), deleted: true };
}

/**
 * Brings a deleted to-do back where it was. Restoring one that is not deleted changes nothing;
 * one whose list has been deleted since cannot come back.
 */
export function restoreTodo(db: Db, id: string, now: Date, editedAt: string | null = null): Todo {
  const found = row(db, id);
  if (!found) throw notFound('No such to-do');
  if (found.deleted_at && found.deleted_at < cutoff(now))
    throw notFound('Recovery period has ended');
  if (found.list_id) assertListOpen(db, found.list_id);
  if (found.deleted_at && isStale(found, editedAt))
    throw conflict('A newer deletion takes precedence');
  if (found.deleted_at || (editedAt && !isStale(found, editedAt)))
    db.prepare(
      'UPDATE todos SET deleted_at = NULL, updated_at = ?, edited_at = ? WHERE id = ?',
    ).run(stamp(now), editedAt ?? stamp(now), id);
  return getTodo(db, id);
}

/**
 * Moves a to-do to a day or a list, just after another to-do there or to the top. Returns it,
 * any others whose positions changed to make room, and where it came from. A move that comes
 * too late (`isStale`) leaves the to-do where it is.
 */
export function moveTodo(
  db: Db,
  id: string,
  to: TodoPlace & { after: string | null },
  now: Date,
  editedAt: string | null = null,
): MoveTodoResponse & { from: Todo } {
  return db.transaction(() => {
    const from = getTodo(db, id);
    if (isStale(row(db, id)!, editedAt)) return { todo: from, others: [], from };
    if (to.listId !== undefined) assertListOpen(db, to.listId);
    const { position, others } = placeAfter(placesIn(db, to, id), to.after);
    const at = stamp(now);
    db.prepare(
      `UPDATE todos SET rolled_from = NULL, day = ?, list_id = ?, position = ?, updated_at = ?, edited_at = ?
        WHERE id = ?`,
    ).run(to.day ?? null, to.listId ?? null, position, at, editedAt ?? at, id);
    const reposition = db.prepare('UPDATE todos SET position = ?, updated_at = ? WHERE id = ?');
    for (const other of others) reposition.run(other.position, at, other.id);
    return {
      todo: getTodo(db, id),
      others: others.map((other) => getTodo(db, other.id)),
      from,
    };
  })();
}

/** How long a deleted to-do is kept, so that it can still be restored. */
export const KEEP_DELETED_DAYS = TRASH_DAYS;
const cutoff = (now: Date) => stamp(new Date(now.getTime() - KEEP_DELETED_DAYS * 86_400_000));

/** Recurrence tombstones can outlive the recovery window. Deleted containers cannot receive a restore. */
export function trash(db: Db, now: Date): TrashedTodo[] {
  return db
    .prepare<[string], TodoRow & { deleted_at: string }>(
      `
    SELECT t.* FROM todos t
    LEFT JOIN lists l ON l.id=t.list_id
    LEFT JOIN tabs b ON b.id=l.tab_id
    WHERE t.deleted_at >= ? AND l.deleted_at IS NULL AND b.deleted_at IS NULL
    ORDER BY t.deleted_at DESC, t.id
  `,
    )
    .all(cutoff(now))
    .map((row) => ({ ...toTodo(row), deletedAt: row.deleted_at }));
}

/**
 * Removes for good the to-dos, lists, tabs, and repeating to-dos deleted more than
 * `KEEP_DELETED_DAYS` ago, each only once nothing refers to it any more. Returns how many rows went. Deleted
 * instances of a recurring to-do stay: their rows keep them from being made again.
 */
export function purgeDeleted(db: Db, now: Date): number {
  const before = cutoff(now);
  return db.transaction(() =>
    [
      // Recurrence needs the row to prevent regeneration, but not its attachments.
      `DELETE FROM task_images WHERE todo_id IN
         (SELECT id FROM todos WHERE deleted_at < ? AND rule_id IS NOT NULL)`,
      `DELETE FROM todos WHERE deleted_at IS NOT NULL AND deleted_at < ? AND rule_id IS NULL`,
      `DELETE FROM lists WHERE deleted_at IS NOT NULL AND deleted_at < ?
         AND NOT EXISTS (SELECT 1 FROM todos WHERE todos.list_id = lists.id)`,
      `DELETE FROM tabs WHERE deleted_at IS NOT NULL AND deleted_at < ?
         AND NOT EXISTS (SELECT 1 FROM lists WHERE lists.tab_id = tabs.id)`,
      `DELETE FROM recurring_rules WHERE deleted_at IS NOT NULL AND deleted_at < ?
         AND NOT EXISTS (SELECT 1 FROM todos WHERE todos.rule_id = recurring_rules.id)`,
    ].reduce((count, sql) => count + db.prepare(sql).run(before).changes, 0),
  )();
}
