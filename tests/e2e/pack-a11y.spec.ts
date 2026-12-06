import { expect, test } from "@playwright/test";

test("the live region follows the open pack and returns home on close", async ({ page }) => {
  await page.goto("/?pack=1");
  await expect(page.locator("dialog[open]")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.getElementById("live-status")?.closest("dialog[open]") !== null,
    ),
  ).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.getElementById("live-status")?.closest("dialog[open]") === null,
    ),
  ).toBe(true);
});
