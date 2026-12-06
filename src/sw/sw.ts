/**
 * The service worker — a thin adapter (ADR-0009 §2).
 *
 * Precache is Workbox's job (atomic install, revisioned entries, cleanup);
 * every runtime decision is the pure policy in `src/lib/pwa/`. The runtime
 * handlers arrive in the catalogue/derivative tasks; this first cut proves the
 * build identity, the precache budget and the lifecycle.
 *
 * Lifecycle rules that are not negotiable: **no** `skipWaiting()` at install,
 * `clients.claim()` at activate (offline works from the first visit), and
 * `skipWaiting()` only from the `SKIP_WAITING` message a confirmed gesture
 * posts.
 */
import { setCacheNameDetails } from "workbox-core";
import { precacheAndRoute, type PrecacheEntry } from "workbox-precaching";
import { pickStrategy } from "$lib/pwa/cachePolicy";
import { CACHE_PREFIX, COLLECTION_CACHE, PRECACHE_PREFIX, dataCacheNames } from "$lib/pwa/schema";
import { createCacheIndex } from "./cacheIndex";
import { handleCatalogue, handleStaticManifest, type WorkerFetchEvent } from "./catalogue";
import { handleDerivative } from "./derivatives";

interface LifecycleEvent extends Event {
  waitUntil(promise: Promise<unknown>): void;
}

interface MessageEventLike extends Event {
  readonly data?: { readonly type?: string };
  readonly ports: readonly MessagePort[];
}

interface WorkerScope {
  readonly __WB_MANIFEST: (PrecacheEntry | string)[];
  readonly location: Location;
  addEventListener(type: "activate", listener: (event: LifecycleEvent) => void): void;
  addEventListener(type: "message", listener: (event: MessageEventLike) => void): void;
  addEventListener(type: "fetch", listener: (event: WorkerFetchEvent) => void): void;
  skipWaiting(): Promise<void>;
  readonly clients: { claim(): Promise<void> };
}

declare const self: WorkerScope;

export const BUILD_HASH = __BUILD_HASH__;

// The precache cache is named for the build, not the schema: a new deploy is a
// new cache, and `activate` deletes the old one.
setCacheNameDetails({
  prefix: CACHE_PREFIX.slice(0, -1),
  precache: "precache",
  suffix: BUILD_HASH,
});

precacheAndRoute(self.__WB_MANIFEST);

/** Everything `elsa-`-prefixed that this build does not own is stale. */
function isCurrentCache(name: string): boolean {
  if (name === `${PRECACHE_PREFIX}${BUILD_HASH}`) return true;
  const data = dataCacheNames(1);
  return name === data.collection || name === data.tile || name === data.large;
}

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith(CACHE_PREFIX) && !isCurrentCache(name))
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "GET_VERSION") {
    event.ports[0]?.postMessage({ buildHash: BUILD_HASH });
    return;
  }
  if (event.data?.type === "SKIP_WAITING") void self.skipWaiting();
});

/**
 * Runtime strategies are first-party (ADR-0009 §3). Workbox's own route owns
 * the precache shell and hashed assets; this listener answers only the two data
 * strategies, so no request is responded to twice.
 */
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== "GET") return;

  const strategy = pickStrategy(event.request.url, event.request.mode, true, url.origin);
  if (strategy.kind === "derivative") {
    event.respondWith(
      handleDerivative(event, { caches, index: createCacheIndex() }),
    );
    return;
  }
  if (strategy.kind === "network-first") {
    event.respondWith(handleCatalogue(event, { cacheName: COLLECTION_CACHE }));
    return;
  }
  if (strategy.kind === "stale-while-revalidate") {
    event.respondWith(handleStaticManifest(event, { cacheName: COLLECTION_CACHE }));
  }
});
