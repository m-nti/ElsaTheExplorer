import { expect, test, type Page } from "@playwright/test";

interface Beat {
  readonly index: number;
  readonly rarity: string;
  readonly settledAt: number;
  /** Cards whose centre sat inside the stage at the settle frame. */
  readonly inside: number;
  /** Photo-window centre offset from the 50 % / 42 % anchor, in px. */
  readonly dx: number;
  readonly dy: number;
}

/** Capture each card's settle frame before the DOM advances (condition-based). */
async function captureBeats(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const beats: {
      index: number;
      rarity: string;
      settledAt: number;
      inside: number;
      dx: number;
      dy: number;
    }[] = [];
    (window as unknown as { __beats: typeof beats }).__beats = beats;
    document.addEventListener("pack:card-landed", (event) => {
      const detail = (event as CustomEvent).detail as {
        index: number;
        rarity: string;
        settledAt: number;
      };
      const stage = document.querySelector(".pack-stage")!.getBoundingClientRect();
      const cards = [...document.querySelectorAll(".pack-card")];
      const inside = cards.filter((card) => {
        const box = card.getBoundingClientRect();
        const cx = box.left + box.width / 2;
        const cy = box.top + box.height / 2;
        return cx >= stage.left && cx <= stage.right && cy >= stage.top && cy <= stage.bottom;
      }).length;
      const zones = document.querySelectorAll(".pack-card .photo-zone");
      const zone = zones[detail.index]!.getBoundingClientRect();
      beats.push({
        ...detail,
        inside,
        dx: zone.left + zone.width / 2 - (stage.left + stage.width * 0.5),
        dy: zone.top + zone.height / 2 - (stage.top + stage.height * 0.42),
      });
    });
  });
}

function beats(page: Page): Promise<readonly Beat[]> {
  return page.evaluate(
    () => (window as unknown as { __beats: readonly Beat[] }).__beats,
  );
}

async function expectFourBeats(page: Page): Promise<readonly Beat[]> {
  await expect.poll(async () => (await beats(page)).length, { timeout: 8_000 }).toBe(4);
  return beats(page);
}

test("opens the pack shell with four cards and an inert stage", async ({ page }) => {
  await page.goto("/?pack=1");
  await expect(page.locator("dialog[open]")).toBeVisible();
  await expect(page.locator(".pack-card")).toHaveCount(4);
  await expect(page.locator(".pack-stage")).toHaveAttribute("inert", "");
  await expect(page.locator(".pack-stage__count")).toHaveText("1 von 4");
  await expect(page.getByRole("button", { name: "Pack schließen" })).toBeVisible();
});

test("keeps exactly one card's centre inside the stage at every settle", async ({ page }) => {
  // The one-plate framing is the mobile 2 × 2 composition (pack-opening §5.1);
  // the desktop row deliberately shows the set's neighbours at the edges.
  await page.setViewportSize({ width: 390, height: 844 });
  await captureBeats(page);
  await page.goto("/?pack=1");
  await expect(page.locator("dialog[open]")).toBeVisible();

  const measured = await expectFourBeats(page);
  expect(measured.map((beat) => beat.index)).toEqual([0, 1, 2, 3]);
  // PACK_FIXTURE order: elsa-02 rare, elsa-03 common, elsa-04 rare, elsa-01 holo.
  expect(measured.map((beat) => beat.rarity)).toEqual(["rare", "common", "rare", "holo"]);
  expect(measured.map((beat) => beat.inside)).toEqual([1, 1, 1, 1]);
  const times = measured.map((beat) => beat.settledAt);
  expect(times).toEqual([...times].sort((a, b) => a - b));
});

test("puts the photo-window centre on the stage anchor at every settle", async ({ page }) => {
  await captureBeats(page);
  await page.goto("/?pack=1");
  await expect(page.locator(".pack-stage[data-focus='0']")).toHaveCount(1);

  const measured = await expectFourBeats(page);
  for (const beat of measured) {
    // Rendered geometry at the card's own settle frame: the photo band is the
    // camera target, so its centre sits on 50 % / 42 %. A hand-tuned tx/ty
    // measured 4.5 px here; the solved camera lands within a pixel.
    expect(Math.abs(beat.dx), `card ${beat.index} dx`).toBeLessThanOrEqual(1);
    expect(Math.abs(beat.dy), `card ${beat.index} dy`).toBeLessThanOrEqual(1);
  }
});
