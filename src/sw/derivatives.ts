/**
 * Derivative runtime (ADR-0009 §5/§9): cache-first, admission before any
 * `cache.put`, LRU eviction before insert, one IDB transaction for the index.
 *
 * A 4 MB body at a *valid* derivative URL is served and not stored; an original
 * URL never reaches this handler because `pickStrategy` classifies it as
 * pass-through and `shouldCache` would reject it if it did.
 */
import {
  cacheKey,
  planEvictions,
  poolForUrl,
  shouldCache,
  type IndexEntry,
  type RequestMeta,
  type ResponseMeta,
} from "$lib/pwa/cachePolicy";
import { LIMITS, type ImageFormat, type PoolName } from "$lib/pwa/limits";
import { LARGE_CACHE, TILE_CACHE } from "$lib/pwa/schema";
import type { CacheIndex } from "./cacheIndex";
import type { WorkerFetchEvent } from "./catalogue";

interface DerivativeDeps {
  readonly caches: CacheStorage;
  readonly index: CacheIndex;
}

function cacheNameFor(pool: PoolName): string {
  return pool === "tile" ? TILE_CACHE : LARGE_CACHE;
}

function responseMeta(response: Response): ResponseMeta {
  const length = response.headers.get("content-length");
  const parsedLength = length === null ? null : Number(length);
  return {
    status: response.status,
    type: response.type,
    contentType: response.headers.get("content-type"),
    contentLength: Number.isFinite(parsedLength) ? parsedLength : null,
    vary: response.headers.get("vary"),
    hasSetCookie: response.headers.get("set-cookie") !== null,
  };
}

function requestMeta(request: Request): RequestMeta {
  const headers: Record<string, string> = {};
  for (const name of ["authorization", "range"]) {
    const value = request.headers.get(name);
    if (value !== null) headers[name] = value;
  }
  return {
    url: request.url,
    origin: new URL(request.url).origin,
    method: request.method,
    credentials: request.credentials,
    headers,
  };
}

function formatOf(request: Request, response: Response): ImageFormat {
  const url = new URL(request.url);
  if (url.searchParams.get("format") === "webp") return "webp";
  if (url.searchParams.get("format") === "jpeg") return "jpeg";
  return response.headers.get("content-type")?.includes("webp") === true ? "webp" : "jpeg";
}

async function touch(index: CacheIndex, key: string): Promise<void> {
  const entries = await index.read();
  const existing = entries.find((entry) => entry.url === key);
  if (existing === undefined) return;
  await index.write([{ ...existing, lastAccess: Date.now(), indexed: true }]);
}

/**
 * Insert under the pool budget. Returns whether the body was stored; a false
 * result is the "serve, do not store" outcome, never an error.
 */
async function store(
  deps: DerivativeDeps,
  key: string,
  pool: PoolName,
  bytes: number,
  response: Response,
): Promise<boolean> {
  const index = await deps.index.read();
  const candidate: IndexEntry = { url: key, pool, bytes, lastAccess: Date.now(), indexed: true };
  const plan = planEvictions([...index, candidate], { pool, ...LIMITS.pools[pool] });
  if (!plan.admit) return false;

  const cache = await deps.caches.open(cacheNameFor(pool));
  for (const url of plan.evict) {
    const evicted = index.find((entry) => entry.url === url);
    await deps.caches.open(cacheNameFor(evicted?.pool ?? pool)).then((target) => target.delete(url));
    await deps.index.remove(url);
  }
  await cache.put(key, response.clone());
  await deps.index.write([candidate]);
  return true;
}

export async function handleDerivative(
  event: WorkerFetchEvent,
  deps: DerivativeDeps,
): Promise<Response> {
  const key = cacheKey(event.request.url);
  const pool = poolForUrl(event.request.url);
  if (pool === null) return fetch(event.request);

  const cache = await deps.caches.open(cacheNameFor(pool));
  const hit = await cache.match(key);
  if (hit !== undefined) {
    event.waitUntil(touch(deps.index, key).catch(() => undefined));
    return hit;
  }

  const response = await fetch(event.request);
  const request = requestMeta(event.request);
  const format = formatOf(event.request, response);

  let admission = shouldCache(request, responseMeta(response), format);
  if (admission.kind === "reject" && admission.reason === "no-length") {
    // The header cannot be trusted for a body we intend to measure.
    const body = await response.clone().arrayBuffer();
    admission = shouldCache(
      request,
      { ...responseMeta(response), measuredBytes: body.byteLength },
      format,
    );
    if (admission.kind === "store") {
      await store(deps, key, admission.pool, admission.bytes, response).catch(() => false);
    }
    return response;
  }

  if (admission.kind === "store") {
    await store(deps, key, admission.pool, admission.bytes, response).catch(() => false);
  }
  return response;
}
