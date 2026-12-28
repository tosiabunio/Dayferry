import { SEARCH_QUERY_MAX, type SearchResponse } from '@dayferry/domain';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { parse } from '../input.ts';
import { search } from '../search.ts';

const searchQuery = z.object({
  q: z
    .string()
    .trim()
    .min(1, 'Search for something')
    .max(SEARCH_QUERY_MAX, `A search is at most ${SEARCH_QUERY_MAX} characters`),
});

export function registerSearchRoutes(app: FastifyInstance): void {
  const { db } = app.ctx;
  app.get('/api/search', async (req): Promise<SearchResponse> => {
    const { q } = parse(searchQuery, req.query);
    return search(db, q);
  });
}
