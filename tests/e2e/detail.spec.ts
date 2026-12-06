/**
 * The reading room's shell and entry points (#17).
 *
 * Task 8 covers the deep link and the store wiring; later tasks add chevrons,
 * actions, the flip and the media proof to this file.
 */
import { expect, test } from "@playwright/test";
import { mockElsaCatalogue } from "./support/detail-catalogue";

test.beforeEach(async ({ page }) => {
  await mockElsaCatalogue(page);
});

test("E-FOC-08/E-JRN-13: a deep link opens, and closing returns to the CTA", async ({ page }) => {
  await page.goto("/?photo=elsa-03");
  await expect(page.locator("dialog.card-dialog[open]")).toHaveAttribute(
    "data-card-id",
    "elsa-03",
  );
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.card-dialog[open]")).toHaveCount(0);
  await expect(page.locator("#open-pack")).toBeFocused();
  expect(new URL(page.url()).searchParams.get("photo")).toBeNull();
});

test("an unknown id opens nothing, writes nothing, and leaves the URL alone", async ({ page }) => {
  await page.goto("/?photo=missing&lang=de");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  expect(new URL(page.url()).searchParams.get("photo")).toBe("missing");
});
