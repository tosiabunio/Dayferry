import type { ExportFile } from '@dayferry/domain';
import type { Db } from './db.ts';
import { toList, toTab, type ListRow, type TabRow } from './lists.ts';
import { currentVersion } from './migrate.ts';
import { toRule, type RuleRow } from './rules.ts';
import { getSettings } from './settings.ts';
import { toTodo, type TodoRow } from './todos.ts';

/**
 * Everything the owner keeps here, in one object: the settings, and every tab, list, rule and
 * to-do, deleted ones too until they are purged. Sessions and the sign-in record are left out.
 */
export function exportAll(db: Db, now: Date): ExportFile {
  const all = <T>(sql: string) => db.prepare<[], T>(sql).all();
  return {
    app: 'dayferry',
    exportedAt: now.toISOString(),
    schemaVersion: currentVersion(db),
    settings: getSettings(db),
    tabs: all<TabRow>('SELECT * FROM tabs ORDER BY position, id').map((row) => ({
      ...toTab(row),
      deletedAt: row.deleted_at,
    })),
    lists: all<ListRow>('SELECT * FROM lists ORDER BY tab_id, position, id').map((row) => ({
      ...toList(row),
      deletedAt: row.deleted_at,
    })),
    rules: all<RuleRow>('SELECT * FROM recurring_rules ORDER BY created_at, id').map((row) => ({
      ...toRule(row),
      deletedAt: row.deleted_at,
    })),
    todos: all<TodoRow>(
      'SELECT * FROM todos ORDER BY day IS NULL, day, list_id, position, created_at, id',
    ).map((row) => ({ ...toTodo(row), deletedAt: row.deleted_at })),
  };
}
