import { expect, test } from "@playwright/test";

test("opens the pack shell with four cards and an inert stage", async ({ page }) => {
  await page.goto("/?pack=1");
  await expect(page.locator("dialog[open]")).toBeVisible();
  await expect(page.locator(".pack-card")).toHaveCount(4);
  await expect(page.locator(".pack-stage")).toHaveAttribute("inert", "");
  await expect(page.locator(".pack-stage__count")).toHaveText("1 von 4");
  await expect(page.getByRole("button", { name: "Pack schließen" })).toBeVisible();
});
