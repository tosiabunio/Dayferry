import { prepareSearch, SEARCH_LIMIT, type SearchResponse } from '@dayferry/domain';
import type { Db } from './db.ts';
import { toTodo, type TodoRow } from './todos.ts';

/**
 * The to-dos whose text or notes hold `query`, ignoring case and accents: those on days first,
 * latest day first, then those in lists, in the order of the tabs and lists. Deleted ones, and
 * those in deleted lists, are left out.
 *
 * One owner has a few thousand to-dos at most, so they are compared here rather than in SQL,
 * whose LIKE folds the case of ASCII letters only.
 */
export function search(db: Db, query: string): SearchResponse {
  const rows = db
    .prepare<[], TodoRow>(
      `SELECT todos.* FROM todos
         LEFT JOIN lists ON lists.id = todos.list_id
         LEFT JOIN tabs ON tabs.id = lists.tab_id
        WHERE todos.deleted_at IS NULL
          AND (todos.list_id IS NULL OR (lists.deleted_at IS NULL AND tabs.deleted_at IS NULL))
        ORDER BY todos.day IS NULL, todos.day DESC,
          tabs.position, tabs.created_at, tabs.id,
          lists.position, lists.created_at, lists.id,
          todos.position, todos.created_at, todos.id`,
    )
    .iterate();
  const match = prepareSearch(query);
  const todos: SearchResponse['todos'] = [];
  for (const row of rows) {
    if (match(row.text) < 0 && match(row.notes) < 0) continue;
    if (todos.length === SEARCH_LIMIT) return { todos, more: true };
    todos.push(toTodo(row));
  }
  return { todos, more: false };
}
