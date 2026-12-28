import type { Change } from './api.ts';
import type { CompanionWrite, DeviceStore } from './device.ts';
import { newId } from './uuid.ts';

/** A change on its way to the server, in the order it was made. */
export interface Outgoing {
  /** The row it changes, which stays as shown here until the change is through. */
  rowId: string;
  change: Change;
  /** When it was made, by this device's clock: the server lets a later change win. */
  at: string;
  /** Runs once the server has it; lost if the page closes first, so a load follows instead. */
  then?: () => void;
}

/** The changes not yet sent, as kept on the device under `outbox:<store id>`. */
interface SavedOutbox {
  /** Whose changes they are: only a board of the same user sends them. */
  userId: string | null;
  entries: Omit<Outgoing, 'then'>[];
}

const OUTBOX_PREFIX = 'outbox:';
/** Held by each open board for as long as it is open, so that others leave its outbox alone. */
const OUTBOX_LOCK = 'my2do-outbox:';
const ADOPT_LOCK = 'my2do-adopt';

/** Waits for a lock and holds it until the function returned is called. */
function hold(locks: LockManager, name: string): Promise<() => void> {
  return new Promise((acquired, reject) => {
    void locks.request(name, () => new Promise<void>((release) => acquired(release))).catch(reject);
  });
}

export class Outbox {
  /** Changes waiting for the server, oldest first, sent one after another. */
  private readonly entries: Outgoing[] = [];
  private replacing: string[] = [];

  /** How many changes to each row (to-do, list, or tab) are still waiting for the server. */
  private readonly pending = new Map<string, number>();
  /** This board's own id, naming its outbox on the device and the lock that guards it. */
  private readonly boardId = newId();

  constructor(
    private readonly device: DeviceStore,
    private readonly userId: string | null,
    private readonly locks: LockManager | null,
  ) {}

  acquire() {
    return this.locks ? hold(this.locks, OUTBOX_LOCK + this.boardId) : null;
  }

  get size() {
    return this.entries.length;
  }
  get first() {
    return this.entries[0];
  }
  isPending(id: string) {
    return this.pending.has(id);
  }

  enqueue(rowId: string, change: Change, then?: () => void) {
    this.pending.set(rowId, (this.pending.get(rowId) ?? 0) + 1);
    this.entries.push({ rowId, change, at: new Date().toISOString(), ...(then ? { then } : {}) });
  }

  remove(sent: Outgoing) {
    if (this.first !== sent) throw new Error('Out of order acknowledgement');
    this.entries.shift();
    const left = (this.pending.get(sent.rowId) ?? 1) - 1;
    if (left > 0) this.pending.set(sent.rowId, left);
    else this.pending.delete(sent.rowId);
  }

  /** Include other tabs and closed boards before signing this browser out. */
  async hasUnsent(): Promise<boolean> {
    if (this.entries.length) return true;
    for (const key of await this.device.keys(OUTBOX_PREFIX)) {
      const saved = await this.device.get<SavedOutbox>(key);
      if (saved?.userId === this.userId && saved.entries.length) return true;
    }
    return this.entries.length > 0;
  }

  /** Takes over the outboxes of boards no longer open, oldest change first. */
  async adopt(
    current: () => boolean,
    sending: () => boolean,
    changed: (hasEntries: boolean) => Promise<void>,
  ): Promise<void> {
    const take = async () => {
      const held = this.locks
        ? new Set(((await this.locks.query()).held ?? []).map((lock) => lock.name))
        : null;
      const own = OUTBOX_PREFIX + this.boardId;
      const keys = (await this.device.keys(OUTBOX_PREFIX)).filter(
        (key) => key !== own && !held?.has(OUTBOX_LOCK + key.slice(OUTBOX_PREFIX.length)),
      );
      const found: Outgoing[] = [];
      const taken: string[] = [];
      for (const key of keys) {
        const saved = await this.device.get<SavedOutbox>(key);
        if (saved && saved.userId !== this.userId) continue;
        found.push(...(saved?.entries ?? []));
        taken.push(key);
      }
      if (!current() || taken.length === 0) return;
      found.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
      for (const entry of found)
        this.pending.set(entry.rowId, (this.pending.get(entry.rowId) ?? 0) + 1);
      // Older than any change made here; one already on its way stays first.
      this.entries.splice(sending() ? 1 : 0, 0, ...found);
      // Writing our copy and removing the sources commit together.
      this.replacing = taken;
      await changed(found.length > 0);
    };
    if (this.locks) await this.locks.request(ADOPT_LOCK, take);
    else await take();
  }

  async persist(snapshot?: CompanionWrite): Promise<void> {
    const key = OUTBOX_PREFIX + this.boardId;
    const entries = this.entries.map(({ rowId, change, at }) => ({ rowId, change, at }));
    const saved: SavedOutbox = { userId: this.userId, entries };
    const sources = this.replacing;
    if (entries.length || sources.length) await this.device.set(key, saved, sources, snapshot);
    else if (snapshot) await this.device.set(snapshot.key, snapshot.value, [key]);
    else await this.device.delete(key);
    if (this.replacing === sources) this.replacing = [];
  }
}
