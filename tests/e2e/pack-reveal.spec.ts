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

  // Behaviour, not a source grep: a real button with an accessible name that
  // carries both the action and the visible plate.
  const first = page.locator(".pack-card").first();
  expect(await first.evaluate((element) => element.tagName)).toBe("BUTTON");
  await expect(first).toHaveAccessibleName(/Karte 1 öffnen/);
  await expect(first).toHaveAccessibleName(/Deckenhöhlen-Späherin/);

  // The fixture deep link does not claim a catalogue: it stays in loading, not
  // a fake "0 von 4".
  await expect(page.locator("#catalogue-label")).toHaveText("Karten werden gesucht");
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
    // Rendered geometry at the card's own settle frame: the camera arrival has
    // snapped the world to the solved frame and the card's entrance is finished,
    // so the photo band's centre sits on 50 % / 42 %. A hand-tuned tx/ty
    // measured 4.5 px here; the solved camera is exact.
    expect(Math.abs(beat.dx), `card ${beat.index} dx`).toBeLessThanOrEqual(1);
    expect(Math.abs(beat.dy), `card ${beat.index} dy`).toBeLessThanOrEqual(1);
  }
});

test("pulls back inside the budget and lands focus on card 1", async ({ page }) => {
  await page.addInitScript(() => {
    (
      window as unknown as {
        __clock: { landedAt: number | null; completeAt: number | null; complete: unknown };
      }
    ).__clock = { landedAt: null, completeAt: null, complete: null };
    document.addEventListener("pack:card-landed", (event) => {
      const detail = (event as CustomEvent).detail as { index: number; settledAt: number };
      if (detail.index === 0) {
        (
          window as unknown as { __clock: { landedAt: number | null } }
        ).__clock.landedAt = detail.settledAt;
      }
    });
    document.addEventListener("pack:pullback-complete", (event) => {
      const clock = (
        window as unknown as { __clock: { completeAt: number | null; complete: unknown } }
      ).__clock;
      clock.completeAt = performance.now();
      clock.complete = (event as CustomEvent).detail;
    });
  });
  await page.goto("/?pack=1");
  await expect(page.locator(".pack-stage[data-phase='settled']")).toHaveCount(1, {
    timeout: 8_000,
  });

  // The gate is 3,200 ms from the frame the first card becomes visible. The
  // composed clock leaves 53 ms of headroom (3,200 - 3,147); the measured
  // window is asserted, never the budget itself.
  const clock = await page.evaluate(
    () =>
      (
        window as unknown as {
          __clock: { landedAt: number; completeAt: number; complete: unknown };
        }
      ).__clock,
  );
  const revealStart = Number(
    await page.locator(".pack-stage").getAttribute("data-reveal-start"),
  );
  expect(revealStart).toBeGreaterThan(0);
  expect(clock.completeAt - revealStart).toBeLessThanOrEqual(3_200);
  expect(clock.complete).toEqual({ focus: null });

  await expect(page.locator(".pack-stage")).not.toHaveAttribute("inert", "");
  await expect(page.locator(".pack-card").first()).toBeFocused();
  await expect(page.locator(".pack-card").first()).toHaveAttribute("tabindex", "0");
  await expect(page.locator(".pack-stage__count")).toHaveText("4 von 4");
  await expect(page.locator("#live-status")).toContainText("4 Karten:");
});

test("ArrowRight wraps inside the 2 × 2 row", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?pack=1");
  await expect(page.locator(".pack-stage[data-phase='settled']")).toHaveCount(1, {
    timeout: 8_000,
  });

  // PACK_FIXTURE order: card 1 is elsa-02, card 2 is elsa-03.
  await expect(page.locator(".pack-card").first()).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator('[data-focus-id="elsa-03"]')).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator('[data-focus-id="elsa-02"]')).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator('[data-focus-id="elsa-04"]')).toBeFocused();
});

