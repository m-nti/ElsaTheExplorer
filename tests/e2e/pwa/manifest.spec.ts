/**
 * E-PWA-12: the live manifest wins, a slow one paints the snapshot by 2.5 s,
 * a failed one serves the snapshot, and every ignorable parameter lands on the
 * one snapshot key.
 */
import { expect, test, type Page } from "@playwright/test";
import { goOffline, goOnline, readCaches, waitForController } from "./support/sw";

const CACHE = "elsa-cat-v1";

async function setStamp(page: Page, value: string): Promise<void> {
  const response = await page.request.get(
    `/__fixture/manifest-stamp?value=${encodeURIComponent(value)}`,
  );
  expect(response.ok()).toBe(true);
}

async function snapshot(page: Page): Promise<{ generated: string; keys: string[] } | null> {
  return page.evaluate(async (cacheName) => {
    const cache = await caches.open(cacheName);
    const keys = (await cache.keys()).map((request) => request.url);
    const first = keys.at(0);
    if (first === undefined) return null;
    const stored = await cache.match(first);
    if (stored === undefined) return null;
    const value = (await stored.json()) as { generated?: unknown };
    return { generated: String(value.generated ?? ""), keys };
  }, CACHE);
}

test("the live body wins and refreshes the snapshot", async ({ page }) => {
  await setStamp(page, "2026-12-06T10:00:00.000Z");
  await page.goto("/");
  await waitForController(page);

  const live = await page.evaluate(() => fetch("/photos.php?list=1").then((r) => r.json()));
  expect((live as { generated: string }).generated).toBe("2026-12-06T10:00:00.000Z");

  await expect
    .poll(async () => (await snapshot(page))?.generated ?? null)
    .toBe("2026-12-06T10:00:00.000Z");
  const stored = await snapshot(page);
  expect(stored?.keys).toHaveLength(1);
});

test("a 3 s manifest paints the snapshot by 2.5 s, and the late body lands", async ({ page }) => {
  await setStamp(page, "2026-12-06T10:00:00.000Z");
  await page.goto("/");
  await waitForController(page);
  await page.evaluate(() => fetch("/photos.php?list=1").then((r) => r.text()));
  await expect.poll(async () => (await snapshot(page))?.generated ?? null).toBe(
    "2026-12-06T10:00:00.000Z",
  );

  await setStamp(page, "2026-12-06T11:00:00.000Z");
  const slow = await page.evaluate(async () => {
    const started = performance.now();
    const response = await fetch("/photos.php?list=1&delay=3000");
    const body = (await response.json()) as { generated: string };
    return { elapsed: performance.now() - started, generated: body.generated };
  });
  expect(slow.elapsed).toBeLessThan(2_600);
  expect(slow.generated).toBe("2026-12-06T10:00:00.000Z");

  // The in-flight request keeps running and refreshes the snapshot.
  await expect.poll(async () => (await snapshot(page))?.generated ?? null, { timeout: 10_000 }).toBe(
    "2026-12-06T11:00:00.000Z",
  );
  const next = await page.evaluate(() => fetch("/photos.php?list=1").then((r) => r.json()));
  expect((next as { generated: string }).generated).toBe("2026-12-06T11:00:00.000Z");
});

test("a failed manifest serves the last validated snapshot", async ({ page, context }) => {
  await setStamp(page, "2026-12-06T10:00:00.000Z");
  await page.goto("/");
  await waitForController(page);
  await page.evaluate(() => fetch("/photos.php?list=1").then((r) => r.text()));
  await expect.poll(async () => (await snapshot(page))?.generated ?? null).toBe(
    "2026-12-06T10:00:00.000Z",
  );

  await goOffline(context);
  const offline = await page.evaluate(() =>
    fetch("/photos.php?list=1").then((r) => r.json()),
  );
  expect((offline as { generated: string }).generated).toBe("2026-12-06T10:00:00.000Z");
  await goOnline(context);
});

test("?list=1&ts=99 writes the same single snapshot key", async ({ page }) => {
  await setStamp(page, "2026-12-06T10:00:00.000Z");
  await page.goto("/");
  await waitForController(page);
  await page.evaluate(() => fetch("/photos.php?list=1&ts=99").then((r) => r.text()));

  await expect.poll(async () => (await snapshot(page))?.keys.length ?? 0).toBe(1);
  const stored = await snapshot(page);
  expect(stored?.keys.at(0)).toMatch(/\/photos\.php\?list=1$/);
  const all = await readCaches(page);
  expect(all[CACHE]).toHaveLength(1);
});
