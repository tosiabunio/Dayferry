import { randomBytes, randomUUID } from 'node:crypto';
import {
  CHANGED_AT_HEADER,
  CLIENT_HEADER,
  todayIn,
  type AgentActivity,
  type AgentOverview,
  type AgentScope,
  type AgentToken,
} from '@dayferry/domain';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { hashToken } from '../auth.ts';
import { agentTools } from '../agentTools.ts';
import { notFound } from '../errors.ts';
import { daysQuery, idParam, parse } from '../input.ts';
import { getSettings } from '../settings.ts';
import { todosOnDays } from '../todos.ts';

interface Agent {
  id: string;
  scope: AgentScope;
  operation: string;
}
declare module 'fastify' {
  interface FastifyRequest {
    agent: Agent | null;
  }
}
const issue = z.strictObject({
  name: z.string().trim().min(1).max(60),
  scope: z.enum(['read', 'write']),
  days: z.int().min(1).max(365),
});
const byRoute = new Map(agentTools.map((tool) => [tool.method + ' ' + tool.path, tool.name]));

function lookup(app: FastifyInstance, req: FastifyRequest) {
  const match = /^Bearer ((?:dayferry|my2do)_[A-Za-z0-9_-]{43})$/i.exec(
    req.headers.authorization ?? '',
  );
  if (!match) return;
  const { db, now, config } = app.ctx;
  return db
    .prepare<[string, string, string | null, string | null], { id: string; scope: AgentScope }>(
      `
 SELECT t.id,t.scope FROM agent_tokens t JOIN users u ON u.id=t.user_id
 WHERE t.token_hash=? AND t.expires_at>? AND t.revoked_at IS NULL AND (? IS NULL OR lower(u.email)=lower(?))`,
    )
    .get(hashToken(match[1]!), now().toISOString(), config.allowedEmail, config.allowedEmail);
}

export function registerAgentAuth(app: FastifyInstance) {
  const { db, now } = app.ctx;
  app.decorateRequest('agent', null);
  app.addHook('onRequest', async (req, reply) => {
    if (req.headers.authorization === undefined || !req.url.startsWith('/api/')) return;
    reply.header('cache-control', 'no-store');
    const token = lookup(app, req);
    if (!token)
      return reply.code(401).send({ message: 'Invalid, expired or revoked agent token.' });
    // Browser replay timestamps and event suppression IDs never come from agents.
    delete req.headers[CHANGED_AT_HEADER];
    delete req.headers[CLIENT_HEADER];
    const operation = byRoute.get(req.method + ' ' + req.routeOptions.url);
    const access = req.method === 'GET' && req.routeOptions.url === '/api/agent/access';
    req.agent = { ...token, operation: operation ?? (access ? 'access' : 'forbidden') };
    if ((!operation && !access) || (req.method !== 'GET' && token.scope !== 'write')) {
      return reply.code(403).send({ message: 'Agent permission denied.' });
    }
  });
  // Revocation may have happened while the request body was still arriving.
  app.addHook('preHandler', async (req, reply) => {
    if (req.agent && !lookup(app, req))
      return reply.code(401).send({ message: 'Agent access expired or revoked.' });
  });
  app.addHook('onSend', async (req, reply, payload) => {
    if (req.agent && req.agent.operation !== 'access') {
      const target = z.uuid().safeParse((req.params as { id?: string } | undefined)?.id);
      db.prepare(
        'INSERT INTO agent_history(token_id,at,operation,target,status) VALUES(?,?,?,?,?)',
      ).run(
        req.agent.id,
        now().toISOString(),
        req.agent.operation,
        target.success ? target.data : null,
        reply.statusCode,
      );
    }
    return payload;
  });
}

export function registerAgentRoutes(app: FastifyInstance) {
  const { db, now } = app.ctx;
  app.get('/api/agent/access', async (req, reply) => {
    if (!req.agent) return reply.code(401).send({ message: 'Agent token required.' });
    return { scope: req.agent.scope };
  });
  app.get('/api/agent/calendar', async (req) => {
    const timezone = getSettings(db).timezone;
    const today = todayIn(timezone, now());
    const query = req.query as { from?: string; to?: string };
    const { from, to } = parse(daysQuery, {
      from: query.from ?? today,
      to: query.to ?? query.from ?? today,
    });
    return { today, timezone, from, to, todos: todosOnDays(db, from, to) };
  });
  app.get('/api/agents', async (req, reply): Promise<AgentOverview> => {
    reply.header('cache-control', 'no-store');
    const user = req.user!.id;
    const tokens = db
      .prepare<[string], AgentToken>(
        `SELECT id,name,scope,created_at AS createdAt,expires_at AS expiresAt,revoked_at AS revokedAt FROM agent_tokens WHERE user_id=? ORDER BY rowid DESC`,
      )
      .all(user);
    const history = db
      .prepare<[string], AgentActivity>(
        `SELECT h.id,t.name,h.token_id AS tokenId,h.operation,h.target,h.at,h.status FROM agent_history h JOIN agent_tokens t ON t.id=h.token_id WHERE t.user_id=? ORDER BY h.id DESC LIMIT 100`,
      )
      .all(user);
    return { tokens, history, now: now().toISOString() };
  });
  app.post('/api/agents', async (req, reply) => {
    const { name, scope, days } = parse(issue, req.body);
    const token = 'dayferry_' + randomBytes(32).toString('base64url');
    const id = randomUUID();
    const at = now();
    const expiresAt = new Date(at.getTime() + days * 86400000).toISOString();
    db.prepare(
      'INSERT INTO agent_tokens(id,user_id,name,scope,token_hash,created_at,expires_at) VALUES(?,?,?,?,?,?,?)',
    ).run(id, req.user!.id, name, scope, hashToken(token), at.toISOString(), expiresAt);
    return reply.header('cache-control', 'no-store').code(201).send({ id, token, expiresAt });
  });
  app.delete('/api/agents/:id', async (req, reply) => {
    const result = db
      .prepare(
        'UPDATE agent_tokens SET token_hash=NULL,revoked_at=coalesce(revoked_at,?) WHERE id=? AND user_id=?',
      )
      .run(now().toISOString(), idParam(req.params), req.user!.id);
    if (!result.changes) throw notFound();
    return reply.code(204).send();
  });
}
