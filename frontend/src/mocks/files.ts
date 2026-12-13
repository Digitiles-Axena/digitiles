/**
 * Demo-only file store for the MOCK API: uploaded images are kept in the browser's IndexedDB (localStorage is far
 * too small for images). Falls back to memory where IndexedDB is unavailable (server, tests, private mode).
 */
const DB_NAME = 'digitiles-mock-files';
const STORE = 'files';
/** Raw bytes + type rather than a Blob: bytes survive IndexedDB and every fetch implementation (browser, jsdom, Node) unchanged. */
export interface MockFile {
  type: string;
  data: ArrayBuffer;
}
const memory = new Map<string, MockFile>();

function open(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  const db = await open();
  if (!db) return null;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

export const mockFiles = {
  async put(key: string, file: MockFile) {
    memory.set(key, file);
    await run('readwrite', (s) => s.put(file, key));
  },
  async get(key: string): Promise<MockFile | null> {
    return memory.get(key) ?? ((await run<MockFile>('readonly', (s) => s.get(key))) || null);
  },
  async remove(keys: string[]) {
    for (const k of keys) {
      memory.delete(k);
      await run('readwrite', (s) => s.delete(k));
    }
  },
  async clear() {
    memory.clear();
    await run('readwrite', (s) => s.clear());
  },
};
