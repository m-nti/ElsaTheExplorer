/**
 * E-PWA-04 (page half): the app registers its own worker after first paint, the
 * first visit's `clients.claim()` replaces no document, and no reload marker
 * exists before a gesture confirms a build.
 */
import { expect, test } from "@playwright/test";
import { waitForController } from "./support/sw";

test("registers /sw.js lazily and lets clients.claim() run without a reload", async ({ page }) => {
  await page.goto("/");

  const active = await page.evaluate(() =>
    navigator.serviceWorker.getRegistration().then((registration) => registration?.active?.scriptURL ?? null),
  );
  // The first attempt may land before idle; poll is the condition, not a sleep.
  await expect
    .poll(
      async () =>
        page.evaluate(() =>
          navigator.serviceWorker
            .getRegistration()
            .then((registration) => registration?.active?.scriptURL ?? null),
        ),
      { timeout: 10_000 },
    )
    .toContain("/sw.js");
  expect(active === null || active.includes("/sw.js")).toBe(true);

  const scope = await page.evaluate(() =>
    navigator.serviceWorker.getRegistration().then((registration) => registration?.scope ?? null),
  );
  expect(scope).toBe(`${new URL(page.url()).origin}/`);
});

test("the build identity is one hash and no reload marker exists before a gesture", async ({ page }) => {
  await page.goto("/");
  const identity = await page.evaluate(async () => {
    const version = document.documentElement.dataset.version ?? "";
    const names = await caches.keys();
    const markers = Object.keys(sessionStorage).filter(
      (key) => key.startsWith("lucky-elsa.confirm.") || key.startsWith("lucky-elsa.reload."),
    );
    return { version, names, markers };
  });
  expect(identity.version.length).toBeGreaterThan(0);
  await expect
    .poll(async () =>
      page.evaluate(async (version) => (await caches.keys()).includes(`elsa-precache-${version}`), identity.version),
    )
    .toBe(true);
  expect(identity.markers).toEqual([]);
});

test("no service-worker request appears before the LCP entry", async ({ page }) => {
  await page.addInitScript(() => {
    const scope = window as unknown as { __lcpStart?: number };
    scope.__lcpStart = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        scope.__lcpStart = Math.max(scope.__lcpStart ?? 0, entry.startTime);
      }
    }).observe({ type: "largest-contentful-paint", buffered: true });
  });

  await page.goto("/");
  await waitForController(page);

  const timing = await page.evaluate(() => {
    const lcp = (window as unknown as { __lcpStart?: number }).__lcpStart ?? 0;
    const worker = performance
      .getEntriesByType("resource")
      .filter((entry) => entry.name.endsWith("/sw.js"))
      .map((entry) => entry.startTime);
    return { lcp, worker };
  });
  expect(timing.lcp).toBeGreaterThan(0);
  for (const start of timing.worker) expect(start).toBeGreaterThanOrEqual(timing.lcp);
});

test("the first visit's controllerchange does not replace the document", async ({ page }) => {
  await page.goto("/");
  const before = await page.evaluate(() => performance.timeOrigin);
  await waitForController(page);
  const after = await page.evaluate(() => performance.timeOrigin);
  expect(after).toBe(before);
});
