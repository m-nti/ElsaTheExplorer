/**
 * Reduced motion — shipped subset of `docs/test-plan.md` §6.3 (#24).
 *
 * Shipped rows: E-RM-02 (no sachet/confetti/stagger exists; the card's foil
 * layers and the dialog open are the motion this build has), E-RM-03 (static
 * foil), E-RM-05 (announcements still fire), E-RM-08 (content parity), E-RM-09
 * (runtime preference change). Flip, progress fill and sound state are blocked
 * with the detail/collection surfaces; see `tests/e2e/README.md`.
 */
import { expect, test, type Page } from "@playwright/test";
import {
  CARD_DIALOG,
  cardDialog,
  resetDialog,
  resetTrigger,
} from "./support/app";
import { mockCatalogue, READY_MANIFEST } from "./support/manifest";
import { mockElsaCatalogue } from "./support/detail-catalogue";

const runningAnimations = (page: Page) =>
  page.evaluate(() =>
    document.getAnimations().filter((animation) => animation.playState === "running").length,
  );

const glintAnimationName = (page: Page) =>
  page.locator(".glint").first().evaluate((element) => getComputedStyle(element).animationName);

test.beforeEach(async ({ page }) => {
  await mockCatalogue(page);
});
test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("E-RM-02/E-RM-03: no running animation and static foil on the card and dialog", async ({
    page,
  }) => {
    await page.goto("/");
    expect(await runningAnimations(page)).toBe(0);

    await page.locator(`[data-focus-id="fx-01"]`).focus();
    await page.keyboard.press("Enter");
    await expect(cardDialog(page)).toBeVisible();

    expect(await runningAnimations(page)).toBe(0);
    await expect(cardDialog(page).locator(".glint")).toHaveCSS("animation-name", "none");
    await expect(cardDialog(page).locator(".glint")).toHaveCSS("opacity", "0");

    // E-RM-03: the five foil layers are present and static — the reduced-motion
    // contract is "no animation", not "no foil" (main's five-layer rename).
    for (const layer of ["foil-rim", "foil-chip", "foil-photo", "foil-etch", "foil-glitter"]) {
      await expect(cardDialog(page).locator(`.${layer}`), layer).toHaveCount(1);
    }
    for (const dressing of [".card-dialog__halo", ".card-dialog__ground-shadow"]) {
      await expect(cardDialog(page).locator(dressing), dressing).toHaveCount(1);
      expect(await cardDialog(page).locator(dressing).evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
    }
    expect(
      await cardDialog(page)
        .locator(".card-face")
        .evaluate((element) => element.getAnimations({ subtree: true }).length),
      "no animation may run inside the card under reduced motion",
    ).toBe(0);

    await page.keyboard.press("Escape");
    await expect(cardDialog(page)).toHaveCount(0);
  });

  test("E-RM-06: the flip is an instant swap and no face blends", async ({ page }) => {
    await mockElsaCatalogue(page);
    await page.goto("/?photo=elsa-01");
    await page.locator(".card-dialog .card-face").click();
    await expect(page.locator(".card-dialog .card-face")).toHaveAttribute("aria-pressed", "true");
    expect(
      await page
        .locator(".card-dialog .card-face")
        .evaluate((element) => element.getAnimations({ subtree: true }).length),
    ).toBe(0);
  });

  test("E-RM-05: the reset announcement still fires", async ({ page }) => {
    await page.goto("/");
    await resetTrigger(page).click();
    await expect(resetDialog(page)).toBeVisible();
    await page.getByRole("button", { name: "Alles löschen", exact: true }).click();
    await expect(resetDialog(page)).toBeHidden();
    await expect(page.locator("#live-status")).toHaveText(
      "Von vorn. Alle Karten können wieder kommen.",
    );
  });

  test("E-BRW-11: arrow keys never scroll the page behind the card dialog", async ({ page }) => {
    await mockElsaCatalogue(page);
    await page.setViewportSize({ width: 800, height: 500 });
    await page.goto("/?photo=elsa-01");
    await expect(cardDialog(page)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollHeight > innerHeight)).toBe(
      true,
    );
    await page.evaluate(() => {
      window.scrollTo(0, 0);
      (window as unknown as { __prevented: boolean[] }).__prevented = [];
      window.addEventListener("keydown", (event) => {
        if (event.key === "ArrowDown") {
          (window as unknown as { __prevented: boolean[] }).__prevented.push(event.defaultPrevented);
        }
      });
    });
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    expect(
      await page.evaluate(() => (window as unknown as { __prevented: boolean[] }).__prevented),
    ).toEqual([true, true]);
    expect(
      await page
        .locator(".card-dialog .card-face")
        .evaluate((el) => getComputedStyle(el).getPropertyValue("--elsa-tilt-x").trim()),
    ).toBe("0deg");
  });

  test("E-RM-09: a runtime preference change is picked up live", async ({ page }) => {
    await page.goto("/");
    await page.locator(`[data-focus-id="fx-01"]`).focus();
    await page.keyboard.press("Enter");
    await expect(cardDialog(page)).toBeVisible();
    await expect.poll(() => glintAnimationName(page)).toBe("none");

    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect.poll(() => glintAnimationName(page)).not.toBe("none");

    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect.poll(() => glintAnimationName(page)).toBe("none");
    expect(await runningAnimations(page)).toBe(0);
  });
});

test.describe("reduced-motion content parity", () => {
  test("E-RM-08: the same names, ids and rarities as full motion", async ({ browser }) => {
    const baseURL = test.info().project.use.baseURL as string;

    const read = async (reducedMotion: "reduce" | "no-preference") => {
      const context = await browser.newContext({
        baseURL,
        reducedMotion,
        locale: "de-DE",
        timezoneId: "Europe/Berlin",
        colorScheme: "dark",
      });
      const page = await context.newPage();
      await mockCatalogue(page);
      await page.goto("/");
      const names = await page.locator(".tile__name").allInnerTexts();
      const ids = await page.locator("#katalog .tile").evaluateAll((tiles) =>
        tiles.map((tile) => tile.getAttribute("data-focus-id")),
      );
      await page.locator('[data-focus-id="fx-01"]').click();
      await expect(page.locator(CARD_DIALOG)).toBeVisible();
      const dialogName = await page
        .locator(CARD_DIALOG)
        .evaluate((dialog) => {
          const labelledBy = dialog.getAttribute("aria-labelledby");
          return labelledBy ? (document.getElementById(labelledBy)?.textContent ?? "") : "";
        });
      const rarity = await page.locator(`${CARD_DIALOG} .card-face`).getAttribute("data-rarity");
      await context.close();
      return { names, ids, dialogName, rarity };
    };

    expect(await read("reduce")).toEqual(await read("no-preference"));
    expect((await read("reduce")).ids).toEqual(READY_MANIFEST.photos.map((photo) => photo.id));
  });
});
