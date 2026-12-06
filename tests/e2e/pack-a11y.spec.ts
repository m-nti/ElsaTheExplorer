import { expect, test } from "@playwright/test";
import { mockCatalogue } from "./support/manifest";

test("the live region follows the open pack and returns home on close", async ({ page }) => {
  await page.goto("/?pack=1");
  await expect(page.locator("dialog[open]")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.getElementById("live-status")?.closest("dialog[open]") !== null,
    ),
  ).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.getElementById("live-status")?.closest("dialog[open]") === null,
    ),
  ).toBe(true);
});

test("Escape after two lands collects two and returns to the opener", async ({ page }) => {
  await mockCatalogue(page);
  await page.addInitScript(() => {
    (window as unknown as { __closed: unknown }).__closed = null;
    document.addEventListener("pack:closed", (event) => {
      (window as unknown as { __closed: unknown }).__closed = (event as CustomEvent).detail;
    });
  });
  await page.goto("/");
  await page.locator("#open-pack").click();
  await expect(page.locator(".pack-stage[data-revealed='2']")).toHaveCount(1, { timeout: 6_000 });
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);

  const closed = await page.evaluate(() => (window as unknown as { __closed: unknown }).__closed);
  expect(closed).toEqual({ revealed: 2, skippedMidReveal: true });
  await expect(page.locator("#live-status")).toContainText("2 von 4 Karten gesammelt.");
  await expect(page.locator("#open-pack")).toBeFocused();
  // PACK_FIXTURE order: elsa-02 and elsa-03 landed; elsa-04 and elsa-01 did not.
  await expect(page.locator('.tile[data-focus-id="elsa-03"] .tile__state')).toHaveText(
    "gesammelt",
  );
  await expect(page.locator('.tile[data-focus-id="elsa-01"] .tile__state')).toHaveText(
    "noch nicht gesammelt",
  );
});

test("a backdrop click is ignored mid-reveal and closes only after the settle", async ({
  page,
}) => {
  await page.goto("/?pack=1");
  await expect(page.locator("dialog[open]")).toBeVisible();
  await page.mouse.click(2, 2);
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await expect(page.locator(".pack-stage[data-phase='settled']")).toHaveCount(1, {
    timeout: 8_000,
  });
  await page.mouse.click(2, 2);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("a skip during the pull-back collects all four", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __closed: unknown }).__closed = null;
    document.addEventListener("pack:closed", (event) => {
      (window as unknown as { __closed: unknown }).__closed = (event as CustomEvent).detail;
    });
  });
  await page.goto("/?pack=1");
  await expect(page.locator(".pack-stage[data-phase='pulling-back']")).toHaveCount(1, {
    timeout: 8_000,
  });
  await page.keyboard.press("Escape");
  // §12 has no pull-back-specific line. The region still holds card 4's settle
  // line; the summary is written only at pack:pullback-complete, which this
  // skip pre-empts, so no new line is expected.
  await expect(page.locator("#live-status")).toContainText("Karte 4 von 4:");
  const closed = await page.evaluate(() => (window as unknown as { __closed: unknown }).__closed);
  expect(closed).toEqual({ revealed: 4, skippedMidReveal: false });
});

test("reduced motion is the composed final frame, not a stripped leftover", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?pack=1");
  await expect(page.locator(".pack-stage[data-phase='settled']")).toHaveCount(1);
  await expect(page.locator(".pack-card")).toHaveCount(4);
  await expect(page.locator(".pack-stage")).not.toHaveAttribute("inert", "");
  await expect(page.locator(".pack-stage__count")).toHaveText("4 von 4");
  await expect(page.locator(".pack-card").first()).toBeFocused();
  await expect(page.locator("#live-status")).toContainText("4 Karten:");

  const moving = await page.evaluate(() =>
    [...document.querySelectorAll(".pack-card, .pack-stage__world")]
      .flatMap((node) => node.getAnimations().filter((animation) => animation.playState === "running"))
      .length,
  );
  expect(moving).toBe(0);
});

