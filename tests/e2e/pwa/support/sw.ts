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
