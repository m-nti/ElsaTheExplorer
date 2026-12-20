/**
 * E-PWA-05 / E-PWA-06: the two pools hold their bounds under overfill, the LRU
 * evicts the oldest first, the catalogue snapshot is never touched, and no
 * original (or over-ceiling body) can be found in any cache.
 */
import { expect, test, type Page } from "@playwright/test";
import { readCaches, waitForController } from "./support/sw";

const TILE_CACHE = "elsa-img-tile-v1";
const LARGE_CACHE = "elsa-img-large-v1";
const COLLECTION_CACHE = "elsa-cat-v1";

const TILE_COUNT = 450;
const LARGE_COUNT = 250;

function tileUrl(index: number): string {
  return `/photos.php?image=t${index}.jpg&size=tile&format=jpeg&v=1`;
}

function largeUrl(index: number): string {
  const size = index % 2 === 0 ? "pack" : "detail";
  return `/photos.php?image=l${index}.jpg&size=${size}&format=jpeg&v=1`;
}

async function warm(page: Page): Promise<void> {
  await page.goto("/");
  await waitForController(page);
  await page.evaluate(async () => {
    await fetch("/photos.php?list=1").then((response) => response.text());
    await fetch("/photos.json").then((response) => response.text());
  });
  await expect
    .poll(async () => {
      const caches = await readCaches(page);
      return caches[COLLECTION_CACHE]?.length ?? 0;
    })
    .toBe(2);
}

async function overfill(page: Page): Promise<void> {
  await page.evaluate(
    async ({ tiles, large }) => {
      for (let index = 0; index < tiles; index += 1) {
        await fetch(`/photos.php?image=t${index}.jpg&size=tile&format=jpeg&v=1`).then((r) =>
          r.arrayBuffer(),
        );
      }
      for (let index = 0; index < large; index += 1) {
        const size = index % 2 === 0 ? "pack" : "detail";
        await fetch(`/photos.php?image=l${index}.jpg&size=${size}&format=jpeg&v=1`).then((r) =>
          r.arrayBuffer(),
        );
      }
    },
    { tiles: TILE_COUNT, large: LARGE_COUNT },
  );
}

interface CacheBody {
  url: string;
  bytes: number;
}

function derivativeBodies(page: Page): Promise<CacheBody[]> {
  return page.evaluate(async () => {
    const out: { url: string; bytes: number }[] = [];
    for (const name of await caches.keys()) {
      if (!name.startsWith("elsa-img-")) continue;
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        const response = await cache.match(request);
        if (response !== undefined) out.push({ url: request.url, bytes: (await response.arrayBuffer()).byteLength });
      }
    }
    return out;
  });
}

test("E-PWA-05: overfill keeps both pools inside their entry and byte caps", async ({ page }) => {
  test.setTimeout(180_000);
  await warm(page);
  await overfill(page);

  const stats = await page.evaluate(async () => {
    const storage = (globalThis as unknown as { caches: CacheStorage }).caches;
    const out: { name: string; entries: number; bytes: number }[] = [];
    for (const name of await storage.keys()) {
      const cache = await storage.open(name);
      let bytes = 0;
      const keys = await cache.keys();
      for (const request of keys) {
        const response = await cache.match(request);
        if (response !== undefined) bytes += (await response.arrayBuffer()).byteLength;
      }
      out.push({ name, entries: keys.length, bytes });
    }
    return out;
  });
  const tile = stats.find((entry) => entry.name === TILE_CACHE);
  const large = stats.find((entry) => entry.name === LARGE_CACHE);
  console.warn(`E-PWA-05 measured: ${JSON.stringify(stats)}`);
  expect(tile?.entries).toBeLessThanOrEqual(400);
  expect(tile?.bytes ?? Infinity).toBeLessThanOrEqual(20_971_520);
  expect(large?.entries).toBeLessThanOrEqual(200);
  expect(large?.bytes ?? Infinity).toBeLessThanOrEqual(33_554_432);
  const device = stats.reduce((sum, entry) => sum + entry.bytes, 0);
  expect(device).toBeLessThanOrEqual(57_032_704);

  const caches = await readCaches(page);
  const tileKeys = caches[TILE_CACHE] ?? [];
  const largeKeys = caches[LARGE_CACHE] ?? [];
  // Same-size bodies in access order: the newest 400 / 200 are the survivors.
  for (let index = 0; index < TILE_COUNT - 400; index += 1) {
    expect(tileKeys.some((url) => url.endsWith(tileUrl(index)))).toBe(false);
  }
  for (let index = TILE_COUNT - 400; index < TILE_COUNT; index += 1) {
    expect(tileKeys.some((url) => url.endsWith(tileUrl(index)))).toBe(true);
  }
  for (let index = 0; index < LARGE_COUNT - 200; index += 1) {
    expect(largeKeys.some((url) => url.endsWith(largeUrl(index)))).toBe(false);
  }
  for (let index = LARGE_COUNT - 200; index < LARGE_COUNT; index += 1) {
    expect(largeKeys.some((url) => url.endsWith(largeUrl(index)))).toBe(true);
  }
  expect(caches[COLLECTION_CACHE]).toHaveLength(2);
});

test("E-PWA-06: no original and no over-ceiling body reaches a cache", async ({ page }) => {
  test.setTimeout(180_000);
  await warm(page);
  await overfill(page);

  await page.evaluate(async () => {
    await fetch("/photos.php?image=huge.jpg&size=detail&format=jpeg&v=big").then((r) =>
      r.arrayBuffer(),
    );
    await fetch("/photos/huge.jpg").then((r) => r.arrayBuffer());
  });

  const caches = await readCaches(page);
  const keys = Object.values(caches).flat();
  expect(keys.some((url) => /\/photos\/[^/]+\.(?:jpe?g|webp)(?:\?|$)/i.test(new URL(url).pathname))).toBe(
    false,
  );
  expect(keys.some((url) => /(download|view|capabilities|thumb)=/.test(url))).toBe(false);
  expect(keys.some((url) => url.includes("/photos/huge.jpg"))).toBe(false);
  expect(keys.some((url) => url.includes("size=detail&format=jpeg&v=big"))).toBe(false);

  const bodies = await derivativeBodies(page);
  const slack = 8_192;
  for (const body of bodies) {
    const url = new URL(body.url);
    const params = url.searchParams;
    const size = params.get("size") ?? (url.pathname.startsWith("/photos/thumbs/") ? "pack" : null);
    const format = params.get("format") === "webp" ? 36_000 : null;
    let ceiling = 0;
    if (size === "tile") ceiling = 55_000;
    else if (size === "pack") ceiling = 110_000;
    else if (size === "detail") ceiling = 210_000;
    expect(ceiling, `unclassified cache key ${body.url}`).toBeGreaterThan(0);
    expect(body.bytes, `over ceiling: ${body.url}`).toBeLessThanOrEqual(ceiling + slack);
    if (format !== null) expect(body.bytes).toBeLessThanOrEqual(36_000 + slack);
  }
});
