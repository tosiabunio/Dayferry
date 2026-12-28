import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from './db.ts';

const migrationsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../migrations');

export interface MigrationResult {
  applied: string[];
  current: string | null;
}

/**
 * Applies every `NNNN_name.sql` file in apps/api/migrations that is not yet recorded in
 * schema_migrations, in file-name order, each in its own transaction. Runs on every start.
 */
export function migrate(db: Db, log: (msg: string) => void = () => undefined): MigrationResult {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version text PRIMARY KEY,
    applied_at text NOT NULL
  ) STRICT`);

  const files = readdirSync(migrationsDir)
    .filter((f) => /^\d{4}_.+\.sql$/.test(f))
    .sort();
  const done = new Set(
    db
      .prepare<[], { version: string }>('SELECT version FROM schema_migrations')
      .all()
      .map((r) => r.version),
  );
  const record = db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)');

  const applied: string[] = [];
  for (const file of files) {
    const version = file.replace(/\.sql$/, '');
    if (done.has(version)) continue;
    const sql = readFileSync(path.join(migrationsDir, file), 'utf8');
    db.transaction(() => {
      db.exec(sql);
      record.run(version, new Date().toISOString());
    })();
    applied.push(version);
    log(`migration applied: ${version}`);
  }
  return { applied, current: currentVersion(db) };
}

export function currentVersion(db: Db): string | null {
  const row = db
    .prepare<[], { version: string }>(
      'SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1',
    )
    .get();
  return row?.version ?? null;
}
