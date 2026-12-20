/**
 * Cache schema, names and the snapshot type — the PWA's naming authority.
 *
 * Every runtime cache name derives from `CACHE_SCHEMA` here; the precache name
 * derives from the build hash, never from the schema. `activate` deletes every
 * `elsa-*` cache whose name is not current, and the reset flow enumerates
 * `DATA_CACHES`, so a name that is not produced by these functions is a leak.
 */

export const CACHE_SCHEMA = 1;
export const CACHE_PREFIX = "elsa-";
export const PRECACHE_PREFIX = "elsa-precache-";
export const IDB_NAME = "elsa-cache-index";
export const IDB_VERSION = 1;

const DATA_PREFIX = `${CACHE_PREFIX}cat-v`;
const TILE_PREFIX = `${CACHE_PREFIX}img-tile-v`;
const LARGE_PREFIX = `${CACHE_PREFIX}img-large-v`;

export function dataCacheNames(schema: number): {
  readonly collection: string;
  readonly tile: string;
  readonly large: string;
} {
  return {
    collection: `${DATA_PREFIX}${schema}`,
    tile: `${TILE_PREFIX}${schema}`,
    large: `${LARGE_PREFIX}${schema}`,
  };
}

export const COLLECTION_CACHE = dataCacheNames(CACHE_SCHEMA).collection;
export const TILE_CACHE = dataCacheNames(CACHE_SCHEMA).tile;
export const LARGE_CACHE = dataCacheNames(CACHE_SCHEMA).large;

/** Exactly the caches the reset-cache action may delete. */
export const DATA_CACHES: readonly string[] = [COLLECTION_CACHE, TILE_CACHE, LARGE_CACHE];

export function precacheCacheName(buildHash: string): string {
  return `${PRECACHE_PREFIX}${buildHash}`;
}

/** Query keys that are never intercepted, let alone stored (ADR-0009 §5). */
export const NEVER_CACHED_QUERY_KEYS = ["download", "view", "capabilities", "thumb"] as const;

/** The closed rendition ladder; a rung not in this list is not a derivative. */
export const DERIVATIVE_SIZES = ["tile", "pack", "detail"] as const;

export interface ManifestBody {
  readonly photos: readonly { readonly id: string }[];
  readonly generated: string;
}

/**
 * The one shape check the worker and the page agree on. A guarded parse: only
 * a `photos` array of objects with a string `id` plus a string `generated` is
 * a manifest; everything else is `null` (a malformed body never replaces a
 * good snapshot).
 */
export function parseManifestBody(text: string): ManifestBody | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;

  const record = parsed as { readonly photos?: unknown; readonly generated?: unknown };
  if (typeof record.generated !== "string" || !Array.isArray(record.photos)) return null;

  const photos: { id: string }[] = [];
  for (const entry of record.photos) {
    if (typeof entry !== "object" || entry === null) return null;
    const id = (entry as { readonly id?: unknown }).id;
    if (typeof id !== "string") return null;
    photos.push({ id });
  }
  return { photos, generated: record.generated };
}

/**
 * The application-data snapshot written by `src/sw/catalogue.ts`. It is our own
 * serialisation, never the `no-store` response object (ADR-0009 §5).
 */
export interface CatalogueSnapshot {
  readonly schema: number;
  readonly generated: string;
  readonly fetchedAt: number;
  readonly body: string;
}

export function isCurrentSnapshot(value: unknown): value is CatalogueSnapshot {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const record = value as {
    readonly schema?: unknown;
    readonly generated?: unknown;
    readonly fetchedAt?: unknown;
    readonly body?: unknown;
  };
  if (record.schema !== CACHE_SCHEMA) return false;
  if (typeof record.generated !== "string") return false;
  if (typeof record.fetchedAt !== "number" || !Number.isFinite(record.fetchedAt)) return false;
  if (typeof record.body !== "string") return false;
  return parseManifestBody(record.body) !== null;
}
