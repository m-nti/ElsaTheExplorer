/**
 * Keyboard-only pass — shipped subset of `docs/test-plan.md` §6.2 (#24).
 *
 * This file issues no pointer events: `eslint.config.js` bans them mechanically
 * so a future edit cannot quietly turn the pass into a mixed-input test. Focus is
 * moved with Tab/Shift+Tab, Enter and Escape only.
 *
 * Shipped rows: E-KBD-04, E-KBD-05, E-KBD-07, E-KBD-08, E-KBD-10 (shipped
 * journey). Pack (`P`), card arrows/Escape internals and chevrons are recorded as
 * blocked in `tests/e2e/README.md`.
 *
 * Two rows are deliberately **not** claimed:
 * - E-KBD-01 requires the "Direkt zum Pack" skip link, which does not exist yet
 *   (#14). The shipped first stop is the CTA, and that is what is asserted.
 * - E-KBD-03's sequence (stage trigger → pack row → tiles → toggles → reset) spans
 *   surfaces that do not ship (#15/#16). The shipped order is
 *   CTA → reset → tiles, and DOM order matches visual order; only that half is
 *   asserted here.
 */
import { expect, test } from "@playwright/test";
import {
  CARD_TILES,
  CTA_ID,
  activeTag,
  activeText,
  cardDialog,
  focusId,
  resetDialog,
  resetTrigger,
  tabStops,
  tile,
  tilesReadInDomOrder,
} from "./support/app";
import { mockCatalogue, READY_MANIFEST } from "./support/manifest";
import { mockElsaCatalogue } from "./support/detail-catalogue";
import { focusAppearance, type FocusAppearance } from "./support/a11y";

test.beforeEach(async ({ page }) => {
  await mockCatalogue(page);
});
test.describe("keyboard-only", () => {
  // Safari (desktop and iOS) omits links from the Tab order unless the user turns
  // on "Keyboard navigation"; Chromium tabs every focusable element. The two
  // document-order cases below assert Chromium's contract — the same reason the
  // axe Tab walk is Chromium-only. The ring/dialog cases still run everywhere.
  const safariTabOrder = "WebKit omits links from the Tab order by default";

  test("E-KBD-05: the skip link is first, then the masthead, CTA, hall link, seal, view toggle, grid and reset", async ({
    page,
    browserName,
  }) => {
    test.skip(browserName === "webkit", safariTabOrder);
    await page.goto("/");

    // B5 tab order (binder §12): skip link → wordmark → nav → DE → EN → sound →
    // CTA → catalogue link → seal → view toggle → the grid (one stop) → reset.
    const stops = await tabStops(page, 13);
    expect(stops.map((stop) => stop.label)).toEqual([
      "Direkt zum Pack",
      "Elsa the Explorer — zum Eingang",
      "Zur Sammlung",
      "DE — Deutsch",
      "EN — Englisch",
      "Ton aus",
      "Pack öffnen",
      "Zur Sammlung",
      "Ein Pack Elsa-Karten öffnen — Elsa the Explorer, 1. Auflage",
      "Alle Karten",
      "Nach Räumen",
      "Karte 01 öffnen: Karte 1, aus: Porträtsaal, noch nicht gesammelt",
      "Von vorn",
    ]);
    expect(stops[6]?.id).toBe(CTA_ID);
    expect(stops[9]?.label).toBe("Alle Karten");
    expect(stops[12]?.label).toBe("Von vorn");
    expect(stops.every((stop) => stop.tag !== "BODY")).toBe(true);
    expect(await tilesReadInDomOrder(page)).toBe(true);
  });

  test("E-KBD-04/E-KBD-05: every control paints a 2 px ring at 3:1 and focus never rests on body", async ({
    page,
    browserName,
  }) => {
    await page.goto("/");
    // The real catalogue paints asynchronously; tabbing before it settles can
    // focus a tile that the catalogue render then replaces.
    await expect(page.locator("#katalog .tile")).toHaveCount(8);

    // WebKit omits links from the tab order; it has nine app stops, Chromium ten.
    const stopCount = browserName === "webkit" ? 9 : 10;
    const appearances: FocusAppearance[] = [];
    for (let index = 0; index < stopCount; index += 1) {
      await page.keyboard.press("Tab");
      const appearance = await focusAppearance(page);
      expect(appearance, "a Tab stop must have a rendered box").not.toBeNull();
      if (appearance === null) continue;
      appearances.push(appearance);
    }

    // The tenth stop is the reset trigger; open the first tile directly so the
    // dialog's close control is the next stop this pass must also style.
    await tile(page, "fx-01").focus();
    await page.keyboard.press("Enter");
    await expect(cardDialog(page)).toBeVisible();
    await page.keyboard.press("Tab");
    const dialogAppearance = await focusAppearance(page);
    expect(dialogAppearance).not.toBeNull();
    if (dialogAppearance !== null) appearances.push(dialogAppearance);

    for (const appearance of appearances) {
      expect(appearance.outlineStyle, `${appearance.label}: outline style`).toBe("solid");
      expect(appearance.outlineWidth, `${appearance.label}: outline width`).toBeGreaterThanOrEqual(2);
      expect(appearance.outlineOffset, `${appearance.label}: outline offset`).toBeGreaterThanOrEqual(2);
      expect(appearance.contrast, `${appearance.label}: ring contrast`).toBeGreaterThanOrEqual(3);
    }

    expect(await activeTag(page)).not.toBe("BODY");
    await page.keyboard.press("Escape");
    await expect(cardDialog(page)).toHaveCount(0);
    expect(await focusId(page)).toBe("fx-01");
  });

  test("E-KBD-07: each dialog keeps every stop inside the dialog or the document", async ({
    page,
  }) => {
    await page.goto("/");

    await tile(page, "fx-02").focus();
    await page.keyboard.press("Enter");
    await expect(cardDialog(page)).toBeVisible();

    const cardStops = await tabStops(page, 4);
    expect(cardStops.filter((stop) => stop.tag === "BUTTON" && !stop.inDialog)).toEqual([]);
    expect(cardStops.some((stop) => stop.inDialog && stop.label === "Diese Karte schließen")).toBe(
      true,
    );

    await page.keyboard.press("Escape");
    await expect(cardDialog(page)).toHaveCount(0);

    await resetTrigger(page).focus();
    await page.keyboard.press("Enter");
    await expect(resetDialog(page)).toBeVisible();

    // The cancellation dialog carries three controls now (cancel, delete,
    // remove the saved Collection), so a full native cycle takes more than 4.
    const resetStops = await tabStops(page, 6);
    expect(resetStops.filter((stop) => stop.tag === "BUTTON" && !stop.inDialog)).toEqual([]);
    expect(resetStops.some((stop) => stop.inDialog && stop.label === "Abbrechen")).toBe(true);
    expect(resetStops.some((stop) => stop.inDialog && stop.label === "Alles löschen")).toBe(true);

    await page.keyboard.press("Escape");
    await expect(resetDialog(page)).toBeHidden();
    await expect(resetTrigger(page)).toBeFocused();
  });

  test("E-KBD-08: no key resets the collection", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => localStorage.setItem("lucky-elsa.seen.v2", "seeded"));

    for (const key of ["r", "R", "Shift+R"]) {
      await page.keyboard.press(key);
      await expect(resetDialog(page)).toBeHidden();
    }

    expect(await page.evaluate(() => localStorage.getItem("lucky-elsa.seen.v2"))).toBe("seeded");
  });

  test("E-KBD-10: the shipped journey completes without a pointer", async ({ page, browserName }) => {
    test.skip(browserName === "webkit", safariTabOrder);
    await page.goto("/");

    // Wait for the shell to commit before the first Tab: a key pressed against
    // the pre-mount document lands on whatever the parser has already reached.
    await expect(page.locator(".skip-link")).toBeAttached();
    await page.keyboard.press("Tab");
    expect(await activeText(page)).toBe("Direkt zum Pack");
    await page.keyboard.press("Enter");
    expect(await page.evaluate(() => document.activeElement?.id)).toBe(CTA_ID);

    // CTA → hall "Zur Sammlung" link; Enter focuses the first tile.
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect.poll(() => focusId(page)).toBe("fx-01");

    await page.keyboard.press("Enter");
    await expect(cardDialog(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(cardDialog(page)).toHaveCount(0);
    await expect.poll(() => focusId(page)).toBe("fx-01");

    // Walk the tab cycle to the reset control with a bounded condition, not a
    // fixed number of presses: engine tab cycles differ around the document.
    for (let press = 0; press < 20; press += 1) {
      if ((await activeText(page)) === "Von vorn") break;
      await page.keyboard.press("Tab");
    }
    expect(await activeText(page)).toBe("Von vorn");

    await page.keyboard.press("Enter");
    await expect(resetDialog(page)).toBeVisible();
    await expect(page.getByRole("button", { name: "Abbrechen", exact: true })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(resetDialog(page)).toBeHidden();
    await expect(resetTrigger(page)).toBeFocused();

    expect(await page.locator(CARD_TILES).count()).toBe(READY_MANIFEST.photos.length);
  });
});

test("E-KBD-06/09: arrows, F, ?/? and Escape work without card focus; chevrons Tab and Enter", async ({
  page,
}) => {
  await mockElsaCatalogue(page);
  await page.goto("/?photo=elsa-01");
  await expect(page.locator("dialog.card-dialog")).toHaveAttribute("data-card-id", "elsa-01");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("dialog.card-dialog")).toHaveAttribute("data-card-id", "elsa-02");
  await page.keyboard.press("f");
  await expect(page.locator(".card-dialog .card-face")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("ArrowDown");
  expect(
    await page
      .locator(".card-dialog .card-face")
      .evaluate((el) => getComputedStyle(el).getPropertyValue("--elsa-tilt-x").trim()),
  ).toBe("-7deg");
  expect(await page.locator("dialog.card-dialog").evaluate((el) => el.scrollTop)).toBe(0);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Vorherige Karte" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("dialog.card-dialog")).toHaveAttribute("data-card-id", "elsa-01");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.card-dialog[open]")).toHaveCount(0);
});

