/**
 * #158: the real route's card must render its editorial content, not an empty
 * face. The manifest is mocked, so the assertion measures the normalizer →
 * adapter → card-face path, not the owner's `photos/` folder.
 */
import { expect, test } from "@playwright/test";
import { mockCatalogue } from "./support/manifest";

test("the real route's card carries mood, story, stats and the print line", async ({ page }) => {
  await mockCatalogue(page);
  await page.goto("/");

  await page.locator('[data-focus-id="fx-01"]').click();
  const face = page.locator("dialog.card-dialog[open] .card-face");
  await expect(face).toBeVisible();

  await expect(face.locator(".mood")).toHaveText("aufmerksam 1");
  await expect(face.locator(".story .copy")).toHaveText("Elsa wartet auf Hinweis 1.");
  await expect(face.locator(".story .print-line")).toHaveText(
    "Fantasiewerte · mit voller Überzeugung",
  );

  const stats = face.locator(".stats .stat");
  await expect(stats).toHaveCount(3);
  for (const stat of await stats.all()) {
    const value = Number((await stat.locator(".stat-value").textContent())?.trim());
    expect(value).toBeGreaterThanOrEqual(60);
    expect(value).toBeLessThanOrEqual(99);
  }
  await expect(face.locator(".serial")).toHaveText("ELSA · 0001 / 0008");
});
