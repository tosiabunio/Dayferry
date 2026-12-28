import type { ChangeEvent } from '@dayferry/domain';
import { useEffect } from 'react';
import type { BoardStore } from './store.ts';

/** How long to wait before listening again after the server refused the stream. */
const RECONNECT_MS = 10_000;
/** How often to look at the clock for a new day, while the board is open. */
const DAY_CHECK_MS = 60_000;

/**
 * Keeps the board up to date with the server while it is open: changes made on another device
 * arrive as events, and what was missed while the tab was hidden or offline is loaded when it
 * comes back. A board left open overnight moves to the new day, which rolls unfinished to-dos
 * over.
 */
export function useLiveUpdates(store: BoardStore): void {
  useEffect(() => {
    let source: EventSource | null = null;
    let reconnect: ReturnType<typeof setTimeout> | undefined;
    let opened = false;

    const connect = () => {
      source = new EventSource('/api/events');
      source.addEventListener('open', () => {
        // After a drop the browser connects again by itself; events sent meanwhile are lost.
        if (opened) void store.catchUp();
        opened = true;
      });
      source.addEventListener('change', (e) => {
        store.onChange(JSON.parse((e as MessageEvent<string>).data) as ChangeEvent);
      });
      source.addEventListener('error', () => {
        if (source?.readyState !== EventSource.CLOSED) return;
        // The server answered with something other than a stream, a 401 most likely. A load
        // finds out whether the session is over; the stream is tried again later.
        source = null;
        void store.catchUp();
        reconnect = setTimeout(connect, RECONNECT_MS);
      });
    };
    connect();

    const catchUp = () => {
      if (document.visibilityState !== 'visible') return;
      void store.catchUp();
      if (!source) {
        clearTimeout(reconnect);
        connect();
      }
    };
    document.addEventListener('visibilitychange', catchUp);
    window.addEventListener('online', catchUp);
    const dayCheck = setInterval(() => store.checkToday(), DAY_CHECK_MS);

    return () => {
      source?.close();
      clearTimeout(reconnect);
      clearInterval(dayCheck);
      document.removeEventListener('visibilitychange', catchUp);
      window.removeEventListener('online', catchUp);
    };
  }, [store]);
}
