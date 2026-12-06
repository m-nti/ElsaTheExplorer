/**
 * IndexedDB LRU index (`elsa-cache-index`) — bytes, pool and `lastAccess` per
 * cached derivative. It decides nothing: the policy is passed in
 * (`planEvictions`), this module only stores and returns the rows.
 *
 * A lost row is self-healing: `read()` marks every row `indexed: true`, and an
 * entry found in a cache but absent from the index is treated as evictable
 * first by the planner.
 */
import type { IndexEntry } from "$lib/pwa/cachePolicy";
import { IDB_NAME, IDB_VERSION } from "$lib/pwa/schema";

const STORE = "entries";

export interface CacheIndex {
  read(): Promise<IndexEntry[]>;
  write(entries: readonly IndexEntry[]): Promise<void>;
  remove(url: string): Promise<void>;
}

function requestAsPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("indexeddb request failed"));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("indexeddb transaction failed"));
    transaction.onabort = () => reject(transaction.error ?? new Error("indexeddb transaction aborted"));
  });
}

export function createCacheIndex(factory: IDBFactory = indexedDB): CacheIndex {
  let database: Promise<IDBDatabase> | null = null;

  const open = (): Promise<IDBDatabase> => {
    database ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = factory.open(IDB_NAME, IDB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "url" });
      };
      request.onsuccess = () => {
        const db = request.result;
        // A reset deletes the database from the page; an open worker connection
        // would block it forever, so close on versionchange and reopen lazily.
        db.onversionchange = () => {
          db.close();
          database = null;
        };
        resolve(db);
      };
      request.onerror = () => reject(request.error ?? new Error("indexeddb open failed"));
    });
    return database;
  };

  return {
    async read(): Promise<IndexEntry[]> {
      const db = await open();
      const transaction = db.transaction(STORE, "readonly");
      const rows = await requestAsPromise(
        transaction.objectStore(STORE).getAll() as IDBRequest<IndexEntry[]>,
      );
      return rows.map((row) => ({ ...row, indexed: true }));
    },

    async write(entries: readonly IndexEntry[]): Promise<void> {
      if (entries.length === 0) return;
      const db = await open();
      const transaction = db.transaction(STORE, "readwrite");
      const store = transaction.objectStore(STORE);
      for (const entry of entries) store.put(entry);
      await transactionDone(transaction);
    },

    async remove(url: string): Promise<void> {
      const db = await open();
      const transaction = db.transaction(STORE, "readwrite");
      transaction.objectStore(STORE).delete(url);
      await transactionDone(transaction);
    },
  };
}
