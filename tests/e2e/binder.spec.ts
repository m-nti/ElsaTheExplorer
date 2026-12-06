/**
 * Die Sammlung — B5 (#16): the flat default, room rows, derived counts and boot
 * hydration against the four in-repo fixtures.
 */
import { expect, test, type Page } from "@playwright/test";
import { seedCollection } from "./support/app";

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

test("an uncollected tile is marked in text and in shape", async ({ page }) => {
  await page.goto("/?binder=fixture");
  const tile = page.locator('[data-focus-id="elsa-02"]');
  await expect(tile).toHaveClass(/tile--unseen/);
  await expect(tile.locator(".tile__state")).toHaveText("noch nicht gesammelt");
  await expect(tile.locator(".tile__badge")).toHaveCount(0);
});

test("a collected tile carries the location badge and the state word", async ({ page }) => {
  await seedCollection(page, { "lucky-elsa.seen.v2": '{"v":2,"data":["elsa-02"]}' });
  const tile = page.locator('[data-focus-id="elsa-02"]');
  await expect(tile).not.toHaveClass(/tile--unseen/);
  await expect(tile.locator(".tile__badge")).toHaveText("In der Sammlung");
  await expect(tile.locator(".tile__state")).toHaveText("gesammelt");
});

test("a completed room's tiles wear the gilt frame and the note", async ({ page }) => {
  await seedCollection(page, { "lucky-elsa.seen.v2": '{"v":2,"data":["elsa-02"]}' });
  await showRooms(page);
  const row = page.locator("section.shelf", { hasText: "Der Ruhesaal" });
  await expect(row.locator(".tile--gilt")).toHaveCount(1);
  await expect(row).toContainText("Der Rahmen leuchtet, als hätte er gewartet!");
});

test("the chase card wears the glint frame and room cards carry a chip", async ({ page }) => {
  await page.goto("/?binder=fixture");
  await expect(page.locator('[data-focus-id="elsa-01"]')).toHaveClass(/tile--chase/);
  await expect(page.locator('[data-focus-id="elsa-01"] .tile__chip')).toHaveText(
    "aus: Porträtsaal",
  );
  await expect(page.locator('[data-focus-id="elsa-03"] .tile__chip')).toHaveCount(0);
});

test("a new arrival carries the NEU marker", async ({ page }) => {
  await page.goto("/?binder=fixture&new=elsa-04");
  await expect(page.locator('[data-focus-id="elsa-04"] .tile__new')).toHaveText("NEU");
  await expect(page.locator('[data-focus-id="elsa-03"] .tile__new')).toHaveCount(0);
});

test("the toggle swaps the view, announces once and keeps the focus on the pressed half", async ({
  page,
}) => {
  await page.goto("/?binder=fixture");
  const all = page.getByRole("button", { name: "Alle Karten", exact: true });
  const rooms = page.getByRole("button", { name: "Nach Räumen", exact: true });
  await expect(all).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#live-status")).toHaveText("");

  await rooms.click();

  await expect(rooms).toHaveAttribute("aria-pressed", "true");
  await expect(all).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#katalog section.shelf")).toHaveCount(4);
  await expect(rooms).toBeFocused();
  await expect(page.locator("#live-status")).toHaveText("Nach Räumen sortiert.");

  await all.click();

  await expect(all).toBeFocused();
  await expect(page.locator("#live-status")).toHaveText("Alle Karten.");
});

test("each view carries its own lede", async ({ page }) => {
  await page.goto("/?binder=fixture");
  await expect(page.locator("#katalog .collection__lede")).toHaveText(
    "Jedes Schmuckstück, das es gibt — öffne eines für die ganze Geschichte.",
  );

  await showRooms(page);

  await expect(page.locator("#katalog .collection__lede")).toHaveText(
    "Die Sammlung nach Räumen. Jeder Raum wächst für sich, in Ruhe.",
  );
});

test("Tab enters the grid once, arrows move inside it, Tab leaves", async ({ page }) => {
  await page.goto("/?binder=fixture");
  await page.getByRole("button", { name: "Nach Räumen", exact: true }).focus();
  await page.keyboard.press("Tab");
  await expect(page.locator('[data-focus-id="elsa-01"]')).toBeFocused(); // flat is the default
  await page.keyboard.press("ArrowRight");
  await expect(page.locator('[data-focus-id="elsa-02"]')).toBeFocused();
  await page.keyboard.press("End");
  await expect(page.locator('[data-focus-id="elsa-04"]')).toBeFocused();
  await page.keyboard.press("Home");
  await expect(page.locator('[data-focus-id="elsa-01"]')).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Von vorn", exact: true })).toBeFocused();
});

test("arrows pressed on the toggle do not move grid focus", async ({ page }) => {
  await page.goto("/?binder=fixture");
  const rooms = page.getByRole("button", { name: "Nach Räumen", exact: true });
  await rooms.focus();
  await page.keyboard.press("ArrowRight");
  await expect(rooms).toBeFocused();
});
