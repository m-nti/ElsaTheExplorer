import { expect, test } from "@playwright/test";
import { mockCatalogue } from "./support/manifest";
import { mockElsaCatalogue } from "./support/detail-catalogue";

/**
 * The pack's four ids, so the B5 binder renders the same cards the pack
 * collected. The default fixture manifest uses `fx-*` ids, which cannot show
 * the pack's collection state.
 */
const PACK_CATALOGUE = {
  generated: "2026-12-01T00:00:00.000Z",
  source: "photos",
  photos: [
    ["elsa-01", "Blickkontakt-Expertin"],
    ["elsa-02", "Deckenhöhlen-Späherin"],
    ["elsa-03", "Fensterbank-Strategin"],
    ["elsa-04", "Abfahrtsaal-Kundschafterin"],
  ].map(([id, name]) => ({
    id,
    name: { de: name, en: name },
    alt: { de: `Elsa, ${name}`, en: `Elsa, ${name}` },
    width: 540,
    height: 720,
    images: { tile: { webp: `/img/photo-unavailable.webp?v=${id}` } },
  })),
};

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
  await mockCatalogue(page, PACK_CATALOGUE);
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
    // Close in the page at the last settle, before the pull-back timer: the
    // phase is already pulling-back, and a slow engine cannot make the test
    // miss a short-lived attribute.
    document.addEventListener(
      "pack:reveal-complete",
      () => {
        document.querySelector<HTMLButtonElement>(".pack-dialog__close")?.click();
      },
      { once: true },
    );
  });
  await page.goto("/?pack=1");
  await expect(page.locator("dialog[open]")).toHaveCount(0, { timeout: 15_000 });
  // §12 has no pull-back-specific line. The region still holds card 4's settle
  // line; the summary is written only at pack:pullback-complete, which this
  // skip pre-empts, so no new line is expected.
  await expect(page.locator("#live-status")).toContainText("Karte 4 von 4:");
  const closed = await page.evaluate(() => (window as unknown as { __closed: unknown }).__closed);
  expect(closed).toEqual({ revealed: 4, skippedMidReveal: false });
});

test("two consecutive packs announce inside the modal and return focus to the trigger", async ({
  page,
}) => {
  await mockCatalogue(page);
  await page.addInitScript(() => {
    const live: { text: string; inDialog: boolean }[] = [];
    (window as unknown as { __live: typeof live }).__live = live;
    const attach = (): void => {
      const region = document.getElementById("live-status");
      if (region === null) {
        requestAnimationFrame(attach);
        return;
      }
      new MutationObserver(() => {
        const text = region.textContent?.trim() ?? "";
        if (text === "") return;
        live.push({ text, inDialog: region.closest("dialog[open]") !== null });
      }).observe(region, { childList: true, characterData: true, subtree: true });
    };
    attach();
  });

  await page.goto("/");
  await page.locator("#open-pack").click();
  await expect(page.locator("dialog[data-run='1']")).toBeVisible();
  await expect(page.locator(".pack-stage[data-phase='settled']")).toHaveCount(1, {
    timeout: 8_000,
  });

  // The same-task close + reopen: the footer closes run 1 and requests run 2
  // before the queued native close event has fired.
  await page.getByRole("button", { name: "Noch ein Pack" }).click();
  await expect(page.locator("dialog[data-run='2']")).toBeVisible();
  await expect(page.locator(".pack-stage[data-phase='settled']")).toHaveCount(1, {
    timeout: 8_000,
  });
  // E-FOC-09: the chain lands inside the reopened pack, never on the page.
  await expect(page.locator("dialog[data-run='2'] .pack-card").first()).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page.locator("#open-pack")).toBeFocused();

  const live = await page.evaluate(
    () => (window as unknown as { __live: { text: string; inDialog: boolean }[] }).__live,
  );
  const packLines = live.filter(
    (entry) => entry.text.startsWith("Karte") || entry.text.includes("Karten:"),
  );
  // Four per-card lines plus the summary per run.
  expect(packLines.length).toBeGreaterThanOrEqual(10);
  expect(packLines.every((entry) => entry.inDialog), JSON.stringify(packLines)).toBe(true);
  expect(packLines.filter((entry) => entry.text.includes("Karten:")).length).toBeGreaterThanOrEqual(
    2,
  );
});

test("E-KBD-02: P with a modifier does not request a pack", async ({ page }) => {
  await mockCatalogue(page);
  await page.addInitScript(() => {
    (window as unknown as { __pack: string[] }).__pack = [];
    window.addEventListener("pack:open-request", (event) => {
      (window as unknown as { __pack: string[] }).__pack.push(
        (event as CustomEvent<{ source: string }>).detail.source,
      );
    });
  });
  await page.goto("/");
  await expect(page.locator("#open-pack")).toBeEnabled();
  await page.locator("#open-pack").focus();
  await page.keyboard.press("Alt+p");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __pack: string[] }).__pack)).toEqual([]);
});

test("E-KBD-02: P is a no-op while any dialog is open", async ({ page }) => {
  await mockElsaCatalogue(page);
  await page.addInitScript(() => {
    (window as unknown as { __packRequests: unknown[] }).__packRequests = [];
    window.addEventListener("pack:open-request", (event) => {
      (window as unknown as { __packRequests: unknown[] }).__packRequests.push(
        (event as CustomEvent).detail,
      );
    });
  });
  await page.goto("/");
  const packRequests = () =>
    page.evaluate(() => (window as unknown as { __packRequests: unknown[] }).__packRequests);

  // Reset confirmation open: P must not stack a pack on top.
  await page.getByRole("button", { name: "Von vorn", exact: true }).click();
  await expect(page.locator("dialog.reset-sheet[open]")).toBeVisible();
  await page.keyboard.press("p");
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  expect(await packRequests()).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.reset-sheet[open]")).toHaveCount(0);

  // Pack open mid-reveal: P must not restart or stack another pack.
  await page.locator("#open-pack").click();
  await expect(page.locator("dialog.pack-dialog[open]")).toBeVisible();
  const before = await packRequests();
  await page.keyboard.press("p");
  expect(await packRequests()).toEqual(before);
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.pack-dialog[open]")).toHaveCount(0);

  // Detail dialog open: P stays a no-op.
  await page.goto("/?photo=elsa-01");
  await expect(page.locator("dialog.card-dialog[open]")).toBeVisible();
  const beforeDetail = await packRequests();
  await page.keyboard.press("p");
  expect(await packRequests()).toEqual(beforeDetail);
  await expect(page.locator("dialog[open]")).toHaveCount(1);
});

test("a settled pack card opens the reading room for that card over the pack", async ({
  page,
}) => {
  await mockElsaCatalogue(page);
  await page.goto("/");
  await page.locator("#open-pack").click();
  await expect(page.locator(".pack-stage[data-phase='settled']")).toHaveCount(1, {
    timeout: 8_000,
  });
  await page.locator('.pack-card[data-focus-id="elsa-02"]').click();
  const card = page.locator("dialog.card-dialog[open]");
  await expect(card).toHaveAttribute("data-card-id", "elsa-02");
  await expect(page.locator("dialog.pack-dialog[open]")).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        document.getElementById("live-status")?.closest(".card-dialog[open]") !== null,
    ),
  ).toBe(true);

  await page.keyboard.press("ArrowRight");
  await expect(card).toHaveAttribute("data-card-id", "elsa-03");
  await expect(page.locator("dialog.pack-dialog[open]")).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);
  await expect(page.locator("dialog.pack-dialog[open]")).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () => document.getElementById("live-status")?.closest(".pack-dialog[open]") !== null,
      ),
    )
    .toBe(true);
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.getAttribute("data-focus-id")))
    .toBe("elsa-02");

  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.id))
    .toBe("open-pack");
});

test("Noch ein Pack in the reading room over a pack starts a fresh pack run", async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as unknown as { __packRequests: unknown[] }).__packRequests = [];
    window.addEventListener("pack:open-request", (event) => {
      (window as unknown as { __packRequests: unknown[] }).__packRequests.push(
        (event as CustomEvent).detail,
      );
    });
  });
  await page.goto("/?pack=1");
  await expect(page.locator(".pack-stage[data-phase='settled']")).toHaveCount(1, {
    timeout: 8_000,
  });
  await page.locator('.pack-card[data-focus-id="elsa-03"]').click();
  const card = page.locator("dialog.card-dialog[open]");
  await expect(card).toHaveAttribute("data-card-id", "elsa-03");
  await expect(page.locator("dialog.pack-dialog[open]")).toBeVisible();
  await page.locator("#open-another").click();
  await expect(card).toHaveCount(0);
  await expect(page.locator("dialog.pack-dialog[open]")).toHaveAttribute("data-run", "2");
  expect(
    await page.evaluate(() => (window as unknown as { __packRequests: unknown[] }).__packRequests),
  ).toEqual([{ source: "lightbox" }]);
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
  // E-RM-05: the summary is the one announcement; no opening line replaces it.
  await expect(page.locator("#live-status")).not.toContainText("Das Pack geht auf");

  const moving = await page.evaluate(() =>
    [...document.querySelectorAll(".pack-card, .pack-stage__world")]
      .flatMap((node) => node.getAnimations().filter((animation) => animation.playState === "running"))
      .length,
  );
  expect(moving).toBe(0);
});

