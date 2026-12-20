/**
 * The four PWA performance rows (docs/audits/perf-baseline.md method):
 * registration costs nothing before LCP, a repeat visit costs zero shell
 * requests, and the two byte budgets are read from the gate itself.
 */
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { goOffline, instrumentServiceWorker, waitForController } from "./support/sw";

const REPO = fileURLToPath(new URL("../../..", import.meta.url));

test("no service-worker request precedes LCP", async ({ page }) => {
  await page.addInitScript(() => {
    const scope = window as unknown as { __lcp?: number };
    scope.__lcp = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        scope.__lcp = Math.max(scope.__lcp ?? 0, entry.startTime);
      }
    }).observe({ type: "largest-contentful-paint", buffered: true });
  });
  await instrumentServiceWorker(page);
  await page.goto("/");
  // No spec-issued register: wait for the app's own boot to claim the page so
  // the recorded timestamps are the real worker requests.
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), {
      timeout: 15_000,
    })
    .toBe(true);

  const { lcp, workers } = await page.evaluate(() => {
    const scope = window as unknown as { __lcp?: number; __swRegistrations?: number[] };
    return {
      lcp: scope.__lcp ?? 0,
      workers: scope.__swRegistrations ?? [],
    };
  });
  expect(lcp).toBeGreaterThan(0);
  expect(workers.length).toBeGreaterThan(0);
  for (const start of workers) expect(start).toBeGreaterThanOrEqual(lcp);
});

test("a repeat visit offline renders the shell with zero server requests", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await waitForController(page);
  // One controlled online reload so visit 2 starts from the precache.
  await page.reload();
  await waitForController(page);

  const origin = new URL(page.url()).origin;
  await fetch(`${origin}/__fixture/requests/reset`, { method: "POST" });

  await goOffline(context);
  await page.reload();
  await expect(page.locator("#app")).not.toBeEmpty();

  // The fixture origin counts real HTTP hits; a precache-served shell sends none.
  const counted = (await fetch(`${origin}/__fixture/requests`).then((response) =>
    response.json(),
  )) as { count: number };
  expect(counted.count).toBe(0);
});

test("the precache and worker budgets are measured, not assumed", () => {
  const output = execFileSync(process.execPath, [join(REPO, "scripts/pwa-gate.mjs")], {
    cwd: REPO,
    encoding: "utf8",
  });
  const match = /precache (\d+) \/ 409600 B .* sw\.js (\d+) \/ 25600 B/.exec(output);
  expect(match, output).not.toBeNull();
  const precache = Number(match?.[1]);
  const worker = Number(match?.[2]);
  expect(precache).toBeLessThanOrEqual(409_600);
  expect(worker).toBeLessThanOrEqual(25_600);
  expect(precache).toBeGreaterThan(0);
});
