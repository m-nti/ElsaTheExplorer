/**
 * Accessibility audit — `docs/test-plan.md` §6.10 (#24).
 *
 * Axe runs on Chromium only; the gate script pins the project. The scan runs
 * with reduced motion so the foil's infinite glint and layer opacities cannot
 * change computed colours between runs.
 *
 * Shipped rows: E-AXE-01 (stage, **DE only** — the language switch does not ship,
 * #16), E-AXE-03 (card dialog), E-AXE-04 (reset dialog), E-AXE-06 (contrast rule
 * ran), E-AXE-07 (target size), E-AXE-08 (focus not obscured). Pack and error
 * surfaces are blocked; see `tests/e2e/README.md`.
 *
 * Scope note: the tag set is `wcag2a wcag2aa wcag21a wcag21aa wcag22aa`
 * (`support/a11y.ts`). Best-practice rules such as `heading-order` are
 * deliberately outside a WCAG-tagged audit, so E-AXE-09 is not claimed.
 */
import { expect, test, type Page } from "@playwright/test";
import {
  analyzeA11y,
  blockingViolations,
  describeViolations,
  focusAppearance,
  isChromium,
  SKIP_NON_CHROMIUM_AXE,
  targetSizes,
} from "./support/a11y";
import {
  cardDialog,
  resetDialog,
  resetTrigger,
  seedCollection,
  settleFiniteAnimations,
} from "./support/app";
import { mockCatalogue } from "./support/manifest";
import { mockElsaCatalogue } from "./support/detail-catalogue";

async function expectFocusInsideViewport(page: Page): Promise<void> {
  const geometry = await page.evaluate(() => {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement)) return null;
    const rect = active.getBoundingClientRect();
    return {
      label: (active.getAttribute("aria-label") ?? active.textContent ?? "").trim().slice(0, 50),
      left: rect.left,
      top: rect.top,
      right: rect.right,
      bottom: rect.bottom,
      width: window.innerWidth,
      height: window.innerHeight,
    };
  });
  expect(geometry, "a focus stop has no rendered box").not.toBeNull();
  if (geometry === null) return;
  expect(geometry.left, `${geometry.label}: left`).toBeGreaterThanOrEqual(-1);
  expect(geometry.top, `${geometry.label}: top`).toBeGreaterThanOrEqual(-1);
  expect(geometry.right, `${geometry.label}: right`).toBeLessThanOrEqual(geometry.width + 1);
  expect(geometry.bottom, `${geometry.label}: bottom`).toBeLessThanOrEqual(geometry.height + 1);
}

test.beforeEach(async ({ page }) => {
  await mockCatalogue(page);
});
test.describe("axe", () => {
  test.use({ reducedMotion: "reduce" });
  test.skip(({ browserName }) => !isChromium(browserName), SKIP_NON_CHROMIUM_AXE);

  test("E-AXE-01 (DE)/06: the stage has no blocking violation and contrast was measured", async ({
    page,
  }) => {
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);

    const report = await analyzeA11y(page);
    expect(describeViolations(blockingViolations(report.violations))).toEqual([]);
    expect(
      report.passes.some((pass) => pass.id === "color-contrast"),
      "axe must actually evaluate colour contrast",
    ).toBe(true);
  });

  test("E-AXE-03: the card dialog has no blocking violation", async ({ page }) => {
    await mockCatalogue(page);
    await page.goto("/");
    await page.locator("#katalog .tile").first().click();
    await expect(cardDialog(page)).toBeVisible();
    await settleFiniteAnimations(page);

    const report = await analyzeA11y(page);
    expect(describeViolations(blockingViolations(report.violations))).toEqual([]);
  });

  test("E-AXE-03: the flipped exhibit has no blocking violation", async ({ page }) => {
    await mockElsaCatalogue(page);
    await page.goto("/?photo=elsa-01");
    await page.locator(".card-dialog .card-face").click();
    await expect(page.locator(".card-dialog .card-face")).toHaveAttribute("aria-pressed", "true");
    await settleFiniteAnimations(page);
    const report = await analyzeA11y(page);
    expect(describeViolations(blockingViolations(report.violations))).toEqual([]);
  });

  test("E-AXE-04: the reset dialog has no blocking violation", async ({ page }) => {
    await page.goto("/");
    await resetTrigger(page).click();
    await expect(resetDialog(page)).toBeVisible();
    await settleFiniteAnimations(page);

    const report = await analyzeA11y(page);
    expect(describeViolations(blockingViolations(report.violations))).toEqual([]);
  });

  test("E-AXE-02: the pack surface has no blocking violation mid-reveal and settled", async ({
    page,
  }) => {
    // The desktop audit; the compressed 2 × 2's clipping is covered by
    // pack-overflow. Axe's visible-text pixel scan would otherwise treat the
    // stage-clipped lower row as a partial label.
    await page.setViewportSize({ width: 1280, height: 720 });
    // This describe runs the suite in reduced motion; the pack's mid-reveal
    // state only exists at no-preference, so opt this page out before loading.
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/?pack=1");
    await expect(page.locator("dialog[open]")).toBeVisible();

    const midReveal = await analyzeA11y(page);
    expect(describeViolations(blockingViolations(midReveal.violations))).toEqual([]);

    await expect(page.locator(".pack-stage[data-phase='settled']")).toHaveCount(1, {
      timeout: 8_000,
    });
    const settled = await analyzeA11y(page);
    expect(describeViolations(blockingViolations(settled.violations))).toEqual([]);
  });

  test("E-AXE-07/08: targets meet 44 px and focus is never obscured", async ({ page }) => {
    await mockCatalogue(page);
    await page.goto("/");

    for (const target of await targetSizes(page)) {
      expect(target.width, `${target.label}: width`).toBeGreaterThanOrEqual(44);
      expect(target.height, `${target.label}: height`).toBeGreaterThanOrEqual(44);
    }

    for (let stop = 0; stop < 10; stop += 1) {
      await page.keyboard.press("Tab");
      expect(await focusAppearance(page), `stop ${String(stop)} must paint a ring`).not.toBeNull();
      await expectFocusInsideViewport(page);
    }

    await page.locator("#katalog .tile").first().click();
    await expect(cardDialog(page)).toBeVisible();
    await settleFiniteAnimations(page);
    for (const target of await cardDialog(page).getByRole("button").evaluateAll((buttons) =>
      buttons.map((button) => {
        const rect = button.getBoundingClientRect();
        return { label: button.getAttribute("aria-label") ?? "", width: rect.width, height: rect.height };
      }),
    )) {
      expect(target.width, `${target.label}: width`).toBeGreaterThanOrEqual(44);
      expect(target.height, `${target.label}: height`).toBeGreaterThanOrEqual(44);
    }

    await page.keyboard.press("Escape");
    await expect(cardDialog(page)).toHaveCount(0);

    await resetTrigger(page).click();
    await expect(resetDialog(page)).toBeVisible();
    await settleFiniteAnimations(page);
    for (const target of await resetDialog(page).getByRole("button").evaluateAll((buttons) =>
      buttons.map((button) => {
        const rect = button.getBoundingClientRect();
        return { label: button.textContent?.trim() ?? "", width: rect.width, height: rect.height };
      }),
    )) {
      expect(target.width, `${target.label}: width`).toBeGreaterThanOrEqual(44);
      expect(target.height, `${target.label}: height`).toBeGreaterThanOrEqual(44);
    }
  });

  test("E-AXE-14: the collection (binder), DE only, has no blocking violation in either view", async ({
    page,
  }) => {
    // elsa-01 collected → the "In der Sammlung" badge, and portrait-room (its only
    // member) complete → the gilt frame + set.complete.note. elsa-04 arrives as new
    // → the NEU chip. Seen and settled on a real surface, not the 0-of-4 default.
    await seedCollection(
      page,
      { "lucky-elsa.seen.v2": '{"v":2,"data":["elsa-01"]}' },
      "/?binder=fixture&new=elsa-04",
    );
    await page.evaluate(() => document.fonts.ready);
    await settleFiniteAnimations(page);

    // The default view: the collected tile's badge and gilt rim, the NEU chip, and
    // the unseen tiles' dashed state.
    await expect(page.locator('[data-focus-id="elsa-01"] .tile__badge')).toHaveText(
      "In der Sammlung",
    );
    await expect(page.locator('[data-focus-id="elsa-04"] .tile__new')).toHaveText("NEU");
    const flat = await analyzeA11y(page);
    expect(describeViolations(blockingViolations(flat.violations))).toEqual([]);
    expect(flat.passes.some((pass) => pass.id === "color-contrast")).toBe(true);

    // The rooms view: row headers, progress lines, the completed room's frame and note.
    await page.getByRole("button", { name: "Nach Räumen", exact: true }).click();
    await settleFiniteAnimations(page);
    const portrait = page.locator("section.shelf", { hasText: "Der Porträtsaal" });
    await expect(portrait.locator(".tile--gilt")).toHaveCount(1);
    await expect(
      page.locator("section.shelf", { hasText: "Der Ruhesaal" }).locator(".tile--gilt"),
    ).toHaveCount(0);
    const rooms = await analyzeA11y(page);
    expect(describeViolations(blockingViolations(rooms.violations))).toEqual([]);
    expect(rooms.passes.some((pass) => pass.id === "color-contrast")).toBe(true);
  });
});
