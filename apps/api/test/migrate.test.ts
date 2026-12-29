import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { openDatabase } from '../src/db.ts';
import { currentVersion, migrate } from '../src/migrate.ts';

const now = '2026-12-08T10:00:00.000Z';

function freshDatabase() {
  const db = openDatabase(':memory:');
  migrate(db);
  return db;
}

describe('migrations', () => {
  it('apply once, and a second run applies nothing', () => {
    const db = openDatabase(':memory:');
    const first = migrate(db);
    expect(first.applied).toContain('0001_initial');
    expect(first.current).toBe(currentVersion(db));
    expect(migrate(db).applied).toEqual([]);
  });

  it('make the one settings row', () => {
    const db = freshDatabase();
    const rows = db.prepare('SELECT timezone, columns FROM settings').all();
    expect(rows).toEqual([{ timezone: 'Europe/Warsaw', columns: 5 }]);
    expect(() => db.prepare('INSERT INTO settings (id) VALUES (2)').run()).toThrow(/CHECK/);
  });

  it('keep a to-do on a day or in a list, never both or neither', () => {
    const db = freshDatabase();
    db.prepare(
      "INSERT INTO tabs (id, name, position, created_at, updated_at) VALUES ('t', 'Someday', 'a0', ?, ?)",
    ).run(now, now);
    db.prepare(
      "INSERT INTO lists (id, tab_id, name, position, created_at, updated_at) VALUES ('l', 't', 'Home', 'a0', ?, ?)",
    ).run(now, now);
    const insert = db.prepare(
      `INSERT INTO todos (id, text, day, list_id, position, created_at, updated_at)
       VALUES (?, 'x', ?, ?, 'a0', ?, ?)`,
    );
    expect(() => insert.run(randomUUID(), '2026-12-08', null, now, now)).not.toThrow();
    expect(() => insert.run(randomUUID(), null, 'l', now, now)).not.toThrow();
    expect(() => insert.run(randomUUID(), '2026-12-08', 'l', now, now)).toThrow(/CHECK/);
    expect(() => insert.run(randomUUID(), null, null, now, now)).toThrow(/CHECK/);
  });

  it('enforce foreign keys', () => {
    const db = freshDatabase();
    expect(() =>
      db
        .prepare(
          `INSERT INTO todos (id, text, list_id, position, created_at, updated_at)
           VALUES ('x', 'x', 'no-such-list', 'a0', ?, ?)`,
        )
        .run(now, now),
    ).toThrow(/FOREIGN KEY/);
  });

  it('allow one instance of a recurring rule per date', () => {
    const db = freshDatabase();
    db.prepare(
      `INSERT INTO recurring_rules (id, text, unit, every, start_date, created_at, updated_at)
       VALUES ('r', 'Pay rent', 'month', 1, '2026-12-01', ?, ?)`,
    ).run(now, now);
    const insert = db.prepare(
      `INSERT INTO todos (id, text, day, position, rule_id, occurrence, created_at, updated_at)
       VALUES (?, 'Pay rent', '2027-01-01', 'a0', 'r', '2027-01-01', ?, ?)`,
    );
    insert.run(randomUUID(), now, now);
    expect(() => insert.run(randomUUID(), now, now)).toThrow(/UNIQUE/);
  });

  it('refuse values of the wrong type', () => {
    const db = freshDatabase();
    expect(() =>
      db
        .prepare(
          `INSERT INTO todos (id, text, day, position, done, created_at, updated_at)
           VALUES ('x', 'x', '2026-12-08', 'a0', 'yes', ?, ?)`,
        )
        .run(now, now),
    ).toThrow();
  });
});

it('upgrades a populated phase 11 database without changing tasks or issuing tokens', () => {
  const db = openDatabase(':memory:');
  try {
    db.exec(
      'CREATE TABLE schema_migrations(version TEXT PRIMARY KEY, applied_at TEXT NOT NULL) STRICT',
    );
    const folder = new URL('../migrations/', import.meta.url);
    for (const file of readdirSync(folder)
      .filter((file) => /^000[1-4]_.*\.sql$/.test(file))
      .sort()) {
      db.exec(readFileSync(new URL(file, folder), 'utf8'));
      db.prepare('INSERT INTO schema_migrations VALUES(?,?)').run(file.slice(0, -4), now);
    }
    expect(currentVersion(db)).toBe('0004_rollover_origin');
    db.prepare(
      "INSERT INTO todos(id,text,day,position,created_at,updated_at) VALUES(?,'Keep','2026-12-08','a0',?,?)",
    ).run(randomUUID(), now, now);
    const before = db.prepare<[], Record<string, unknown>>('SELECT * FROM todos').all();
    db.prepare(
      "INSERT INTO recurring_rules(id,text,unit,every,start_date,created_at,updated_at) VALUES(?,'Read','week',2,'2026-12-08',?,?)",
    ).run(randomUUID(), now, now);
    expect(migrate(db).applied).toEqual([
      '0005_agent_access',
      '0006_repeating_tasks',
      '0007_calendar',
      '0008_highlights',
      '0009_images',
      '0010_routines_and_shares',
      '0011_integrations',
    ]);
    expect(db.prepare('SELECT * FROM recurring_rules').get()).toMatchObject({
      text: 'Read',
      every: 2,
      notes: '',
      weekdays: '[]',
      anchor_day: null,
    });
    expect(db.prepare('SELECT * FROM todos').all()).toEqual(
      before.map((row) => ({ ...row, highlight: null })),
    );
    expect(db.prepare('SELECT * FROM agent_tokens').all()).toEqual([]);
    expect(db.prepare('SELECT * FROM agent_history').all()).toEqual([]);
    expect(db.pragma('foreign_key_check')).toEqual([]);
  } finally {
    db.close();
  }
});

it('migrates 1.3 with existing calendar settings, tasks and recurring checklist state intact', () => {
  const db = openDatabase(':memory:');
  try {
    db.exec(
      'CREATE TABLE schema_migrations(version TEXT PRIMARY KEY, applied_at TEXT NOT NULL) STRICT',
    );
    const folder = new URL('../migrations/', import.meta.url);
    for (const file of readdirSync(folder)
      .filter((f) => /^00(0[1-9]|10)_.*\.sql$/.test(f))
      .sort()) {
      db.exec(readFileSync(new URL(file, folder), 'utf8'));
      db.prepare('INSERT INTO schema_migrations VALUES(?,?)').run(file.slice(0, -4), now);
    }
    db.exec('UPDATE settings SET polish_holidays=0');
    db.prepare(
      "INSERT INTO recurring_rules(id,text,unit,every,start_date,created_at,updated_at,reset_checks) VALUES(?,'Read','day',1,'2026-12-08',?,?,1)",
    ).run(randomUUID(), now, now);
    db.prepare(
      "INSERT INTO todos(id,text,day,position,created_at,updated_at) VALUES(?,'Keep','2026-12-08','a0',?,?)",
    ).run(randomUUID(), now, now);
    expect(migrate(db).applied).toEqual(['0011_integrations']);
    expect(db.prepare('SELECT * FROM settings').get()).toMatchObject({
      polish_holidays: 0,
      calendars: '[]',
    });
    expect(db.prepare('SELECT text,reset_checks FROM recurring_rules').get()).toEqual({
      text: 'Read',
      reset_checks: 1,
    });
    expect(db.prepare('SELECT text FROM todos').get()).toEqual({ text: 'Keep' });
    expect(db.prepare('SELECT * FROM integrations').get()).toMatchObject({
      agenda: null,
      feed_hash: null,
      mailbox_nonce: null,
    });
    expect(db.pragma('foreign_key_check')).toEqual([]);
  } finally {
    db.close();
  }
});
