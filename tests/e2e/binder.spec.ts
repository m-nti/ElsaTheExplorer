/**
 * Die Sammlung — B5 (#16): the flat default, room rows, derived counts and boot
 * hydration against the four in-repo fixtures.
 */
import { expect, test, type Page } from "@playwright/test";

/** The section opens flat (binder §5.1/§6); room rows are one toggle away. */
async function showRooms(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Nach Räumen", exact: true }).click();
}

test("opens on the flat grid and shows the room rows on request", async ({ page }) => {
  await page.goto("/?binder=fixture");
  await expect(page.getByRole("button", { name: "Alle Karten", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator("#katalog ul.collection__grid > li")).toHaveCount(4);
  await expect(page.locator("#katalog section.shelf")).toHaveCount(0);

  await showRooms(page);

  await expect(page.locator("#katalog section.shelf")).toHaveCount(4);
});

test("renders only rooms that hold cards, in canonical order", async ({ page }) => {
  await page.goto("/?binder=fixture");
  await showRooms(page);
  const rows = page.locator("#katalog section.shelf");
  await expect(rows).toHaveCount(4);
  await expect(rows.locator("h3")).toHaveText([
    "Der Ruhesaal · The Nap Wing",
    "Der Abfahrtsaal · The Departure Hall",
    "Der Porträtsaal · The Portrait Room",
    "Neuzugänge · New Acquisitions",
  ]);
  await expect(page.locator("#katalog")).not.toContainText("The Garden Annex");
  await expect(page.locator("#katalog")).not.toContainText("0 von 0");
});

test("reads the overall count and each room count from the loaded cards", async ({ page }) => {
  await page.goto("/?binder=fixture");
  await expect(page.locator("#katalog .collection__count")).toHaveText(
    "Du hast 0 von 4 gesammelt.",
  );
  await showRooms(page);
  await expect(page.locator("#katalog section.shelf").first()).toContainText("0 von 1 gesammelt");
});

test("the reset control follows the grid in the document (binder §12)", async ({ page }) => {
  await page.goto("/?binder=fixture");
  const resetFollowsGrid = await page.evaluate(() => {
    const grid = document.querySelector("#katalog ul.collection__grid");
    const reset = [...document.querySelectorAll("#katalog button")].find(
      (button) => button.textContent?.trim() === "Von vorn",
    );
    return (
      grid !== null &&
      reset !== undefined &&
      (grid.compareDocumentPosition(reset) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
    );
  });
  expect(resetFollowsGrid).toBe(true);
});
