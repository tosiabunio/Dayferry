import { randomUUID } from 'node:crypto';
import { itemEdit } from '../itemEdit.ts';
import {
  checklist,
  setChecked,
  editItem,
  todayIn,
  type DaysResponse,
  type MoveTodoResponse,
  type Todo,
} from '@dayferry/domain';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { conflict } from '../errors.ts';
import { highlight } from '../highlight.ts';
import { daysOf, sourceOf } from '../events.ts';
import { calendarDate, changedAt, daysQuery, idParam, parse, todoText, uuid } from '../input.ts';
import { rollOver } from '../rollover.ts';
import { generateInstances } from '../rules.ts';
import { getSettings } from '../settings.ts';
import {
  createTodo,
  deleteTodo,
  getTodo,
  moveTodo,
  restoreTodo,
  todoExists,
  todosOnDays,
  trash,
  updateTodo,
  type TodoPlace,
} from '../todos.ts';

/** A day or a list, exactly one of them. */
const place = { day: calendarDate.optional(), listId: uuid.optional() };
const onePlace = (body: { day?: string | undefined; listId?: string | undefined }) =>
  (body.day === undefined) !== (body.listId === undefined);
const ONE_PLACE = 'Give a day or a list, one of them';
const toPlace = (body: { day?: string | undefined; listId?: string | undefined }): TodoPlace =>
  body.listId !== undefined ? { listId: body.listId } : { day: body.day! };

const createBody = z
  .strictObject({
    id: z.uuid().optional(),
    ...place,
    notes: z.string().max(50000).optional(),
    atTop: z.boolean().optional(),
    copyImagesFrom: uuid.optional(),
    highlight,
    text: todoText,
  })
  .refine(onePlace, ONE_PLACE);

const updateBody = z
  .strictObject({
    text: todoText.optional(),
    highlight,
    notes: z.string().max(50_000).optional(),
    done: z.boolean().optional(),
    expectedNotes: z.string().max(50000).optional(),
    itemEdit: itemEdit.optional(),
    checklist: z
      .strictObject({ index: z.int().nonnegative(), checked: z.boolean(), text: z.string().min(1) })
      .optional(),
  })
  .refine((b) => Object.keys(b).length > 0, 'Nothing to change');

const moveBody = z.strictObject({ ...place, after: uuid.nullable() }).refine(onePlace, ONE_PLACE);

export function registerTodoRoutes(app: FastifyInstance): void {
  const { db, now } = app.ctx;

  /** Tells the other tabs where these to-dos were or are now. */
  const changed = (req: FastifyRequest, ...todos: Pick<Todo, 'day' | 'listId'>[]) => {
    const days = daysOf(...todos.map((t) => t.day));
    const lists = todos.some((t) => t.listId !== null);
    if (days.length > 0 || lists)
      app.events.publish({ days, lists, rules: false, settings: false, source: sourceOf(req) });
  };

  // Loading days is where a new day starts: the unfinished to-dos of earlier days move to today
  // before the answer is put together. It is also where repeating to-dos get made, for the days
  // asked for that do not have them yet.
  app.get('/api/days', async (req): Promise<DaysResponse> => {
    const { from, to } = parse(daysQuery, req.query);
    const today = todayIn(getSettings(db).timezone, now());
    const touched = [...rollOver(db, today, now()), ...generateInstances(db, today, to, now())];
    changed(req, ...touched.map((day) => ({ day, listId: null })));
    return { today, from, to, todos: todosOnDays(db, from, to) };
  });

  app.get('/api/todos/:id/previous', async (req, reply) => {
    const task = getTodo(db, idParam(req.params));
    const previous = db
      .prepare(
        'SELECT occurrence,notes FROM todos WHERE rule_id=? AND occurrence<? AND deleted_at IS NULL ORDER BY occurrence DESC LIMIT 1',
      )
      .get(task.ruleId, task.occurrence);
    return reply.header('Cache-Control', 'no-store').send({ previous: previous ?? null });
  });

  app.get('/api/trash', async (_req, reply) =>
    reply.header('cache-control', 'no-store').send(trash(db, now())),
  );

  // Changes to a to-do carry the time they were made (`x-my2do-changed-at`), so that one kept
  // offline and sent late cannot undo a later one from another device.

  app.post('/api/todos', async (req, reply): Promise<Todo> => {
    const body = parse(createBody, req.body);
    // Sent again after its answer was lost, it finds the to-do there already.
    const again = body.id !== undefined && todoExists(db, body.id);
    const at = now();
    const edited = changedAt(req, at);
    const todo = db.transaction(() => {
      const created = createTodo(
        db,
        {
          ...toPlace(body),
          id: body.id,
          atTop: body.atTop,
          text: body.text,
          notes: body.notes,
          highlight: body.highlight,
        },
        at,
        edited,
      );
      if (!again && body.copyImagesFrom) {
        const source = getTodo(db, body.copyImagesFrom);
        const copy = db.prepare(
          'INSERT INTO task_images (id,todo_id,full,thumb) SELECT ?,?,full,thumb FROM task_images WHERE id=?',
        );
        for (const image of source.imageIds ?? []) copy.run(randomUUID(), created.id, image);
        return getTodo(db, created.id);
      }
      return created;
    })();
    if (again) return todo;
    changed(req, todo, { day: body.day ?? null, listId: body.listId ?? null });
    reply.status(201);
    return todo;
  });

  app.patch('/api/todos/:id', async (req): Promise<Todo> => {
    const id = idParam(req.params);
    const at = now();
    const edited = changedAt(req, at);
    const before = getTodo(db, id);
    const {
      checklist: change,
      itemEdit: operation,
      expectedNotes,
      ...patch
    } = parse(updateBody, req.body);
    if (
      expectedNotes !== undefined &&
      before.notes !== expectedNotes &&
      before.notes !== patch.notes
    )
      throw conflict('Notes changed on another device.');
    if (operation) {
      if (change || patch.notes !== undefined || expectedNotes === undefined)
        throw conflict('Supply the current notes.');
      const notes = editItem(before.notes, operation);
      if (notes === before.notes || notes.length > 50000) throw conflict('Invalid item edit.');
      patch.notes = notes;
    }
    if (!change && !Object.keys(patch).length) throw conflict('Missing update.');
    if (change) {
      if (patch.notes !== undefined || checklist(before.notes)[change.index]?.text !== change.text)
        throw conflict('Check the current checklist before editing.');
      patch.notes = setChecked(before.notes, change.index, change.checked);
    }
    const todo = updateTodo(
      db,
      id,
      patch,
      at,
      edited,
      edited ? todayIn(getSettings(db).timezone, new Date(edited)) : undefined,
    );
    changed(req, before, todo);
    return todo;
  });

  app.post('/api/todos/:id/move', async (req): Promise<MoveTodoResponse> => {
    const id = idParam(req.params);
    const body = parse(moveBody, req.body);
    const at = now();
    const { from, todo, others } = moveTodo(
      db,
      id,
      { ...toPlace(body), after: body.after },
      at,
      changedAt(req, at),
    );
    changed(req, from, todo);
    return { todo, others };
  });

  // A delete that came too late leaves the to-do, and answers with it, so the client shows it
  // again; otherwise there is nothing to answer.
  app.delete('/api/todos/:id', async (req, reply) => {
    const at = now();
    const { todo, deleted } = deleteTodo(db, idParam(req.params), at, changedAt(req, at));
    if (!deleted) return todo;
    changed(req, todo);
    return reply.status(204).send();
  });

  app.post('/api/todos/:id/restore', async (req): Promise<Todo> => {
    const at = now();
    const todo = restoreTodo(db, idParam(req.params), at, changedAt(req, at));
    changed(req, todo);
    return todo;
  });
}
