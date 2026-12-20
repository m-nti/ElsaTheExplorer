/**
 * Catalogue runtime (ADR-0009 §5): network-first with a 2.5 s deadline and a
 * validated snapshot fallback; `/photos.json` is stale-while-revalidate.
 *
 * The snapshot is **our own** serialisation, never the `no-store` response:
 * `?list=1` is parsed and shape-checked, and only then written under the one
 * normalised key. A malformed body never replaces a good snapshot.
 */
import {
  cacheKey,
  privacyRequestReason,
  privacyResponseReason,
} from "$lib/pwa/cachePolicy";
import {
  CACHE_SCHEMA,
  isCurrentSnapshot,
  parseManifestBody,
  type CatalogueSnapshot,
} from "$lib/pwa/schema";
import { requestMeta, responseMeta } from "./cacheMeta";

export const DEADLINE_MS = 2500;

export interface WorkerFetchEvent extends Event {
  readonly request: Request;
  respondWith(response: Response | Promise<Response>): void;
  waitUntil(promise: Promise<unknown>): void;
}

interface CatalogueDeps {
  readonly cacheName: string;
}

function jsonResponse(body: string): Response {
  return new Response(body, {
    status: 200,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

/**
 * The ADR-0009 §9 privacy gates apply to every cache write, not just the
 * derivative pool: credentialed/authorized requests and Set-Cookie/unsafe-Vary
 * responses are served but never stored.
 */
function mayStore(request: Request, response: Response): boolean {
  return (
    privacyRequestReason(requestMeta(request)) === null &&
    privacyResponseReason(responseMeta(response)) === null
  );
}

async function readSnapshot(key: string, cacheName: string): Promise<CatalogueSnapshot | null> {
  try {
    const cache = await caches.open(cacheName);
    const cached = await cache.match(key);
    if (cached === undefined) return null;
    const value: unknown = await cached.json();
    return isCurrentSnapshot(value) ? value : null;
  } catch {
    return null;
  }
}

async function writeSnapshot(key: string, cacheName: string, body: string): Promise<void> {
  const parsed = parseManifestBody(body);
  if (parsed === null) return;
  const snapshot: CatalogueSnapshot = {
    schema: CACHE_SCHEMA,
    generated: parsed.generated,
    fetchedAt: Date.now(),
    body,
  };
  const cache = await caches.open(cacheName);
  await cache.put(key, jsonResponse(JSON.stringify(snapshot)));
}

/**
 * Fetch the live manifest, validate it, and refresh the snapshot in the
 * background. Returns `null` on a network failure: the caller decides whether
 * a snapshot can answer.
 */
function liveThenRefresh(event: WorkerFetchEvent, key: string, deps: CatalogueDeps): Promise<Response | null> {
  return fetch(event.request)
    .then(async (response) => {
      if (!response.ok || !mayStore(event.request, response)) return response;
      const body = await response.clone().text();
      await writeSnapshot(key, deps.cacheName, body).catch(() => undefined);
      return response;
    })
    .catch(() => null);
}

function deadline(): { promise: Promise<null>; cancel(): void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const promise = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), DEADLINE_MS);
  });
  return {
    promise,
    cancel() {
      if (timer !== undefined) clearTimeout(timer);
    },
  };
}

export async function handleCatalogue(
  event: WorkerFetchEvent,
  deps: CatalogueDeps,
): Promise<Response> {
  const key = cacheKey(event.request.url);
  const network = liveThenRefresh(event, key, deps);
  const timer = deadline();

  const winner = await Promise.race([network, timer.promise]);
  timer.cancel();

  if (winner !== null) return winner;

  // Slow or failed: answer with the last validated snapshot, and keep the
  // in-flight request alive so a late body lands for the next load.
  event.waitUntil(network.then(() => undefined).catch(() => undefined));
  const snapshot = await readSnapshot(key, deps.cacheName);
  if (snapshot !== null) return jsonResponse(snapshot.body);

  // No snapshot yet: the app's own 3 s/4 s chain must own the failure.
  const settled = await network;
  if (settled !== null) return settled;
  throw new Error("manifest unavailable");
}

/** `/photos.json` — last-known is better than nothing, refresh behind it. */
export async function handleStaticManifest(
  event: WorkerFetchEvent,
  deps: CatalogueDeps,
): Promise<Response> {
  const key = cacheKey(event.request.url);
  const cache = await caches.open(deps.cacheName);
  const cached = await cache.match(key);

  const refresh = fetch(event.request)
    .then(async (response) => {
      if (response.ok && mayStore(event.request, response)) {
        await cache.put(key, response.clone());
      }
      return response;
    })
    .catch(() => null);

  if (cached !== undefined) {
    event.waitUntil(refresh.then(() => undefined).catch(() => undefined));
    return cached;
  }
  const fresh = await refresh;
  if (fresh !== null) return fresh;
  throw new Error("static manifest unavailable");
}
