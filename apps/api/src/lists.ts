import {
  placeAfter,
  positionAfter,
  type List,
  type ListsResponse,
  type Placed,
  type Tab,
} from '@dayferry/domain';
import { randomUUID } from 'node:crypto';
import { stamp, type Db } from './db.ts';
import { notFound } from './errors.ts';
import { todosInLists } from './todos.ts';

export interface TabRow {
  id: string;
  name: string;
  position: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface ListRow extends TabRow {
  tab_id: string;
}

export const toTab = (row: TabRow): Tab => ({
  id: row.id,
  name: row.name,
  position: row.position,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const toList = (row: ListRow): List => ({ ...toTab(row), tabId: row.tab_id });

/** Every tab and list that is not deleted, and the to-dos in those lists, each in order (lists
 * tab by tab). */
export function getLists(db: Db): ListsResponse {
  const tabs = db
    .prepare<[], TabRow>(
      'SELECT * FROM tabs WHERE deleted_at IS NULL ORDER BY position, created_at, id',
    )
    .all()
    .map(toTab);
  const lists = db
    .prepare<[], ListRow>(
      `SELECT lists.* FROM lists JOIN tabs ON tabs.id = lists.tab_id
        WHERE lists.deleted_at IS NULL AND tabs.deleted_at IS NULL
        ORDER BY tabs.position, tabs.created_at, tabs.id,
          lists.position, lists.created_at, lists.id`,
    )
    .all()
    .map(toList);
  return { tabs, lists, todos: todosInLists(db) };
}

/** Whether a tab or a list with this id was ever made, deleted or not. */
export const tabExists = (db: Db, id: string): boolean => tabRow(db, id) !== undefined;
export const listExists = (db: Db, id: string): boolean => listRow(db, id) !== undefined;

function tabRow(db: Db, id: string): TabRow | undefined {
  return db.prepare<[string], TabRow>('SELECT * FROM tabs WHERE id = ?').get(id);
}

function listRow(db: Db, id: string): ListRow | undefined {
  return db.prepare<[string], ListRow>('SELECT * FROM lists WHERE id = ?').get(id);
}

/** A tab that is not deleted, or 404. */
export function getTab(db: Db, id: string): Tab {
  const row = tabRow(db, id);
  if (!row || row.deleted_at) throw notFound('No such tab');
  return toTab(row);
}

/** A list that is not deleted, in a tab that is not deleted, or 404. */
export function getList(db: Db, id: string): List {
  const row = listRow(db, id);
  if (!row || row.deleted_at || tabRow(db, row.tab_id)?.deleted_at) throw notFound('No such list');
  return toList(row);
}

/** Tabs in order, as positions to place among. */
const tabPlaces = (db: Db, except = ''): Placed[] =>
  db
    .prepare<[string], Placed>(
      `SELECT id, position FROM tabs WHERE deleted_at IS NULL AND id <> ?
        ORDER BY position, created_at, id`,
    )
    .all(except);

/** The lists of a tab in order, as positions to place among. */
const listPlaces = (db: Db, tabId: string, except = ''): Placed[] =>
  db
    .prepare<[string, string], Placed>(
      `SELECT id, position FROM lists WHERE tab_id = ? AND deleted_at IS NULL AND id <> ?
        ORDER BY position, created_at, id`,
    )
    .all(tabId, except);

/**
 * Adds a tab after the others. The client may bring its own id; sent again with it, because
 * its answer was lost, the request gets the tab as it is.
 */
export function createTab(
  db: Db,
  input: { id?: string | undefined; name: string },
  now: Date,
): Tab {
  return db.transaction(() => {
    const id = input.id?.toLowerCase() ?? randomUUID();
    const existing = tabRow(db, id);
    if (existing) return toTab(existing);
    const at = stamp(now);
    const position = positionAfter(tabPlaces(db).at(-1)?.position ?? null);
    db.prepare(
      'INSERT INTO tabs (id, name, position, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    ).run(id, input.name, position, at, at);
    return getTab(db, id);
  })();
}

export function renameTab(db: Db, id: string, name: string, now: Date): Tab {
  getTab(db, id);
  db.prepare('UPDATE tabs SET name = ?, updated_at = ? WHERE id = ?').run(name, stamp(now), id);
  return getTab(db, id);
}

/** Moves a tab to just after another, or first for null. Returns every tab whose place changed. */
export function moveTab(db: Db, id: string, after: string | null, now: Date): Tab[] {
  return db.transaction(() => {
    getTab(db, id);
    const { position, others } = placeAfter(tabPlaces(db, id), after);
    const at = stamp(now);
    const update = db.prepare('UPDATE tabs SET position = ?, updated_at = ? WHERE id = ?');
    update.run(position, at, id);
    for (const other of others) update.run(other.position, at, other.id);
    return [id, ...others.map((o) => o.id)].map((tabId) => getTab(db, tabId));
  })();
}

/**
 * Deletes a tab with its lists and their to-dos, softly and all with one time stamp, so that
 * they could be brought back together. Deleting it again changes nothing.
 */
export function deleteTab(db: Db, id: string, now: Date): void {
  db.transaction(() => {
    const row = tabRow(db, id);
    if (!row) throw notFound('No such tab');
    if (row.deleted_at) return;
    const at = stamp(now);
    db.prepare(
      `UPDATE todos SET deleted_at = ?, updated_at = ?
        WHERE deleted_at IS NULL AND list_id IN (SELECT id FROM lists WHERE tab_id = ?)`,
    ).run(at, at, id);
    db.prepare(
      'UPDATE lists SET deleted_at = ?, updated_at = ? WHERE deleted_at IS NULL AND tab_id = ?',
    ).run(at, at, id);
    db.prepare('UPDATE tabs SET deleted_at = ?, updated_at = ? WHERE id = ?').run(at, at, id);
  })();
}

/**
 * Adds a list at the end of a tab. The client may bring its own id; sent again with it, the
 * request gets the list as it is.
 */
export function createList(
  db: Db,
  input: { id?: string | undefined; tabId: string; name: string },
  now: Date,
): List {
  return db.transaction(() => {
    const id = input.id?.toLowerCase() ?? randomUUID();
    const existing = listRow(db, id);
    if (existing) return toList(existing);
    getTab(db, input.tabId);
    const at = stamp(now);
    const position = positionAfter(listPlaces(db, input.tabId).at(-1)?.position ?? null);
    db.prepare(
      `INSERT INTO lists (id, tab_id, name, position, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(id, input.tabId, input.name, position, at, at);
    return getList(db, id);
  })();
}

export function renameList(db: Db, id: string, name: string, now: Date): List {
  getList(db, id);
  db.prepare('UPDATE lists SET name = ?, updated_at = ? WHERE id = ?').run(name, stamp(now), id);
  return getList(db, id);
}

/**
 * Moves a list to a tab, just after another list there or first for null. Returns every list
 * whose place changed.
 */
export function moveList(
  db: Db,
  id: string,
  to: { tabId: string; after: string | null },
  now: Date,
): List[] {
  return db.transaction(() => {
    getList(db, id);
    getTab(db, to.tabId);
    const { position, others } = placeAfter(listPlaces(db, to.tabId, id), to.after);
    const at = stamp(now);
    db.prepare('UPDATE lists SET tab_id = ?, position = ?, updated_at = ? WHERE id = ?').run(
      to.tabId,
      position,
      at,
      id,
    );
    const update = db.prepare('UPDATE lists SET position = ?, updated_at = ? WHERE id = ?');
    for (const other of others) update.run(other.position, at, other.id);
    return [id, ...others.map((o) => o.id)].map((listId) => getList(db, listId));
  })();
}

/** Deletes a list with its to-dos, softly and with one time stamp. Deleting it again is harmless. */
export function deleteList(db: Db, id: string, now: Date): void {
  db.transaction(() => {
    const row = listRow(db, id);
    if (!row) throw notFound('No such list');
    if (row.deleted_at) return;
    const at = stamp(now);
    db.prepare(
      'UPDATE todos SET deleted_at = ?, updated_at = ? WHERE deleted_at IS NULL AND list_id = ?',
    ).run(at, at, id);
    db.prepare('UPDATE lists SET deleted_at = ?, updated_at = ? WHERE id = ?').run(at, at, id);
  })();
}
