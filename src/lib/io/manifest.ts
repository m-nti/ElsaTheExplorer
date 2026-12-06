/**
 * Manifest loader — `photos.php?list=1` → `photos.json` → Error.
 *
 * The stage renders before this runs and never awaits it. A timeout is an
 * abort, a failed source is a fall-through, and the caller receives a value:
 * no loader path throws (test-plan §6.5, ADR-0004).
 */
import { normalizeCatalogue, type Catalogue } from "$lib/domain/manifest";

export interface CatalogueResponse {
  readonly ok: boolean;
  json(): Promise<unknown>;
}

export type CatalogueFetch = (
  input: string,
  init?: { readonly signal?: AbortSignal },
) => Promise<CatalogueResponse>;

export interface LoadOptions {
  readonly fetchImpl?: CatalogueFetch;
  readonly phpTimeoutMs?: number;
  readonly jsonTimeoutMs?: number;
}

export type CatalogueLoad =
  | { readonly ok: true; readonly catalogue: Catalogue }
  | { readonly ok: false; readonly reason: "network" | "invalid" };

const DEFAULT_PHP_TIMEOUT_MS = 3_000;
const DEFAULT_JSON_TIMEOUT_MS = 4_000;

const defaultFetch: CatalogueFetch = (input, init) =>
  (globalThis.fetch as unknown as CatalogueFetch)(input, init);

type FetchResult =
  | { readonly ok: true; readonly body: unknown }
  | { readonly ok: false; readonly reason: "network" | "invalid" };

function basePath(): string {
  const base = typeof import.meta.env === "object" ? import.meta.env.BASE_URL : "/";
  return base === "" ? "/" : base;
}

async function fetchOnce(
  fetchImpl: CatalogueFetch,
  url: string,
  timeoutMs: number,
): Promise<FetchResult> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error("manifest-timeout"));
    }, timeoutMs);
  });

  try {
    const response = await Promise.race([
      fetchImpl(url, { signal: controller.signal }),
      timeout,
    ]);
    if (!response.ok) return { ok: false, reason: "network" };

    try {
      return { ok: true, body: await response.json() };
    } catch {
      return { ok: false, reason: "invalid" };
    }
  } catch {
    return { ok: false, reason: "network" };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

type SourceResult =
  | { readonly ok: true; readonly catalogue: Catalogue }
  | { readonly ok: false; readonly reason: "network" | "invalid" };

async function trySource(
  fetchImpl: CatalogueFetch,
  url: string,
  timeoutMs: number,
): Promise<SourceResult> {
  const fetched = await fetchOnce(fetchImpl, url, timeoutMs);
  if (!fetched.ok) return { ok: false, reason: fetched.reason };

  try {
    return { ok: true, catalogue: normalizeCatalogue(fetched.body) };
  } catch {
    return { ok: false, reason: "invalid" };
  }
}

export async function loadCatalogue(options: LoadOptions = {}): Promise<CatalogueLoad> {
  const fetchImpl = options.fetchImpl ?? defaultFetch;
  const phpTimeoutMs = options.phpTimeoutMs ?? DEFAULT_PHP_TIMEOUT_MS;
  const jsonTimeoutMs = options.jsonTimeoutMs ?? DEFAULT_JSON_TIMEOUT_MS;
  const base = basePath();

  const php = await trySource(fetchImpl, `${base}photos.php?list=1`, phpTimeoutMs);
  if (php.ok) return { ok: true, catalogue: php.catalogue };

  const staticJson = await trySource(fetchImpl, `${base}photos.json`, jsonTimeoutMs);
  if (staticJson.ok) return { ok: true, catalogue: staticJson.catalogue };

  // Error is one state; the reason is kept for tests and logs, not for copy.
  return { ok: false, reason: staticJson.reason };
}
