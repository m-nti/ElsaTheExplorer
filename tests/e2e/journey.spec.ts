/**
 * Golden journey — the shipped subset of `docs/test-plan.md` §6.1 (#24).
 *
 * The build under test is the B1/B3 shell: no pack theatre, no chevrons, no
 * language switch, no persisted collection. The assertions below are the shipped
 * contract (entrance → binder → card → close → deep link); the pack/detail rows
 * of E-JRN are recorded as blocked in `tests/e2e/README.md`.
 *
 * Shipped rows: E-JRN-01, E-JRN-06, E-JRN-08, E-JRN-10 (text state, not colour),
 * E-JRN-13 (intrinsic rarity), E-JRN-14. Byte assertions: E-DLV-02 through the
 * cold-load trace, on the placeholder image only (real photo rungs need the
 * manifest layer, #14).
 *
 * E-JRN-02 is **not** claimed: it requires the pack trigger's opening state, a
 * disabled trigger and re-entry lock, and no pack surface ships (#15/#16). The
 * CTA handing focus to the first tile is the shipped entrance, asserted below and
 * labelled as such rather than mislabelled as E-JRN-02.
 */
import { expect, test } from "@playwright/test";
import {
  CARD_TILES,
  cardDialog,
  CTA_ID,
  escapeRegExp,
  expectImagesWithinTileBudget,
  expectNoPageErrors,
  focusId,
  tile,
  watchImageResponses,
  watchPageErrors,
} from "./support/app";
import { READY_MANIFEST } from "./support/manifest";
import { mockCatalogue } from "./support/manifest";

test.beforeEach(async ({ page }) => {
  await mockCatalogue(page);
});
test.describe("golden journey", () => {
  test("E-JRN-01/06/08/10/13/14: entrance → card → close → deep link, no console errors", async ({
    page,
  }) => {
    const errors = watchPageErrors(page);
    const images = watchImageResponses(page);
    const [first, , third, fourth] = READY_MANIFEST.photos;
    if (!first || !third || !fourth) throw new Error("journey fixture needs four cards");

    await page.goto("/");

    // E-JRN-01 — cold load.
    await expect(page.locator("html")).toHaveAttribute("lang", "de");
    await expect(page).toHaveTitle(/Elsa the Explorer/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Was steckt in der Sammlung?" }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Die Sammlung" })).toBeVisible();
    await expect(page.locator(CARD_TILES)).toHaveCount(READY_MANIFEST.photos.length);
    await expect(page.locator(`#${CTA_ID}`)).toBeEnabled();

    for (const card of READY_MANIFEST.photos) {
      const tileButton = tile(page, card.id);
      await expect(tileButton).toHaveAccessibleName(
        new RegExp(
          `^Karte \\d+ öffnen: ${escapeRegExp(card.name.de)}, (?:aus: [^,]+, )?noch nicht gesammelt$`,
        ),
      );
      await expect(tileButton).toContainText(card.name.de);
    }

    // E-DLV-02 — every cold-load picture inside the tile rung.
    await expectImagesWithinTileBudget(page, images);

    // B3: the CTA is the pack trigger; the reader path to the collection is the
    // hall's "Zur Sammlung" link, which focuses the first tile.
    await page.locator("#stage").getByRole("link", { name: "Zur Sammlung" }).click();
    await expect.poll(() => focusId(page)).toBe(first.id);

    // E-JRN-06 — open from the focused tile with the keyboard.
    await page.keyboard.press("Enter");
    await expect(cardDialog(page)).toBeVisible();
    await expect(cardDialog(page)).toHaveAccessibleName(new RegExp(escapeRegExp(first.name.de)));
    await expect(
      cardDialog(page).getByRole("img", { name: first.alt.de }),
    ).toBeVisible();
    await expect(cardDialog(page).locator(".card-face")).toHaveAttribute(
      "data-rarity",
      "common",
    );
    // The query is written by the app, not the router: poll the committed URL
    // instead of reading Playwright's cached value once (the close path below
    // already does this).
    await expect
      .poll(() => new URL(page.url()).searchParams.get("photo"))
      .toBe(first.id);

    // E-JRN-10 — the collected state is text, not colour alone.
    await expect(tile(page, first.id).locator(".tile__state")).toHaveText("gesammelt");
    await expect(tile(page, first.id)).toHaveAccessibleName(/, gesammelt$/);

    // E-JRN-08 — Escape returns focus to the exact opener.
    await page.keyboard.press("Escape");
    await expect(cardDialog(page)).toHaveCount(0);
    await expect.poll(() => focusId(page)).toBe(first.id);
    // The URL is a route, not a layout property: poll the browser's committed
    // value instead of reading it once through Playwright's cache.
    await expect
      .poll(() => new URL(page.url()).searchParams.has("photo"))
      .toBe(false);

    // Closing with the explicit control, from the last card, keeps the matrix
    // honest about a non-Escape exit.
    await tile(page, fourth.id).click();
    await expect(cardDialog(page)).toBeVisible();
    await page.getByRole("button", { name: "Diese Karte schließen" }).click();
    await expect(cardDialog(page)).toHaveCount(0);
    await expect.poll(() => focusId(page)).toBe(fourth.id);

    // E-JRN-13 — a deep link opens the named card at its intrinsic rarity and
    // puts focus on the dialog, not on a control inside it.
    await page.goto(`/?photo=${third.id}`);
    await expect(cardDialog(page)).toBeVisible();
    await expect(cardDialog(page)).toHaveAccessibleName(new RegExp(escapeRegExp(third.name.de)));
    await expect(cardDialog(page).locator(".card-face")).toHaveAttribute(
      "data-rarity",
      "rare",
    );
    await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).toBe("DIALOG");

    await page.keyboard.press("Escape");
    await expect(cardDialog(page)).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe(CTA_ID);

    // E-JRN-14 — a static archive has no expected console failure.
    expectNoPageErrors(errors);
  });
});
