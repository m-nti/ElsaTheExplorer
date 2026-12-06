/**
 * Die Sammlung — B5 (#16): the flat default, room rows, derived counts and boot
 * hydration against the four in-repo fixtures.
 */
import { expect, test, type Page } from "@playwright/test";
import { seedCollection } from "./support/app";
import { EIGHT_CARD_MANIFEST, mockCatalogue } from "./support/manifest";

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

  // Keyboard activation, not a pointer click: WebKit does not focus a button on
  // a pointer click, so the pointer path cannot prove the focus contract there.
  await rooms.focus();
  await page.keyboard.press("Enter");

  await expect(rooms).toHaveAttribute("aria-pressed", "true");
  await expect(all).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#katalog section.shelf")).toHaveCount(4);
  await expect(rooms).toBeFocused();
  await expect(page.locator("#live-status")).toHaveText("Nach Räumen sortiert.");

  await all.focus();
  await page.keyboard.press("Enter");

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
  const columns = await page
    .locator("#katalog .collection__grid")
    .evaluate((grid) =>
      getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length,
    );
  // One column on mobile: the next tile is below, not right. Multi-column desktop
  // moves across; both exercise the same geometry rule.
  await page.keyboard.press(columns > 1 ? "ArrowRight" : "ArrowDown");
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

test("the real route binds the catalogue, not the fixture four", async ({ page }) => {
  await mockCatalogue(page, EIGHT_CARD_MANIFEST);
  await page.addInitScript(() => {
    localStorage.setItem("lucky-elsa.seen.v2", JSON.stringify({ v: 2, data: ["cat-01"] }));
  });
  await page.goto("/");

  await expect(page.locator("#catalogue-label")).toHaveText("Du hast 1 von 8 gesammelt.");
  await expect(page.locator("#katalog .collection__count")).toHaveText(
    "Du hast 1 von 8 gesammelt.",
  );
  await expect(page.locator("#katalog .tile")).toHaveCount(8);
  await expect(page.locator('[data-focus-id="cat-01"] .tile__badge')).toHaveText(
    "In der Sammlung",
  );
  await expect(page.locator('[data-focus-id="cat-01"] .tile__chip')).toHaveText(
    "aus: Porträtsaal",
  );
  await expect(page.locator('[data-focus-id="cat-01"]')).not.toHaveClass(/tile--unseen/);
  // The catalogue arrived after `rovingGrid` mounted; the one-Tab-stop index
  // must have been re-applied.
  await expect(page.locator('#katalog [data-tile][tabindex="0"]')).toHaveCount(1);
});

test("the rooms view is one Tab stop", async ({ page }) => {
  await page.goto("/?binder=fixture");
  await showRooms(page);
  const rooms = page.getByRole("button", { name: "Nach Räumen", exact: true });
  await rooms.focus();
  await page.keyboard.press("Tab");
  await expect(page.locator("#katalog section.shelf [data-tile]").first()).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Von vorn", exact: true })).toBeFocused();
  await expect(page.locator('#katalog [data-tile][tabindex="0"]')).toHaveCount(1);
});

test("collecting a room's last card fires the completion once and survives a reload", async ({
  page,
}) => {
  await page.goto("/?binder=fixture");
  await page.locator('[data-focus-id="elsa-02"]').click();
  await page.keyboard.press("Escape");

  // The room completion and the 25 % milestone land in the same settle, so the
  // milestone is the region's last line; the frame and the count carry the room.
  await expect(page.locator("#live-status")).toHaveText(
    "Sammlung: 25 Prozent geschafft — das Türschild ist vergoldet.",
  );
  await showRooms(page);
  const row = page.locator("section.shelf", { hasText: "Der Ruhesaal" });
  await expect(row.locator(".tile--gilt")).toHaveCount(1);
  await expect(row).toContainText("1 von 1 gesammelt");
  const written = await page.evaluate(() => localStorage.getItem("lucky-elsa.sets.v1"));
  expect(JSON.parse(written!)["nap-wing"].memberCount).toBe(1);

  await page.reload();
  await expect(page.locator(".tile--gilt")).toHaveCount(1);
  expect(await page.evaluate(() => localStorage.getItem("lucky-elsa.sets.v1"))).toBe(written);
});

test("a second visit with complete snapshots is silent and writes nothing", async ({ page }) => {
  // The first load is the transaction that completes both rooms: elsa-02 closes
  // nap-wing, elsa-01 closes portrait-room. It writes sets.v1 and speaks. The
  // ghost id proves the count is derived from manifest membership, not seen.size.
  await seedCollection(page, {
    "lucky-elsa.seen.v2": '{"v":2,"data":["elsa-01","elsa-02","ghost"]}',
    "lucky-elsa.flags.v1":
      '{"milestones":["25","50"],"lastManifestStamp":"s","diploma":null,"masterIndex":false}',
  });
  await expect(page.locator("#katalog .collection__count")).toHaveText(
    "Du hast 2 von 4 gesammelt.",
  );
  const afterFirst = await page.evaluate(() => localStorage.getItem("lucky-elsa.sets.v1"));
  expect(Object.keys(JSON.parse(afterFirst!)).sort()).toEqual(["nap-wing", "portrait-room"]);

  // The second load finds snapshots for the current manifest: no completion, no
  // milestone (both acked), so nothing is written and nothing is said.
  await page.reload();

  await expect(page.locator("#katalog .collection__count")).toHaveText(
    "Du hast 2 von 4 gesammelt.",
  );
  await expect(page.locator("#live-status")).toHaveText("");
  await expect(page.locator(".milestone")).toHaveText([
    "Türschild vergoldet",
    "Leselampe angezündet",
  ]);
  expect(await page.evaluate(() => localStorage.getItem("lucky-elsa.sets.v1"))).toBe(afterFirst);
  const flags = await page.evaluate(() => localStorage.getItem("lucky-elsa.flags.v1"));
  expect(JSON.parse(flags!).milestones).toEqual(["25", "50"]);
});

test("reduced motion keeps every state and drops the transitions", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?binder=fixture");
  await page.locator('[data-focus-id="elsa-02"]').click();
  await page.keyboard.press("Escape");
  const duration = await page
    .locator(".tile--gilt")
    .evaluate((element) => getComputedStyle(element).transitionDuration);
  expect(duration).toBe("0s");
  await expect(page.locator("#live-status")).toHaveText(
    "Sammlung: 25 Prozent geschafft — das Türschild ist vergoldet.",
  );
});

test("no horizontal overflow at 320 and 1280 px", async ({ page }) => {
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/?binder=fixture");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  }
});

test("the rooms view exposes a structure a screen reader can walk", async ({ page }) => {
  await page.goto("/?binder=fixture");
  await expect(page.locator("#katalog")).toHaveAttribute("aria-labelledby", "collection-title");
  await showRooms(page);
  await expect(page.getByRole("group", { name: "Die Sammlung nach Räumen" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Ansicht" })).toBeVisible();

  const rows = page.locator("section.shelf");
  for (let index = 0; index < (await rows.count()); index += 1) {
    const row = rows.nth(index);
    const id = await row.locator("h3").getAttribute("id");
    await expect(row).toHaveAttribute("aria-labelledby", id!);
    await expect(row.locator("ul")).toHaveAttribute(
      "aria-label",
      /^\S.*: \d+ von \d+ gesammelt$/,
    );
    for (const tile of await row.locator("button.tile").all()) {
      await expect(tile).toHaveAttribute(
        "aria-label",
        /^Karte \d+ öffnen: .+, (gesammelt|noch nicht gesammelt)$/,
      );
    }
  }
});
