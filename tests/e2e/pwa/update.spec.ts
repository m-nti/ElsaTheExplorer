/**
 * E-PWA-04 (UI half): build B arrives, the row appears quietly, nothing reloads
 * until the row's own gesture, and a confirm reloads exactly once.
 */
import { expect, test, type Page } from "@playwright/test";
import {
  checkForUpdate,
  deployBuildA,
  deployBuildB,
  deployBuildC,
  instrumentSkipWaiting,
  waitForController,
  waitForWaiting,
} from "./support/sw";

async function startOnBuildA(page: Page): Promise<void> {
  await deployBuildA(page);
  await instrumentSkipWaiting(page);
  await page.addInitScript(() => {
    const current = Number(sessionStorage.getItem("__loads") ?? "0");
    sessionStorage.setItem("__loads", String(current + 1));
  });
  await page.goto("/");
  await waitForController(page);
}

test("a waiting build is offered quietly, without a reload, and dismissal is per build", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await startOnBuildA(page);
  const before = await page.evaluate(() => performance.timeOrigin);
  await expect(page.locator("html")).toHaveAttribute("data-version", "fixture-a");

  await deployBuildB(page);
  await checkForUpdate(page);
  await waitForWaiting(page);

  const row = page.locator('[data-pwa-row="update"]');
  await expect(row.getByRole("button", { name: "Neu laden" })).toBeVisible();
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(before);
  await expect(page.locator("html")).toHaveAttribute("data-version", "fixture-a");
  expect(
    await page.evaluate(
      () => (window as unknown as { __skipWaitingPosts?: number }).__skipWaitingPosts ?? 0,
    ),
  ).toBe(0);

  await row.getByRole("button", { name: "Später" }).click();
  await expect(row).toHaveText("");

  await page.reload();
  await waitForController(page);
  await expect(page.locator('[data-pwa-row="update"]')).toHaveText("");

  // A newer build is offered once again — dismissal belongs to B, not forever.
  await deployBuildC(page);
  await checkForUpdate(page);
  await waitForWaiting(page);
  await expect(page.locator('[data-pwa-row="update"]').getByRole("button", { name: "Neu laden" })).toBeVisible();
  expect(
    await page.evaluate(
      () => (window as unknown as { __skipWaitingPosts?: number }).__skipWaitingPosts ?? 0,
    ),
  ).toBe(0);
});

test("confirming reloads exactly once into the new build", async ({ page }) => {
  test.setTimeout(120_000);
  await startOnBuildA(page);
  const before = await page.evaluate(() => performance.timeOrigin);

  await deployBuildB(page);
  await checkForUpdate(page);
  await waitForWaiting(page);

  const row = page.locator('[data-pwa-row="update"]');
  await expect(row.getByRole("button", { name: "Neu laden" })).toBeVisible();
  expect(
    await page.evaluate(
      () => (window as unknown as { __skipWaitingPosts?: number }).__skipWaitingPosts ?? 0,
    ),
  ).toBe(0);
  await row.getByRole("button", { name: "Neu laden" }).click();

  await expect(page.locator("html")).toHaveAttribute("data-version", "fixture-b", { timeout: 20_000 });
  await expect.poll(() => page.evaluate(() => performance.timeOrigin)).not.toBe(before);
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem("__loads"))).toBe("2");
  await expect
    .poll(
      () =>
        page.evaluate(
          () => (window as unknown as { __skipWaitingPosts?: number }).__skipWaitingPosts ?? 0,
        ),
    )
    .toBe(1);

  const markers = await page.evaluate(() => ({
    confirm: Object.keys(sessionStorage).filter((key) => key.startsWith("lucky-elsa.confirm.")).sort(),
    reload: Object.keys(sessionStorage).filter((key) => key.startsWith("lucky-elsa.reload.")).sort(),
    confirmValue: sessionStorage.getItem("lucky-elsa.confirm.fixture-a.v1"),
  }));
  expect(markers.confirm).toEqual(["lucky-elsa.confirm.fixture-a.v1"]);
  expect(markers.reload).toEqual(["lucky-elsa.reload.fixture-a.v1"]);
  expect(markers.confirmValue).toBe("1");
});
