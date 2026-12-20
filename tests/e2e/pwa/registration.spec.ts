/**
 * E-PWA-04 (page half): the app registers its own worker once, after first
 * paint, the first visit's `clients.claim()` replaces no document, and no
 * reload marker exists before a gesture confirms a build.
 */
import { expect, test } from "@playwright/test";
import {
  checkForUpdate,
  deployBuildA,
  deployBuildB,
  instrumentServiceWorker,
  waitForController,
  waitForWaiting,
} from "./support/sw";

interface WorkerProbe {
  __swRegistrations?: number[];
  __swUpdates?: number[];
}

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

test("boots the worker once: one register and one update on first load", async ({ page }) => {
  await instrumentServiceWorker(page);
  await page.goto("/");
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), {
      timeout: 15_000,
    })
    .toBe(true);

  const calls = await page.evaluate(() => {
    const scope = window as unknown as WorkerProbe;
    return {
      registrations: scope.__swRegistrations?.length ?? 0,
      updates: scope.__swUpdates?.length ?? 0,
    };
  });
  expect(calls.registrations).toBe(1);
  expect(calls.updates).toBe(1);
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
  await instrumentServiceWorker(page);

  await page.goto("/");
  // Do not call `waitForController`/`register` here: this row observes the
  // app's own registration, not a spec-issued one.
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), {
      timeout: 15_000,
    })
    .toBe(true);

  const timing = await page.evaluate(() => {
    const scope = window as unknown as { __lcpStart?: number } & WorkerProbe;
    return {
      lcp: scope.__lcpStart ?? 0,
      workers: scope.__swRegistrations ?? [],
    };
  });
  expect(timing.lcp).toBeGreaterThan(0);
  expect(timing.workers.length).toBeGreaterThan(0);
  for (const start of timing.workers) expect(start).toBeGreaterThanOrEqual(timing.lcp);
});

test("the first visit's controllerchange does not replace the document", async ({ page }) => {
  await page.goto("/");
  const before = await page.evaluate(() => performance.timeOrigin);
  await waitForController(page);
  const after = await page.evaluate(() => performance.timeOrigin);
  expect(after).toBe(before);
});

test("confirm/guard markers carry the page's own hash and an unconfirmed change never reloads", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    const current = Number(sessionStorage.getItem("__loads") ?? "0");
    sessionStorage.setItem("__loads", String(current + 1));
  });
  await deployBuildA(page);
  await page.goto("/");
  await waitForController(page);
  await expect(page.locator("html")).toHaveAttribute("data-version", "fixture-a");
  const confirmedHash = await page.evaluate(() => document.documentElement.dataset.version ?? "");
  expect(confirmedHash).toBe("fixture-a");

  await deployBuildB(page);
  await checkForUpdate(page);
  await waitForWaiting(page);
  await page
    .locator('[data-pwa-row="update"]')
    .getByRole("button", { name: "Neu laden" })
    .click();

  await expect(page.locator("html")).toHaveAttribute("data-version", "fixture-b", { timeout: 20_000 });
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem("__loads"))).toBe("2");

  const markers = await page.evaluate(() => ({
    confirm: Object.keys(sessionStorage).filter((key) => key.startsWith("lucky-elsa.confirm.")).sort(),
    reload: Object.keys(sessionStorage).filter((key) => key.startsWith("lucky-elsa.reload.")).sort(),
  }));
  // Only the document that confirmed the change is marked; the waiting/new
  // build B is never confirmed by page A.
  expect(markers.confirm).toEqual([`lucky-elsa.confirm.${confirmedHash}.v1`]);
  expect(markers.reload).toEqual([`lucky-elsa.reload.${confirmedHash}.v1`]);

  // A controllerchange while the current document's hash is unconfirmed
  // (fixture-b vs the confirmed fixture-a) replaces nothing.
  const before = await page.evaluate(() => performance.timeOrigin);
  await page.evaluate(() => {
    navigator.serviceWorker.dispatchEvent(new Event("controllerchange"));
  });
  await page.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
  );
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(before);
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem("__loads"))).toBe("2");
});
