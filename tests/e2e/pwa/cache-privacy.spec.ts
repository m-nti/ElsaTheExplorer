/**
 * E-PWA-08: with the worker registered, the cache stores nothing private and
 * nothing cross-origin. Every mutation row is paired with a same-origin control
 * that IS stored, so a refusal is attributable to the injected gate.
 */
import { expect, test, type Page } from "@playwright/test";
import { readCaches, waitForController } from "./support/sw";

const BASE = (page: Page): string => new URL(page.url()).origin;

function probe(gate?: string, extra = ""): string {
  const params = `image=probe.jpg&size=tile&format=jpeg&v=probe${extra}`;
  return gate === undefined
    ? `/photos.php?${params}`
    : `/photos.php?${params}&gate=${gate}`;
}

async function keys(page: Page): Promise<string[]> {
  return Object.values(await readCaches(page)).flat();
}

async function served(page: Page, url: string, init?: RequestInit): Promise<boolean> {
  return page.evaluate(
    async ({ target, requestInit }) => {
      const response = await fetch(target, requestInit as RequestInit);
      return response.ok && (await response.arrayBuffer()).byteLength > 0;
    },
    { target: url, requestInit: init },
  );
}

test("stores only the plain derivative, rejects every injected gate, and never goes cross-origin", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const hosts = new Set<string>();
  page.on("request", (request) => hosts.add(new URL(request.url()).hostname));

  await page.goto("/");
  await waitForController(page);

  // Controls: the exact URL shape the mutation rows replay, with no gate.
  expect(await served(page, probe())).toBe(true);
  expect(await served(page, probe("vary-encoding"))).toBe(true);
  await expect
    .poll(async () =>
      (await keys(page)).some(
        (url) => url.includes("image=probe.jpg") && !url.includes("gate="),
      ),
    )
    .toBe(true);
  await expect
    .poll(async () => (await keys(page)).some((url) => url.includes("gate=vary-encoding")))
    .toBe(true);

  const rejected: string[] = [];
  for (const gate of ["vary-cookie", "vary-star", "vary-language", "set-cookie"]) {
    expect(await served(page, probe(gate)), `${gate} was not served`).toBe(true);
    rejected.push(gate);
  }
  await expect
    .poll(async () => {
      const stored = await keys(page);
      return rejected.filter((gate) => stored.some((url) => url.includes(`gate=${gate}`)));
    })
    .toEqual([]);

  // Credentials and Authorization are request-side gates.
  expect(await served(page, `${probe("vary-encoding")}&cred=1`, { credentials: "include" })).toBe(true);
  expect(
    await served(page, `${probe("vary-encoding")}&auth=1`, { headers: { Authorization: "Bearer fixture" } }),
  ).toBe(true);
  await expect
    .poll(async () => {
      const stored = await keys(page);
      return stored.filter((url) => url.includes("cred=1") || url.includes("auth=1"));
    })
    .toEqual([]);

  // Cross-origin: same path shape, second origin, served but absent from cache.
  const crossOrigin = `http://127.0.0.1:${Number(new URL(BASE(page)).port) + 1}${probe("vary-encoding")}&cross=1`;
  expect(await served(page, crossOrigin, { mode: "cors" })).toBe(true);
  const stored = await keys(page);
  expect(stored.some((url) => url.includes("cross=1"))).toBe(false);
  expect(stored.some((url) => !url.startsWith(BASE(page)))).toBe(false);

  // No third-party host beyond the deliberate cross-origin probe.
  const unexpected = [...hosts].filter(
    (host) => host !== new URL(BASE(page)).hostname && host !== `127.0.0.1`,
  );
  expect(unexpected).toEqual([]);
  console.warn(`E-PWA-08 measured: hosts=${JSON.stringify([...hosts])} storedKeys=${stored.length}`);

  // `format=jpeg` is answered with JPEG bytes, never a WebP body.
  const magic = await page.evaluate(async (url) => {
    const response = await fetch(url);
    return [...new Uint8Array(await response.arrayBuffer()).slice(0, 3)];
  }, probe("vary-encoding"));
  expect(magic).toEqual([0xff, 0xd8, 0xff]);
});

test("catalogue snapshot and /photos.json writes honour the same privacy gates", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto("/");
  await waitForController(page);

  const servedManifest = (url: string, init?: RequestInit): Promise<boolean> =>
    page.evaluate(
      async ({ target, requestInit }) => {
        const response = await fetch(target, requestInit as RequestInit);
        if (!response.ok) return false;
        const body = (await response.json()) as { photos?: unknown };
        return Array.isArray(body.photos);
      },
      { target: url, requestInit: init },
    );

  const snapshotKeys = (): Promise<string[]> =>
    page.evaluate(async () => {
      const cache = await caches.open("elsa-cat-v1");
      return (await cache.keys()).map((request) => request.url);
    });

  const clearSnapshots = (): Promise<void> =>
    page.evaluate(async () => {
      const cache = await caches.open("elsa-cat-v1");
      for (const request of await cache.keys()) {
        if (new URL(request.url).pathname === "/photos.php") await cache.delete(request);
      }
    });

  // Response-side gates on the network-first catalogue snapshot.
  for (const gate of ["vary-cookie", "vary-star", "vary-language", "set-cookie"]) {
    await clearSnapshots();
    expect(await servedManifest(`/photos.php?list=1&gate=${gate}`), `${gate} was not served`).toBe(true);
    expect(await snapshotKeys(), `${gate} was stored by the catalogue handler`).toEqual([]);
  }

  // Request-side gates on the same snapshot handler.
  await clearSnapshots();
  expect(
    await servedManifest("/photos.php?list=1&cred=1", { credentials: "include" }),
  ).toBe(true);
  expect(await snapshotKeys()).toEqual([]);
  expect(
    await servedManifest("/photos.php?list=1&auth=1", {
      headers: { Authorization: "Bearer fixture" },
    }),
  ).toBe(true);
  expect(await snapshotKeys()).toEqual([]);

  // Control: the same URL shape with only `Vary: Accept-Encoding` is stored.
  await clearSnapshots();
  expect(await servedManifest("/photos.php?list=1&gate=vary-encoding")).toBe(true);
  await expect
    .poll(async () => (await snapshotKeys()).some((url) => url.includes("/photos.php?list=1")))
    .toBe(true);

  // `/photos.json` writes under its full URL, so each probe is its own key.
  for (const gate of ["vary-cookie", "vary-star", "vary-language", "set-cookie"]) {
    expect(await servedManifest(`/photos.json?gate=${gate}`), `${gate} was not served`).toBe(true);
  }
  expect(await servedManifest("/photos.json?cred=1", { credentials: "include" })).toBe(true);
  expect(
    await servedManifest("/photos.json?auth=1", {
      headers: { Authorization: "Bearer fixture" },
    }),
  ).toBe(true);
  expect(await servedManifest("/photos.json?gate=vary-encoding")).toBe(true);

  await expect
    .poll(async () => {
      const stored = await keys(page);
      return stored
        .filter((url) => url.includes("/photos.json?"))
        .map((url) => new URL(url).search)
        .sort();
    })
    .toEqual(["?gate=vary-encoding"]);
});
