import type { Todo } from '@dayferry/domain';
import Database from 'better-sqlite3';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { buildApp } from '../src/app.ts';
import { backupDatabase, checkCopy } from '../src/backup.ts';
import { loadConfig } from '../src/config.ts';
import { openDatabase, type Db } from '../src/db.ts';
import { migrate } from '../src/migrate.ts';
import { encodeImage, insertImage } from '../src/images.ts';
import sharp from 'sharp';
import { createTodo } from '../src/todos.ts';
import { devSignIn, type TestApp } from './helpers.ts';

let dir: string;
let source: string;
let db: Db;

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'my2do-backup-'));
  source = path.join(dir, 'my2do.db');
  db = openDatabase(source);
  migrate(db);
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

const add = (text: string) =>
  createTodo(db, { day: '2026-12-08', text }, new Date('2026-12-08T10:00:00Z'));

it('copies the database while it is open, the latest writes included', async () => {
  add('Before the copy');
  // Kept only in the write-ahead log so far: a copy of the file alone would miss it.
  db.pragma('wal_autocheckpoint = 0');
  add('Still in the log');
  const target = path.join(dir, 'backup', 'my2do.db');

  const report = await backupDatabase(source, target);

  expect(report).toMatchObject({ file: target, todos: 2, lists: 0, rules: 0 });
  expect(report.schemaVersion).toMatch(/^\d{4}_/);
  expect(report.bytes).toBeGreaterThan(0);
  expect(existsSync(`${target}.partial`)).toBe(false);
  const copy = new Database(target, { readonly: true });
  const texts = copy.prepare<[], { text: string }>('SELECT text FROM todos ORDER BY text').all();
  copy.close();
  expect(texts.map((t) => t.text)).toEqual(['Before the copy', 'Still in the log']);
});

it('replaces an older backup only with a whole new one', async () => {
  const target = path.join(dir, 'my2do-backup.db');
  add('First');
  await backupDatabase(source, target);
  add('Second');
  expect((await backupDatabase(source, target)).todos).toBe(2);

  await expect(backupDatabase(path.join(dir, 'missing.db'), target)).rejects.toThrow();
  expect(checkCopy(target).todos).toBe(2);
});

it('refuses a damaged copy', () => {
  const broken = path.join(dir, 'broken.db');
  writeFileSync(broken, 'not a database at all, just some text '.repeat(200));
  expect(() => checkCopy(broken)).toThrow();
});

it('a backup restores: the app starts on it and has the to-dos', async () => {
  const todo = add('Survives a restore');
  const target = path.join(dir, 'restored.db');
  await backupDatabase(source, target);

  const config = loadConfig({ APP_ENV: 'test', DATABASE_PATH: target, DEV_SIGN_IN: 'true' });
  const restored = openDatabase(target);
  migrate(restored);
  const app = await buildApp({ config, db: restored, now: () => new Date('2026-12-08T11:00:00Z') });
  try {
    const cookie = await devSignIn({ app } as TestApp);
    const res = await app.inject({
      method: 'GET',
      url: '/api/days?from=2026-12-08&to=2026-12-08',
      headers: { cookie },
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json<{ todos: Todo[] }>().todos.map((t) => t.id)).toContain(todo.id);
  } finally {
    await app.close();
    restored.close();
  }
});

it('keeps images and thumbnails in a standalone SQLite restore', async () => {
  const task = add('Photo');
  const data = await sharp({ create: { width: 60, height: 40, channels: 3, background: 'blue' } })
    .png()
    .toBuffer();
  const image = await encodeImage(data);
  insertImage(db, crypto.randomUUID(), task.id, image);
  const target = path.join(dir, 'restored.db');
  await backupDatabase(source, target);
  const restored = new Database(target, { readonly: true });
  try {
    expect(
      restored.prepare('SELECT full,thumb FROM task_images WHERE todo_id=?').get(task.id),
    ).toEqual(image);
  } finally {
    restored.close();
  }
});
