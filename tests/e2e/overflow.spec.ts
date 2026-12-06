/**
 * Overflow matrix — `docs/test-plan.md` §6.7 (#24).
 *
 * Uses the shipped strings; the `max-strings.json` manifest fixture belongs to
 * the manifest layer, so **E-OVF-06 is not claimed here** (recorded as blocked in
 * `tests/e2e/README.md`). The long-name row is exercised with the 40-character
 * unbroken string the plan names, injected into the rendered name plates.
 */
import { expect, test, type Page } from "@playwright/test";
import {
  cardDialog,
  CARD_DIALOG,
  resetDialog,
  resetTrigger,
  settleFiniteAnimations,
} from "./support/app";
import { mockCatalogue } from "./support/manifest";

const VIEWPORTS = [
  { width: 320, height: 568, row: "E-OVF-01 portrait 320" },
  { width: 360, height: 640, row: "E-OVF-01 portrait 360" },
  { width: 390, height: 844, row: "E-OVF-01 portrait 390" },
  { width: 414, height: 896, row: "E-OVF-01 portrait 414" },
  { width: 568, height: 320, row: "E-OVF-02 landscape 568x320" },
  { width: 844, height: 390, row: "E-OVF-02 landscape 844x390" },
  { width: 1280, height: 720, row: "E-OVF-03 short laptop 1280x720" },
  { width: 1366, height: 768, row: "E-OVF-03 short laptop 1366x768" },
  { width: 1024, height: 768, row: "E-OVF-04 4:3" },
  { width: 1920, height: 1080, row: "E-OVF-04 16:9" },
  { width: 2560, height: 1080, row: "E-OVF-04 21:9" },
  // 200 % zoom at 1280 wide, as the row defines it: half the CSS viewport at DPR 2,
  // not a plain 640x360 window (which is a small landscape viewport, not a zoom).
  { width: 640, height: 360, dpr: 2, row: "E-OVF-05 200% (640 CSS x DPR 2)" },
] as const;

async function expectDocumentFits(page: Page): Promise<void> {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.scrollingElement?.scrollWidth ?? 0,
    innerWidth: window.innerWidth,
  }));
  expect(metrics.scrollWidth, `document width ${metrics.scrollWidth} > ${metrics.innerWidth}`).toBeLessThanOrEqual(
    metrics.innerWidth + 1,
  );
}

async function expectNothingOffCanvas(page: Page): Promise<void> {
  const offenders = await page.evaluate(() =>
    [...document.querySelectorAll("body *")]
      .filter((element): element is HTMLElement => element instanceof HTMLElement)
      .filter((element) => element.closest('[aria-hidden="true"]') === null)
      .filter((element) => {
        const style = getComputedStyle(element);
        if (style.visibility === "hidden" || style.display === "none") return false;
        const rect = element.getBoundingClientRect();
        return (
          rect.width > 0 &&
          rect.height > 0 &&
          (rect.left < -1 || rect.right > window.innerWidth + 1)
        );
      })
      .map((element) => `${element.tagName}.${element.className}`.trim().slice(0, 80)),
  );
  expect(offenders, "elements outside the viewport").toEqual([]);
}

async function expectInsideViewport(page: Page, selector: string): Promise<void> {
  const box = await page.locator(selector).boundingBox();
  expect(box, `${selector} has no box`).not.toBeNull();
  if (box === null) return;
  const viewport = page.viewportSize();
  expect(viewport).not.toBeNull();
  if (viewport === null) return;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1);
}

test.beforeEach(async ({ page }) => {
  await mockCatalogue(page);
});
test.describe("overflow matrix", () => {
  for (const viewport of VIEWPORTS) {
    test.describe(viewport.row, () => {
      test.use({
        viewport: { width: viewport.width, height: viewport.height },
        deviceScaleFactor: "dpr" in viewport ? viewport.dpr : 1,
      });

      test("E-OVF-01/02/03/04/07/08: no horizontal overflow, card dialog inside, zones clipped", async ({
        page,
      }) => {
        await page.goto("/");
        await expectDocumentFits(page);
        await expectNothingOffCanvas(page);

        await page.locator('[data-focus-id="elsa-01"]').click();
        await expect(cardDialog(page)).toBeVisible();
        await settleFiniteAnimations(page);
        await expectDocumentFits(page);
        await expectNothingOffCanvas(page);

        await expectInsideViewport(page, `${CARD_DIALOG} .card-dialog__close`);
        const close = await page.locator(`${CARD_DIALOG} .card-dialog__close`).boundingBox();
        expect(close).not.toBeNull();
        if (close !== null) {
          expect(close.width, "close target width").toBeGreaterThanOrEqual(44);
          expect(close.height, "close target height").toBeGreaterThanOrEqual(44);
        }

        const zoneOverflows = await page.locator(`${CARD_DIALOG} .zone`).evaluateAll((zones) =>
          zones
            .filter(
              (zone) =>
                zone.scrollHeight > zone.clientHeight + 1 ||
                zone.scrollWidth > zone.clientWidth + 1,
            )
            .map((zone) => `${zone.className}: ${zone.scrollWidth}x${zone.scrollHeight}`),
        );
        expect(zoneOverflows, "a card zone scrolls").toEqual([]);

        await page.keyboard.press("Escape");
        await expect(cardDialog(page)).toHaveCount(0);

        await resetTrigger(page).click();
        await expect(resetDialog(page)).toBeVisible();
        await settleFiniteAnimations(page);
        await expectDocumentFits(page);
        await expectNothingOffCanvas(page);
        await expectInsideViewport(page, 'dialog[open] .reset-cancel');
        await expectInsideViewport(page, 'dialog[open] .reset-confirm');

        const resetButtons = await page
          .locator("dialog[open] button")
          .evaluateAll((buttons) =>
            buttons.map((button) => {
              const rect = button.getBoundingClientRect();
              return { label: button.textContent?.trim() ?? "", width: rect.width, height: rect.height };
            }),
          );
        for (const button of resetButtons) {
          expect(button.width, `${button.label} width`).toBeGreaterThanOrEqual(44);
          expect(button.height, `${button.label} height`).toBeGreaterThanOrEqual(44);
        }
      });
    });
  }
});

test.describe("overflow matrix — long unbroken name", () => {
  test.use({ viewport: { width: 320, height: 568 } });

  test("E-OVF-09: a 40-character unbroken name stays inside its plate", async ({ page }) => {
    await page.goto("/");
    const before = await page.locator("#katalog .tile").first().boundingBox();
    expect(before).not.toBeNull();

    await page.evaluate(() => {
      const longName = "A".repeat(40);
      for (const node of document.querySelectorAll(".tile__name")) {
        node.textContent = longName;
      }
    });
    await expectDocumentFits(page);

    const after = await page.locator("#katalog .tile").first().boundingBox();
    expect(after).not.toBeNull();
    if (before !== null && after !== null) {
      expect(after.width).toBe(before.width);
      expect(after.height).toBe(before.height);
    }
  });
});

test.describe("overflow matrix — cumulative layout shift", () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });

  test("E-OVF-12: a cold load shifts nothing", async ({ page, browserName }) => {
    test.skip(
      browserName !== "chromium",
      "Layout Instability API is Chromium-only; lcp.spec.ts carries the metric claim for the other engines",
    );

    await page.addInitScript(() => {
      (window as unknown as { __shift: number }).__shift = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const shift = entry as PerformanceEntry & { value: number; hadRecentInput: boolean };
          if (shift.hadRecentInput) continue;
          (window as unknown as { __shift: number }).__shift += shift.value;
        }
      }).observe({ type: "layout-shift", buffered: true });
    });

    await page.goto("/", { waitUntil: "load" });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    });

    expect(await page.evaluate(() => (window as unknown as { __shift: number }).__shift)).toBe(0);
  });
});
