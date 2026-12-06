/**
 * E-PWA-01 (shell half): the precached shell renders after a real reload while
 * the browser is offline.
 *
 * The spec registers the worker itself, so this row does not depend on the
 * page-side boot that arrives later. `performance.timeOrigin` is the only
 * in-page signal that the document was actually replaced.
 */
import { expect, test } from "@playwright/test";
import { deployBuildA, goOffline, readCaches, waitForController } from "./support/sw";

test("the precached shell renders offline with zero app errors", async ({ page, context }) => {
  await deployBuildA(page);
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    // The catalogue request is expected to fail offline; the loader owns that
    // outcome. Everything else is an app error.
    if (/Failed to load resource|ERR_INTERNET_DISCONNECTED|net::ERR/.test(message.text())) return;
    consoleErrors.push(message.text());
  });

  await page.goto("/");
  await waitForController(page);

  const caches = await readCaches(page);
  const precache = Object.keys(caches).find((name) => name === "elsa-precache-fixture-a");
  expect(precache).toBeDefined();
  const keys = caches[precache ?? ""] ?? [];
  expect(keys.some((url) => /\/index\.html(?:\?|$)/.test(url))).toBe(true);
  expect(keys.some((url) => /\/assets\/.*\.js(?:\?|$)/.test(url))).toBe(true);

  await goOffline(context);
  const before = await page.evaluate(() => performance.timeOrigin);
  await page.reload();

  await expect(page.locator("#app")).not.toBeEmpty();
  const after = await page.evaluate(() => performance.timeOrigin);
  expect(after).not.toBe(before);

  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});
