/**
 * Clear the offline data from the reset dialog (ADR-0009 §9).
 *
 * Only *data* caches go: `elsa-cat-*` and `elsa-img-*`, plus the IDB index. The
 * precache is the app itself and stays — an immediate offline reload must still
 * open the shell. The shell's registration is never touched.
 */
import { IDB_NAME } from "./schema";

export interface CacheStorageLike {
  keys(): Promise<readonly string[]>;
  delete(name: string): Promise<boolean>;
}

export interface IdbLike {
  delete(name: string): Promise<void>;
}

export interface ClearPorts {
  readonly caches: CacheStorageLike;
  readonly idb: IdbLike;
}

export function pickDataCaches(names: readonly string[]): string[] {
  return names.filter(
    (name) => name.startsWith("elsa-cat-") || name.startsWith("elsa-img-"),
  );
}

export async function clearAppData(
  ports: ClearPorts,
): Promise<{ readonly caches: readonly string[]; readonly removed: number }> {
  const names = pickDataCaches(await ports.caches.keys());
  let removed = 0;
  for (const name of names) {
    try {
      if (await ports.caches.delete(name)) removed += 1;
    } catch {
      // One refusing cache must not leave the rest of the data in place.
    }
  }
  try {
    await ports.idb.delete(IDB_NAME);
    removed += 1;
  } catch {
    // The index is derived data; a delete failure never aborts the reset.
  }
  return { caches: names, removed };
}
