import { itemEdit } from './itemEdit.ts';
import { z } from 'zod';
import { highlight } from './highlight.ts';
import {
  DAYS_RANGE_MAX,
  EVERY_MAX,
  LIST_NAME_MAX,
  RECURRENCE_UNITS,
  SEARCH_QUERY_MAX,
  TODO_TEXT_MAX,
} from '@dayferry/domain';

// Shared by the stdio process and the API's closed list of permitted routes.
interface Tool {
  name: string;
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  path: string;
  description: string;
  input: z.ZodObject;
}
const id = z.uuid();
const name = z.string().trim().min(1).max(LIST_NAME_MAX);
const text = z.string().trim().min(1).max(TODO_TEXT_MAX);
const date = z.iso.date();
const place = { day: date.optional(), listId: id.optional() };
const after = id.nullable().describe('UUID of the previous sibling, or null to put first');
const repeat = {
  resetChecks: z.boolean().optional(),
  highlight,
  weekdays: z
    .array(z.int().min(0).max(6))
    .max(7)
    .optional()
    .describe('Weekly only. Sun=0, Mon=1 through Sat=6. Empty uses the start weekday.'),
  notes: z
    .string()
    .max(50000)
    .optional()
    .describe('Shared Markdown notes for unmodified occurrences.'),
  text,
  unit: z.enum(RECURRENCE_UNITS),
  every: z.int().min(1).max(EVERY_MAX),
  startDate: date,
  endDate: date.nullable().optional(),
};
const newId = id.optional().describe('Reuse the same UUID for retries.');
const tool = (
  name: string,
  method: Tool['method'],
  path: string,
  description: string,
  input: z.ZodObject = z.strictObject({}),
): Tool => ({ name, method, path: '/api/' + path, description, input });

export const agentTools: Tool[] = [
  tool(
    'calendar',
    'GET',
    'agent/calendar',
    'Read scheduled tasks for up to ' +
      DAYS_RANGE_MAX +
      ' days, inclusive. Defaults to today in the owner’s time zone. Only stored occurrences are included.',
    z.strictObject({ from: date.optional(), to: date.optional() }),
  ),
  tool(
    'search_tasks',
    'GET',
    'search',
    'Search titles and notes across dates and lists. Check more for truncated results.',
    z.strictObject({ q: z.string().trim().min(1).max(SEARCH_QUERY_MAX) }),
  ),
  tool('list_boards', 'GET', 'lists', 'Read tabs, lists and their undated tasks.'),
  tool('list_rules', 'GET', 'rules', 'Read active repeating task schedules.'),
  tool('list_trash', 'GET', 'trash', 'Read recently deleted tasks available for restoration.'),
  tool(
    'create_task',
    'POST',
    'todos',
    'Create a task. Specify exactly one of day or listId.',
    z.strictObject({ id: newId, text, highlight, ...place }),
  ),
  tool(
    'edit_task',
    'PATCH',
    'todos/:id',
    'Edit a task. For itemEdit supply expectedNotes with the exact current Markdown. Zero-based index. Add after index (0 for an empty list), rename, delete, or move to final index to.',
    z.strictObject({
      id,
      text: text.optional(),
      highlight,
      notes: z.string().max(50000).optional(),
      done: z.boolean().optional(),
      expectedNotes: z.string().max(50000).optional(),
      itemEdit: itemEdit.optional(),
      checklist: z
        .strictObject({
          index: z.int().nonnegative(),
          checked: z.boolean(),
          text: z.string().min(1),
        })
        .optional()
        .describe(
          'Set a Markdown checkbox by zero-based index and exact current item text, excluding its marker. Omit notes when using checklist.',
        ),
    }),
  ),
  tool(
    'move_task',
    'POST',
    'todos/:id/move',
    'Move or reorder a task. Specify exactly one of day or listId.',
    z.strictObject({ id, after, ...place }),
  ),
  tool('delete_task', 'DELETE', 'todos/:id', 'Move one task to trash.', z.strictObject({ id })),
  tool(
    'restore_task',
    'POST',
    'todos/:id/restore',
    'Restore a task from trash.',
    z.strictObject({ id }),
  ),
  tool('create_tab', 'POST', 'tabs', 'Add a tab for lists.', z.strictObject({ id: newId, name })),
  tool('rename_tab', 'PATCH', 'tabs/:id', 'Rename a tab.', z.strictObject({ id, name })),
  tool('move_tab', 'POST', 'tabs/:id/move', 'Reorder a tab.', z.strictObject({ id, after })),
  tool(
    'create_list',
    'POST',
    'lists',
    'Add a list to a tab.',
    z.strictObject({ id: newId, name, tabId: id }),
  ),
  tool('rename_list', 'PATCH', 'lists/:id', 'Rename a list.', z.strictObject({ id, name })),
  tool(
    'move_list',
    'POST',
    'lists/:id/move',
    'Move a list into a tab or reorder it.',
    z.strictObject({ id, tabId: id, after }),
  ),
  tool(
    'create_rule',
    'POST',
    'rules',
    'Create a recurring schedule or convert an existing task with sourceTodoId. Use preview_rule to parse text.',
    z.strictObject({ id: newId, ...repeat, sourceTodoId: id.optional() }),
  ),
  tool(
    'edit_rule',
    'PATCH',
    'rules/:id',
    'Edit untouched tasks. Use edit_task for one. Default updates from today. For future, pass fromOccurrence and a fresh splitId UUID reused on retries. For all, include past untouched tasks.',
    z
      .strictObject(repeat)
      .partial()
      .extend({
        id,
        scope: z.enum(['all', 'future']).optional(),
        fromOccurrence: date.optional(),
        splitId: id.optional(),
      }),
  ),
  tool(
    'delete_rule',
    'DELETE',
    'rules/:id',
    'Stop a schedule and remove untouched future occurrences.',
    z.strictObject({ id }),
  ),
];
