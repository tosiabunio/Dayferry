/**
 * What this browser keeps for Dayferry between visits, so that the board opens and works without
 * a connection: the board as last seen, and the changes not yet sent. Values are kept in
 * IndexedDB under string keys. Where the browser has no IndexedDB, nothing is kept, and the app
 * works as before: online only.
 */
export interface CompanionWrite {
  key: string;
  value: unknown;
}
export interface DeviceStore {
  get<T>(key: string): Promise<T | undefined>;
  /** Put both values and remove replaced keys in one transaction. */
  set(
    key: string,
    value: unknown,
    replace?: readonly string[],
    companion?: CompanionWrite,
  ): Promise<void>;
  delete(key: string): Promise<void>;
  /** The keys that start with `prefix`. */
  keys(prefix: string): Promise<string[]>;
  /** Forgets everything, as signing out does. */
  clear(): Promise<void>;
}

const DB_NAME = 'my2do';
const STORE = 'kv';

function indexedDbStore(): DeviceStore {
  let opened: Promise<IDBDatabase> | null = null;
  const db = () => {
    opened ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('IndexedDB failed'));
    });
    return opened;
  };
  // Requests on one store run in the order they were made, so a later save always wins.
  const run = async <T>(mode: IDBTransactionMode, use: (s: IDBObjectStore) => IDBRequest<T>) => {
    const tx = (await db()).transaction(STORE, mode);
    return new Promise<T>((resolve, reject) => {
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB aborted'));
      try {
        const request = use(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(request.result);
      } catch (error) {
        tx.abort();
        reject(error);
      }
    });
  };

  return {
    get: <T>(key: string) => run('readonly', (s) => s.get(key) as IDBRequest<T | undefined>),
    set: async (key, value, replace = [], companion) => {
      await run('readwrite', (s) => {
        const request = s.put(value, key);
        if (companion) s.put(companion.value, companion.key);
        for (const old of replace) s.delete(old);
        return request;
      });
    },
    delete: async (key) => {
      await run('readwrite', (s) => s.delete(key));
    },
    keys: async (prefix) => {
      const range = IDBKeyRange.bound(prefix, `${prefix}￿`);
      return (await run('readonly', (s) => s.getAllKeys(range))).map(String);
    },
    clear: async () => {
      await run('readwrite', (s) => s.clear());
    },
  };
}

/** A store in memory: for tests, and for browsers without IndexedDB, where it keeps nothing. */
export function memoryStore(): DeviceStore {
  const values = new Map<string, unknown>();
  return {
    get: <T>(key: string) => Promise.resolve(structuredClone(values.get(key)) as T | undefined),
    set: (key, value, replace = [], companion) => {
      const copy = structuredClone({ value, companion });
      values.set(key, copy.value);
      if (copy.companion) values.set(copy.companion.key, copy.companion.value);
      for (const old of replace) values.delete(old);
      return Promise.resolve();
    },
    delete: (key) => {
      values.delete(key);
      return Promise.resolve();
    },
    keys: (prefix) => Promise.resolve([...values.keys()].filter((k) => k.startsWith(prefix))),
    clear: () => {
      values.clear();
      return Promise.resolve();
    },
  };
}

export const device: DeviceStore =
  typeof indexedDB === 'undefined' ? memoryStore() : indexedDbStore();

/** The signed-in user, remembered so that the board can open while the server is out of reach. */
export const SESSION_KEY = 'my2do-session';

export function rememberedUser<T>(): T | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function rememberUser(user: unknown): void {
  try {
    if (user) localStorage.setItem(SESSION_KEY, JSON.stringify(user));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // Storage may be full or turned off; the board then needs the server to open.
  }
}

/** Never erase a change queued by another tab while sign-out was in progress. */
export async function forgetDevice(): Promise<void> {
  rememberUser(null);
  await device.delete('snapshot').catch(() => undefined);
}
