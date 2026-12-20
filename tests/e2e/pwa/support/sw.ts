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

/** Ask the registered worker to check for a new build. */
export async function checkForUpdate(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    await registration?.update();
  });
}

/** Wait until a new build is installed and waiting for a gesture. */
export async function waitForWaiting(page: Page): Promise<void> {
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const registration = await navigator.serviceWorker.getRegistration();
          return registration?.waiting !== null;
        }),
      { timeout: 20_000 },
    )
    .toBe(true);
}

interface ServiceWorkerProbe {
  __swRegistrations?: number[];
  __swUpdates?: number[];
}

/**
 * Record in-page `performance.now()` timestamps for every `register()` and
 * `update()` call. `/sw.js` never appears in the page's resource timing, so this
 * is the real signal for "no worker request precedes first paint".
 */
export async function instrumentServiceWorker(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const scope = window as unknown as ServiceWorkerProbe;
    scope.__swRegistrations = [];
    scope.__swUpdates = [];
    const container = ServiceWorkerContainer.prototype as unknown as {
      register: (...args: unknown[]) => Promise<ServiceWorkerRegistration>;
    };
    const originalRegister = container.register;
    container.register = function (this: unknown, ...args: unknown[]) {
      scope.__swRegistrations?.push(performance.now());
      return originalRegister.apply(this, args);
    };
    const registration = ServiceWorkerRegistration.prototype as unknown as {
      update: (...args: unknown[]) => Promise<void>;
    };
    const originalUpdate = registration.update;
    registration.update = function (this: unknown, ...args: unknown[]) {
      scope.__swUpdates?.push(performance.now());
      return originalUpdate.apply(this, args);
    };
  });
}

interface SkipWaitingProbe {
  __skipWaitingPosts?: number;
}

/**
 * Spy on `SKIP_WAITING` posts to every `ServiceWorker` handle (including
 * `registration.waiting`) and persist the count in `sessionStorage` so it
 * survives the confirm reload. The spy proves nothing is posted before the
 * row's gesture and exactly one confirm post happens after it.
 */
export async function instrumentSkipWaiting(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const scope = window as unknown as SkipWaitingProbe;
    scope.__skipWaitingPosts = Number(sessionStorage.getItem("__skipWaitingPosts") ?? "0");
    const proto = ServiceWorker.prototype as unknown as {
      postMessage: (...args: unknown[]) => void;
    };
    const original = proto.postMessage;
    proto.postMessage = function (this: unknown, ...args: unknown[]) {
      const message = args[0] as { type?: unknown } | null | undefined;
      if (message?.type === "SKIP_WAITING") {
        scope.__skipWaitingPosts = (scope.__skipWaitingPosts ?? 0) + 1;
        sessionStorage.setItem("__skipWaitingPosts", String(scope.__skipWaitingPosts));
      }
      return original.apply(this, args);
    };
  });
}
