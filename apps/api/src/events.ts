import { CLIENT_HEADER, type ChangeEvent } from '@dayferry/domain';
import type { FastifyRequest } from 'fastify';

interface Listener {
  send: (change: ChangeEvent) => void;
  end: () => void;
}

/**
 * Tells every open tab that something changed, so the PC shows what was just done on the phone.
 * The tabs listen on `GET /api/events` and load the changed days again themselves; an event
 * carries no to-dos, only where to look.
 */
export class EventHub {
  private readonly listeners = new Set<Listener>();

  /** Starts listening; the returned function stops. */
  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  publish(change: ChangeEvent): void {
    for (const listener of this.listeners) listener.send(change);
  }

  /** How many tabs are listening. */
  get size(): number {
    return this.listeners.size;
  }

  /** Ends every stream, so the server can close. */
  endAll(): void {
    for (const listener of this.listeners) listener.end();
    this.listeners.clear();
  }
}

/** The client id a tab sent, if it is a plausible one. */
export function sourceOf(req: FastifyRequest): string | null {
  const value = req.headers[CLIENT_HEADER];
  return typeof value === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(value) ? value : null;
}

/** The days among these, once each and in order, leaving out nulls. */
export const daysOf = (...days: (string | null | undefined)[]): string[] =>
  [...new Set(days.filter((d): d is string => !!d))].sort();
