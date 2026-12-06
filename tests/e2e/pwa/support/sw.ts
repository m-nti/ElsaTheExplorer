/**
 * PWA suite helpers (docs/test-plan.md §6.12).
 *
 * Every test starts in a fresh context; a test that needs a warm cache seeds it
 * here, never by depending on a previous test's leftovers. No helper sleeps: the
 * fixture server produces the only delays.
 */
import { expect, type BrowserContext, type Page } from "@playwright/test";

/** Register the worker from the spec, then wait for it to control the page. */
export async function waitForController(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
}

export interface CacheContents {
  readonly [cacheName: string]: readonly string[];
}

/** `{ cacheName → [url] }` — full URLs, so a cross-origin entry is visible. */
export function readCaches(page: Page): Promise<CacheContents> {
  return page.evaluate(async () => {
    const out: Record<string, string[]> = {};
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      out[name] = (await cache.keys()).map((request) => request.url);
    }
    return out;
  });
}

export interface CacheStats {
  readonly name: string;
  readonly entries: number;
  readonly bytes: number;
}

/** Per-cache entry count and byte total, read from the stored bodies. */
export function cacheStats(page: Page): Promise<CacheStats[]> {
  return page.evaluate(async () => {
    const out: { name: string; entries: number; bytes: number }[] = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      let bytes = 0;
      const requests = await cache.keys();
      for (const request of requests) {
        const response = await cache.match(request);
        if (response !== undefined) bytes += (await response.arrayBuffer()).byteLength;
      }
      out.push({ name, entries: requests.length, bytes });
    }
    return out;
  });
}

export async function goOffline(context: BrowserContext): Promise<void> {
  await context.setOffline(true);
}

export async function goOnline(context: BrowserContext): Promise<void> {
  await context.setOffline(false);
}

export async function deployBuildB(page: Page): Promise<void> {
  const response = await page.request.post("/__fixture/deploy-b");
  expect(response.ok()).toBe(true);
}

export async function deployBuildA(page: Page): Promise<void> {
  const response = await page.request.get("/__fixture/deploy-a");
  expect(response.ok()).toBe(true);
}

export async function deployBuildC(page: Page): Promise<void> {
  const response = await page.request.get("/__fixture/deploy-c");
  expect(response.ok()).toBe(true);
}

/** Warm the catalogue snapshot by asking the page to issue the live request. */
export async function seedCatalogue(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const response = await fetch("/photos.php?list=1", { cache: "no-store" });
    await response.text();
  });
}

/** Warm derivative entries by asking the page to fetch each URL. */
export async function seedDerivatives(page: Page, keys: readonly string[]): Promise<void> {
  await page.evaluate(async (urls) => {
    for (const url of urls) {
      const response = await fetch(url);
      await response.arrayBuffer();
    }
  }, keys);
}

/** Base64 SHA-256 of a stored body, for the no-original proof. */
export async function storedHash(page: Page, key: string): Promise<string | null> {
  return page.evaluate(async (url) => {
    const response = await caches.match(url);
    if (response === undefined) return null;
    const body = await response.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", body);
    return btoa(String.fromCharCode(...new Uint8Array(digest)));
  }, key);
}
