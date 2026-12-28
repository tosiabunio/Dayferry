/**
 * A limit on how much one address may ask of the instance in a minute while not signed in. The
 * owner is never limited; this keeps strangers from hammering the sign-in. Counted in memory, in
 * whole minutes from an address's first request.
 */
const WINDOW_MS = 60_000;
/** Addresses remembered at once; beyond it the finished minutes are forgotten, then everything. */
const MAX_KEYS = 50_000;
/** What a request that costs the server much counts as, such as starting a sign-in. */
export const COSTLY = 10;

declare module 'fastify' {
  interface FastifyContextConfig {
    /** The route does much work for one request, so it counts as COSTLY ones. */
    costly?: boolean;
  }
}

export class RateLimiter {
  private windows = new Map<string, { used: number; until: number }>();
  readonly perMinute: number;
  private readonly now: () => number;

  constructor(perMinute: number, now: () => number = Date.now) {
    this.perMinute = perMinute;
    this.now = now;
  }

  /** Counts a request against `key`. Returns 0, or the seconds until the key may ask again. */
  take(key: string, cost = 1): number {
    const now = this.now();
    let window = this.windows.get(key);
    if (!window || window.until <= now) {
      if (this.windows.size >= MAX_KEYS) this.forget(now);
      window = { used: 0, until: now + WINDOW_MS };
      this.windows.set(key, window);
    }
    if (window.used >= this.perMinute) return Math.ceil((window.until - now) / 1000);
    window.used += cost;
    return 0;
  }

  private forget(now: number): void {
    for (const [key, window] of this.windows) if (window.until <= now) this.windows.delete(key);
    if (this.windows.size >= MAX_KEYS) this.windows.clear();
  }
}
