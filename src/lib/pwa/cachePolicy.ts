/**
 * Pure cache policy: admission, routing, cache keys and eviction (ADR-0009 §4,
 * §5, §9). No `self`, no `caches`, no DOM, no IndexedDB — the worker wires these
 * decisions to the browser APIs, and Vitest can exhaust the rules.
 */
import {
  ceilingFor,
  poolFor,
  type ImageFormat,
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
  if (request.credentials === "include") return { kind: "reject", reason: "credentials" };
  if (headerValue(request.headers, "authorization") !== undefined) {
    return { kind: "reject", reason: "authorization" };
  }

  // 5. Content type, cookie and Vary.
  if (typeof response.contentType !== "string" || !response.contentType.startsWith("image/")) {
    return { kind: "reject", reason: "not-image" };
  }
  if (response.hasSetCookie === true) return { kind: "reject", reason: "set-cookie" };
  if (!varyIsSafe(response.vary)) return { kind: "reject", reason: "vary" };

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
