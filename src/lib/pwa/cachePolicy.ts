/**
 * Pure cache policy: admission, routing, cache keys and eviction (ADR-0009 §4,
 * §5, §9). No `self`, no `caches`, no DOM, no IndexedDB — the worker wires these
 * decisions to the browser APIs, and Vitest can exhaust the rules.
 */
import {
  ceilingFor,
  poolFor,
  type ImageFormat,
  type PoolBudget,
  type PoolName,
  type Rendition,
} from "./limits";
import { DERIVATIVE_SIZES, NEVER_CACHED_QUERY_KEYS } from "./schema";

export interface RequestMeta {
  readonly url: string;
  readonly origin: string;
  readonly method: string;
  readonly credentials?: string;
  readonly headers?: Readonly<Record<string, string>>;
  readonly range?: boolean;
}

export interface ResponseMeta {
  readonly status: number;
  readonly type?: string;
  readonly contentType?: string | null;
  readonly contentLength?: number | null;
  readonly vary?: string | null;
  readonly hasSetCookie?: boolean;
  readonly measuredBytes?: number | null;
}

export type RejectReason =
  | "cross-origin"
  | "not-get"
  | "range"
  | "partial"
  | "not-200"
  | "opaque"
  | "never-cached"
  | "not-a-derivative"
  | "credentials"
  | "authorization"
  | "not-image"
  | "set-cookie"
  | "vary"
  | "no-length";

export type Admission =
  | { readonly kind: "store"; readonly pool: PoolName; readonly bytes: number }
  | { readonly kind: "serve-only"; readonly reason: "too-large" }
  | { readonly kind: "reject"; readonly reason: RejectReason };

const DERIVATIVE_SET: ReadonlySet<string> = new Set(DERIVATIVE_SIZES);

function parseUrl(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

function hasNeverCachedQuery(url: URL): boolean {
  return NEVER_CACHED_QUERY_KEYS.some((key) => url.searchParams.has(key));
}

function renditionOf(url: URL): Rendition | null {
  if (url.pathname === "/photos.php") {
    const image = url.searchParams.get("image");
    const size = url.searchParams.get("size");
    const version = url.searchParams.get("v");
    if (!image || !size || version === null || version === "") return null;
    if (!DERIVATIVE_SET.has(size)) return null;
    return size as Rendition;
  }

  const derived = /^\/photos\/derived\/(tile|pack|detail)\/([^/]+)$/.exec(url.pathname);
  if (derived) return derived[1] as Rendition;

  // The static fallback set is measured at 720 px — a pack rung — so it belongs
  // to the large pool (ADR-0009 §9, perf baseline).
  if (/^\/photos\/thumbs\/[^/]+$/.test(url.pathname)) return "pack";

  return null;
}

/**
 * The one URL matcher shared by admission and routing, so the two can never
 * disagree. A prefix test would admit `derived/original/`; the rung is exact.
 */
export function isDerivativeUrl(url: string, origin?: string): boolean {
  const parsed = parseUrl(url);
  if (parsed === null) return false;
  if (origin !== undefined && parsed.origin !== origin) return false;
  if (hasNeverCachedQuery(parsed)) return false;
  return renditionOf(parsed) !== null;
}

/** The pool a derivative URL belongs to, or `null` for anything else. */
export function poolForUrl(url: string): PoolName | null {
  const parsed = parseUrl(url);
  if (parsed === null || hasNeverCachedQuery(parsed)) return null;
  const rendition = renditionOf(parsed);
  return rendition === null ? null : poolFor(rendition);
}

function headerValue(headers: Readonly<Record<string, string>> | undefined, name: string): string | undefined {
  if (headers === undefined) return undefined;
  const wanted = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === wanted) return value;
  }
  return undefined;
}

/** `Vary` absent or exactly `Accept-Encoding` is safe: the format is URL-encoded. */
function varyIsSafe(vary: string | null | undefined): boolean {
  if (vary === null || vary === undefined) return true;
  const tokens = vary
    .split(",")
    .map((token) => token.trim().toLowerCase())
    .filter((token) => token !== "");
  if (tokens.length === 0) return true;
  return tokens.every((token) => token === "accept-encoding");
}

/**
 * Request-side privacy gates shared by every cache write (ADR-0009 §9): a
 * credentialed or authorized request is served, never stored.
 */
export function privacyRequestReason(request: RequestMeta): "credentials" | "authorization" | null {
  if (request.credentials === "include") return "credentials";
  if (headerValue(request.headers, "authorization") !== undefined) return "authorization";
  return null;
}

/** Response-side privacy gates shared by every cache write (ADR-0009 §9). */
export function privacyResponseReason(response: ResponseMeta): "set-cookie" | "vary" | null {
  if (response.hasSetCookie === true) return "set-cookie";
  if (!varyIsSafe(response.vary)) return "vary";
  return null;
}

export function shouldCache(
  request: RequestMeta,
  response: ResponseMeta,
  format: ImageFormat,
): Admission {
  const parsed = parseUrl(request.url);

  // 1. Origin and the never-intercepted query keys, then the URL allowlist.
  if (parsed === null || parsed.origin !== request.origin) {
    return { kind: "reject", reason: "cross-origin" };
  }
  if (hasNeverCachedQuery(parsed)) return { kind: "reject", reason: "never-cached" };

  // 2. Method, range and response status/type.
  if (request.method !== "GET") return { kind: "reject", reason: "not-get" };
  if (request.range === true || headerValue(request.headers, "range") !== undefined) {
    return { kind: "reject", reason: "range" };
  }
  if (response.status === 206) return { kind: "reject", reason: "partial" };
  if (response.status !== 200) return { kind: "reject", reason: "not-200" };
  if (response.type === "opaque") return { kind: "reject", reason: "opaque" };

  // 3. The derivative allowlist — an original or a non-ladder size is not one.
  const rendition = renditionOf(parsed);
  if (rendition === null) return { kind: "reject", reason: "not-a-derivative" };

  // 4. Credentials.
  const requestPrivacy = privacyRequestReason(request);
  if (requestPrivacy !== null) return { kind: "reject", reason: requestPrivacy };

  // 5. Content type, cookie and Vary.
  if (typeof response.contentType !== "string" || !response.contentType.startsWith("image/")) {
    return { kind: "reject", reason: "not-image" };
  }
  const responsePrivacy = privacyResponseReason(response);
  if (responsePrivacy !== null) return { kind: "reject", reason: responsePrivacy };

  // 6. Size: `Content-Length` wins when present, otherwise the measured body.
  const bytes = response.contentLength ?? response.measuredBytes ?? null;
  if (bytes === null || !Number.isFinite(bytes) || bytes < 0) {
    return { kind: "reject", reason: "no-length" };
  }
  if (bytes > ceilingFor(rendition, format)) {
    return { kind: "serve-only", reason: "too-large" };
  }

  return { kind: "store", pool: poolFor(rendition), bytes };
}

// ---------------------------------------------------------------------------
// Task 5 — resource routing and the cache key.
// ---------------------------------------------------------------------------

export type Strategy =
  | { readonly kind: "precache" }
  | { readonly kind: "derivative" }
  | { readonly kind: "network-first"; readonly deadlineMs: 2500 }
  | { readonly kind: "stale-while-revalidate" }
  | { readonly kind: "pass-through"; readonly reason: "unlisted" | "no-snapshot" }
  | {
      readonly kind: "not-intercepted";
      readonly reason: "download" | "view" | "capabilities" | "thumb";
    };

const PRECACHE_PATH =
  /^\/(?:assets\/[^/]+-[A-Za-z0-9_-]+\.(?:js|css)|fonts\/[^/]+\.woff2|icons\/[^/]+|manifest\.webmanifest)$/;

function neverCachedReason(url: URL): "download" | "view" | "capabilities" | "thumb" | null {
  for (const key of NEVER_CACHED_QUERY_KEYS) {
    if (url.searchParams.has(key)) return key;
  }
  return null;
}

/** The one snapshot key: the endpoint ignores every parameter but `list`. */
export function normalizeCatalogueKey(url: string): string {
  const relative = !/^[a-z][a-z0-9+.-]*:/i.test(url);
  const parsed = parseUrl(relative ? `http://elsa.local${url}` : url);
  if (parsed === null) return url;
  if (!parsed.searchParams.has("list")) return url;
  const normalized = `${parsed.pathname}?list=1`;
  return relative ? normalized : `${parsed.origin}${normalized}`;
}

/** Derivative URLs keep their full URL: `format=jpeg` and `format=webp` differ. */
export function cacheKey(url: string): string {
  const relative = !/^[a-z][a-z0-9+.-]*:/i.test(url);
  const parsed = parseUrl(relative ? `http://elsa.local${url}` : url);
  if (parsed !== null && parsed.pathname === "/photos.php" && parsed.searchParams.has("list")) {
    return normalizeCatalogueKey(url);
  }
  return url;
}

export function pickStrategy(
  url: string,
  mode: string | undefined,
  hasSnapshot: boolean,
  origin?: string,
): Strategy {
  const parsed = parseUrl(url);
  if (parsed === null) return { kind: "pass-through", reason: "unlisted" };
  if (origin !== undefined && parsed.origin !== origin) {
    return { kind: "pass-through", reason: "unlisted" };
  }

  if (mode === "navigate") return { kind: "precache" };
  if (PRECACHE_PATH.test(parsed.pathname)) return { kind: "precache" };

  if (isDerivativeUrl(url)) return { kind: "derivative" };

  if (parsed.pathname === "/photos.php" && parsed.searchParams.has("list")) {
    return hasSnapshot
      ? { kind: "network-first", deadlineMs: 2500 }
      : { kind: "pass-through", reason: "no-snapshot" };
  }

  const neverCached = neverCachedReason(parsed);
  if (neverCached !== null) return { kind: "not-intercepted", reason: neverCached };

  if (parsed.pathname === "/photos.json") return { kind: "stale-while-revalidate" };

  return { kind: "pass-through", reason: "unlisted" };
}

// ---------------------------------------------------------------------------
// Task 6 — LRU eviction planner.
// ---------------------------------------------------------------------------

export interface IndexEntry {
  readonly url: string;
  readonly pool: PoolName;
  readonly bytes: number;
  readonly lastAccess: number;
  readonly indexed: boolean;
}

export interface EvictionPlan {
  readonly evict: readonly string[];
  readonly admit: boolean;
}

/**
 * Plan an insert against one pool's budget. Only entries in the same pool are
 * counted or evicted: a detail habit must never starve the binder's tiles.
 * An unindexed entry is evictable first (self-healing), then ascending
 * `lastAccess`. `entries` and `bytes` describe the state *after* the insert.
 */
export function planEvictions(
  entries: readonly IndexEntry[],
  budget: PoolBudget & { readonly pool: PoolName },
): EvictionPlan {
  const samePool = entries.filter((entry) => entry.pool === budget.pool);
  let count = samePool.length;
  let bytes = samePool.reduce((sum, entry) => sum + entry.bytes, 0);

  if (count <= budget.entries && bytes <= budget.bytes) return { evict: [], admit: true };
  if (samePool.length === 0) return { evict: [], admit: true };

  // The newest entry is the one being inserted: it is never a candidate. If the
  // budget cannot hold it even with every other entry gone, the worker serves
  // without storing.
  const newest = samePool.reduce((best, entry) =>
    entry.lastAccess > best.lastAccess ? entry : best,
  );

  const candidates = samePool
    .filter((entry) => entry !== newest)
    .sort((a, b) => {
      if (a.indexed !== b.indexed) return a.indexed ? 1 : -1;
      return a.lastAccess - b.lastAccess;
    });

  const evict: string[] = [];
  for (const candidate of candidates) {
    if (count <= budget.entries && bytes <= budget.bytes) break;
    evict.push(candidate.url);
    count -= 1;
    bytes -= candidate.bytes;
  }

  if (count > budget.entries || bytes > budget.bytes) return { evict: [], admit: false };
  return { evict, admit: true };
}
