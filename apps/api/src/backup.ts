import Database from 'better-sqlite3';
import { mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { currentVersion } from './migrate.ts';

/** What a backup, or a check of one, found in the copy. */
export interface BackupReport {
  file: string;
  bytes: number;
  schemaVersion: string | null;
  todos: number;
  lists: number;
  rules: number;
}

/**
 * Checks that a copy of the database is whole and says what is in it. Throws if SQLite finds it
 * damaged or it is not a Dayferry database.
 */
export function checkCopy(file: string): BackupReport {
  const db = new Database(file, { readonly: true, fileMustExist: true });
  try {
    const result = db.pragma('integrity_check', { simple: true });
    if (result !== 'ok') throw new Error(`The copy is damaged: ${String(result)}`);
    const count = (table: string) =>
      db.prepare<[], { n: number }>(`SELECT count(*) AS n FROM ${table}`).get()!.n;
    return {
      file,
      bytes: statSync(file).size,
      schemaVersion: currentVersion(db),
      todos: count('todos'),
      lists: count('lists'),
      rules: count('recurring_rules'),
    };
  } finally {
    db.close();
  }
}

/**
 * Copies the database at `source` to `target` with SQLite's online backup, which gives a
 * consistent copy while the app keeps writing, unlike copying the file and its write-ahead log.
 * The copy is checked before it takes the place of an older one at `target`, so a failed backup
 * never leaves a broken file there.
 */
export async function backupDatabase(source: string, target: string): Promise<BackupReport> {
  mkdirSync(path.dirname(path.resolve(target)), { recursive: true });
  const partial = `${target}.partial`;
  rmSync(partial, { force: true });
  const db = new Database(source, { fileMustExist: true });
  try {
    db.pragma('busy_timeout = 5000');
    await db.backup(partial);
  } finally {
    db.close();
  }
  try {
    checkCopy(partial);
  } catch (err) {
    rmSync(partial, { force: true });
    throw err;
  }
  renameSync(partial, target);
  return checkCopy(target);
}
