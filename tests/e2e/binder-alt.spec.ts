import { expect, test } from "@playwright/test";
import { mockCatalogue } from "./support/manifest";

test.describe("binder tile text alternatives", () => {
  test.beforeEach(async ({ page }) => {
    await mockCatalogue(page);
  });

  test("every tile image has a non-empty alt", async ({ page }) => {
    await page.goto("/");
    const alts = await page.locator("#katalog .tile__photo").evaluateAll((images) =>
      images.map((image) => image.getAttribute("alt") ?? ""),
    );
    expect(alts.length).toBeGreaterThan(0);
    for (const alt of alts) expect(alt.trim().length).toBeGreaterThan(0);
  });

  test("every tile's accessible name names the card and its state", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#katalog .tile")).toHaveCount(8);
    const names = await page.locator("#katalog .tile").evaluateAll((tiles) =>
      tiles.map((tile) => tile.getAttribute("aria-label") ?? ""),
    );
    expect(names.length).toBe(8);
    expect(names[0]).toBe(
      "Karte 01 öffnen: Karte 1, aus: Porträtsaal, noch nicht gesammelt",
    );
    for (const name of names) {
      expect(name).toMatch(
        /^Karte \d+ öffnen: [^,]+, (?:aus: [^,]+, )?(gesammelt|noch nicht gesammelt)$/,
      );
    }
    expect(names.slice(1).every((name) => !name.includes("aus: "))).toBe(true);
  });
});
