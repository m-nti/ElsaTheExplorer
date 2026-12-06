import { expect, test, type Page } from "@playwright/test";

const VIEWPORTS = [
  { width: 320, height: 480 },
  { width: 390, height: 844 },
  { width: 768, height: 900 },
  { width: 1280, height: 900 },
  { width: 1920, height: 1080 },
] as const;

async function expectNoOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.scrollingElement!.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);

  const bands = await page.evaluate(() =>
    [...document.querySelectorAll(".pack-card .zone")].map((zone) => ({
      className: zone.className,
      over: zone.scrollHeight - zone.clientHeight,
    })),
  );
  for (const band of bands) expect(band.over, band.className).toBeLessThanOrEqual(1);
}

for (const viewport of VIEWPORTS) {
  test(`no horizontal overflow and no band overflow at ${viewport.width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.addInitScript(() => {
      (window as unknown as { __liveWrites: string[] }).__liveWrites = [];
    });
    await page.goto("/?pack=1");
    await expect(page.locator(".pack-stage[data-phase='settled']")).toHaveCount(1, {
      timeout: 8_000,
    });

    // The region is mounted with the app, so wait for it before observing; the
    // remaining assertion is the summary, which is written at the pull-back end.
    await page.waitForSelector("#live-status");
    await page.evaluate(() => {
      const region = document.getElementById("live-status")!;
      const writes = (window as unknown as { __liveWrites: string[] }).__liveWrites;
      writes.push(region.textContent ?? "");
      new MutationObserver(() => writes.push(region.textContent ?? "")).observe(region, {
        childList: true,
        characterData: true,
        subtree: true,
      });
    });

    await expectNoOverflow(page);

    if (viewport.width === 320) {
      const dialogScroll = await page.evaluate(() => {
        const dialog = document.querySelector("dialog[open]")!;
        return dialog.scrollHeight - dialog.clientHeight;
      });
      expect(dialogScroll).toBeLessThanOrEqual(1);

      // E-OVF-11: the last card's 2 px ring plus its 2 px offset stays inside
      // the clipped stage; the world carries an 8 px inset for exactly this.
      const ringFits = await page.evaluate(() => {
        const stage = document.querySelector(".pack-stage")!.getBoundingClientRect();
        const card = document.querySelectorAll(".pack-card")[3]!.getBoundingClientRect();
        return card.right + 4 <= stage.right + 1 && card.left - 4 >= stage.left - 1;
      });
      expect(ringFits).toBe(true);

      await expect(page.locator("#live-status")).toContainText("4 Karten:");
      const writes = await page.evaluate(
        () => (window as unknown as { __liveWrites: string[] }).__liveWrites,
      );
      expect(writes.join(" | ")).toContain("4 Karten:");
    }
  });
}

test("no overflow at 320 px in the reduced-motion final frame", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 320, height: 480 });
  await page.goto("/?pack=1");
  await expect(page.locator(".pack-stage[data-phase='settled']")).toHaveCount(1);
  await expectNoOverflow(page);

  const moving = await page.evaluate(
    () =>
      [...document.querySelectorAll(".pack-card, .pack-stage__world")]
        .flatMap((node) =>
          node.getAnimations().filter((animation) => animation.playState === "running"),
        ).length,
  );
  expect(moving).toBe(0);
});
