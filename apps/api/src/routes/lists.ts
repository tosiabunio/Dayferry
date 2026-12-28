import type { List, ListsResponse, Tab } from '@dayferry/domain';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { sourceOf } from '../events.ts';
import { idParam, listName, parse, uuid } from '../input.ts';
import {
  createList,
  createTab,
  deleteList,
  deleteTab,
  getLists,
  listExists,
  moveList,
  moveTab,
  renameList,
  renameTab,
  tabExists,
} from '../lists.ts';

const createTabBody = z.strictObject({ id: z.uuid().optional(), name: listName });
const createListBody = z.strictObject({ id: z.uuid().optional(), tabId: uuid, name: listName });
const renameBody = z.strictObject({ name: listName });
const moveTabBody = z.strictObject({ after: uuid.nullable() });
const moveListBody = z.strictObject({ tabId: uuid, after: uuid.nullable() });

/** The undated lists in the lower pane, and the tabs that group them. */
export function registerListRoutes(app: FastifyInstance): void {
  const { db, now } = app.ctx;

  /** Tells the other tabs that the lists changed. */
  const changed = (req: FastifyRequest) =>
    app.events.publish({
      days: [],
      lists: true,
      rules: false,
      settings: false,
      source: sourceOf(req),
    });

  app.get('/api/lists', async (): Promise<ListsResponse> => getLists(db));

  // Sent again after its answer was lost, a new tab or list finds itself there already.
  app.post('/api/tabs', async (req, reply): Promise<Tab> => {
    const body = parse(createTabBody, req.body);
    const again = body.id !== undefined && tabExists(db, body.id);
    const tab = createTab(db, body, now());
    if (again) return tab;
    changed(req);
    reply.status(201);
    return tab;
  });

  app.patch('/api/tabs/:id', async (req): Promise<Tab> => {
    const tab = renameTab(db, idParam(req.params), parse(renameBody, req.body).name, now());
    changed(req);
    return tab;
  });

  app.post('/api/tabs/:id/move', async (req): Promise<Tab[]> => {
    const tabs = moveTab(db, idParam(req.params), parse(moveTabBody, req.body).after, now());
    changed(req);
    return tabs;
  });

  app.delete('/api/tabs/:id', async (req, reply) => {
    deleteTab(db, idParam(req.params), now());
    changed(req);
    return reply.status(204).send();
  });

  app.post('/api/lists', async (req, reply): Promise<List> => {
    const body = parse(createListBody, req.body);
    const again = body.id !== undefined && listExists(db, body.id);
    const list = createList(db, body, now());
    if (again) return list;
    changed(req);
    reply.status(201);
    return list;
  });

  app.patch('/api/lists/:id', async (req): Promise<List> => {
    const list = renameList(db, idParam(req.params), parse(renameBody, req.body).name, now());
    changed(req);
    return list;
  });

  app.post('/api/lists/:id/move', async (req): Promise<List[]> => {
    const lists = moveList(db, idParam(req.params), parse(moveListBody, req.body), now());
    changed(req);
    return lists;
  });

  app.delete('/api/lists/:id', async (req, reply) => {
    deleteList(db, idParam(req.params), now());
    changed(req);
    return reply.status(204).send();
  });
}
