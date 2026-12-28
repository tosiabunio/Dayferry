import type { ChangeEvent } from '@dayferry/domain';
import type { FastifyInstance } from 'fastify';

/** A comment line now and then keeps proxies from closing a quiet stream. */
const HEARTBEAT_MS = 25_000;
/** How long the browser waits before it connects again after losing the stream. */
const RETRY_MS = 3_000;

/**
 * `GET /api/events`: a server-sent event stream that says "these days changed" whenever any tab
 * changes something. It needs the owner signed in, like every API route; the browser's
 * EventSource sends the session cookie and connects again by itself after a drop.
 */
export function registerEventRoutes(app: FastifyInstance): void {
  app.get('/api/events', (req, reply) => {
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      ...app.securityHeaders,
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      // Asks a proxy in front not to hold events back in a buffer.
      'x-accel-buffering': 'no',
    });
    res.write(`retry: ${RETRY_MS}\n\n`);

    const heartbeat = setInterval(() => res.write(': ping\n\n'), HEARTBEAT_MS);
    const unsubscribe = app.events.subscribe({
      send: (change: ChangeEvent) =>
        res.write(`event: change\ndata: ${JSON.stringify(change)}\n\n`),
      end: () => {
        stop();
        res.end();
      },
    });
    function stop() {
      clearInterval(heartbeat);
      unsubscribe();
    }
    req.raw.on('close', stop);
    // A write racing a dropped connection must not bring the server down.
    res.on('error', stop);
  });
}
