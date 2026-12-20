/**
 * E-PWA-09: the reset dialog's cache action has its own confirmation, clears
 * only the offline data, and keeps the shell so an immediate offline reload
 * still opens the app. `reset.body` stays byte-identical to the deck.
 */
import { expect, test, type Page } from "@playwright/test";
import { readCaches, waitForController } from "./support/sw";
import { DICTIONARIES } from "../../../src/lib/stores/dictionary";

const CACHE_ACTION = "Gespeicherte Sammlung entfernen";

async function warm(page: Page): Promise<void> {
  await page.goto("/");
  await waitForController(page);
  await page.evaluate(async () => {
    await fetch("/photos.php?list=1").then((response) => response.text());
    await fetch("/photos.json").then((response) => response.text());
    await fetch("/photos.php?image=fx-01.jpg&size=tile&format=jpeg&v=1").then((response) =>
      response.arrayBuffer(),
    );
  });
  await expect
    .poll(async () => Object.keys(await readCaches(page)).filter((name) => name.startsWith("elsa-img-")).length)
    .toBeGreaterThan(0);
}

function openReset(page: Page): Promise<void> {
  return page.getByRole("button", { name: "Von vorn", exact: true }).click();
}

test("cancelling the cache action leaves every cache and the index intact", async ({ page }) => {
  await warm(page);
  const before = await readCaches(page);
  await openReset(page);
  await expect(page.locator("#reset-body")).toHaveText(DICTIONARIES.de["reset.body"]);

  await page.getByRole("button", { name: CACHE_ACTION, exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Abbrechen", exact: true }).last().click();
  await page.getByRole("button", { name: "Abbrechen", exact: true }).first().click();

  const after = await readCaches(page);
  expect(Object.keys(after).sort()).toEqual(Object.keys(before).sort());
});

test("confirming clears the data caches and the index, and the shell still opens offline", async ({
  page,
  context,
}) => {
  await warm(page);
  const indexBefore = await page.evaluate(
    () => indexedDB.databases().then((list) => list.some((db) => db.name === "elsa-cache-index")),
  );
  expect(indexBefore).toBe(true);

  await openReset(page);
  await page.getByRole("button", { name: CACHE_ACTION, exact: true }).click();
  await page.getByRole("button", { name: CACHE_ACTION, exact: true }).click();

  await expect(page.locator("#live-status")).toContainText(DICTIONARIES.de["reset.cache.done"]);
  await expect
    .poll(async () => {
      const caches = await readCaches(page);
      return Object.keys(caches).filter((name) => name.startsWith("elsa-cat-") || name.startsWith("elsa-img-"));
    })
    .toEqual([]);
  expect(
    await page.evaluate(() => indexedDB.databases().then((list) => list.some((db) => db.name === "elsa-cache-index"))),
  ).toBe(false);

  const remaining = Object.keys(await readCaches(page));
  expect(remaining.some((name) => name.startsWith("elsa-precache-"))).toBe(true);
  expect(
    await page.evaluate(() =>
      navigator.serviceWorker.getRegistration().then((registration) => registration?.active?.scriptURL ?? null),
    ),
  ).toContain("/sw.js");

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator("#app")).not.toBeEmpty();
});
