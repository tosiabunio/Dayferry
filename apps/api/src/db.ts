import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

export type Db = Database.Database;

/**
 * Opens the SQLite database, making its folder if needed. One connection serves the whole
 * process: better-sqlite3 runs every statement synchronously, so two requests never interleave
 * inside a transaction, and SQLite allows one writer at a time anyway.
 */
export function openDatabase(file: string): Db {
  if (file !== ':memory:') mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const db = new Database(file);
  // Readers do not wait for the writer, and a crash cannot lose a committed transaction.
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.pragma('foreign_keys = ON');
  // Another process (the backup script) may hold the file for a moment.
  db.pragma('busy_timeout = 5000');
  return db;
}

/** The current moment, as stored: ISO 8601 in UTC, which compares correctly as text. */
export const stamp = (now: Date): string => now.toISOString();
