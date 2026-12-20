/**
 * The reading room's shell and entry points (#17).
 *
 * Task 8 covers the deep link and the store wiring; later tasks add chevrons,
 * actions, the flip and the media proof to this file.
 */
import { expect, test } from "@playwright/test";
import { mockElsaCatalogue } from "./support/detail-catalogue";

test.beforeEach(async ({ page }) => {
  await mockElsaCatalogue(page);
});

test("E-FOC-08/E-JRN-13: a deep link opens, and closing returns to the CTA", async ({ page }) => {
  await page.goto("/?photo=elsa-03");
  await expect(page.locator("dialog.card-dialog[open]")).toHaveAttribute(
    "data-card-id",
    "elsa-03",
  );
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.card-dialog[open]")).toHaveCount(0);
  await expect(page.locator("#open-pack")).toBeFocused();
  expect(new URL(page.url()).searchParams.get("photo")).toBeNull();
});

test("an unknown id opens nothing, writes nothing, and leaves the URL alone", async ({ page }) => {
  await page.goto("/?photo=missing&lang=de");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  expect(new URL(page.url()).searchParams.get("photo")).toBe("missing");
});

test("the card is one toggle button with a composed name, and a tap flips it", async ({ page }) => {
  await page.goto("/?photo=elsa-01");
  const exhibit = page.locator(".card-dialog .card-face");
  await expect(exhibit).toHaveAttribute("role", "button");
  await expect(exhibit).toHaveAttribute("aria-pressed", "false");
  await expect(exhibit).toHaveAccessibleName(/Holo-Pracht/);
  await exhibit.click();
  await expect(exhibit).toHaveAttribute("aria-pressed", "true");
  await expect(exhibit).toHaveAttribute("data-face", "back");
  await expect(page.locator(".card-dialog .card-back__brand")).toHaveText("Elsa the Explorer");
  await expect(page.locator("#live-status")).toHaveText("Rückseite der Karte.");
});

test("E-BRW-06: a 40 px horizontal drag navigates without flipping; a below-threshold drag does not navigate; a tap flips", async ({
  page,
}) => {
  await page.goto("/?photo=elsa-01");
  const box = await page.locator(".card-dialog .card-face").boundingBox();
  await page.mouse.move(box!.x + 60, box!.y + 60);
  await page.mouse.down();
  await page.mouse.move(box!.x + 105, box!.y + 60, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator("dialog.card-dialog")).toHaveAttribute("data-card-id", "elsa-02");
  await expect(page.locator(".card-dialog .card-face")).toHaveAttribute("aria-pressed", "false");
  // Tap flips, and a second tap flips back. The tap assertions sit between the
  // two raw mouse gestures: Playwright WebKit can coalesce a drag's pointerup
  // with the next synthetic press when they are injected back to back.
  const exhibit = page.locator(".card-dialog .card-face");
  await exhibit.click();
  await expect(exhibit).toHaveAttribute("aria-pressed", "true");
  await exhibit.click();
  await expect(exhibit).toHaveAttribute("aria-pressed", "false");
  await page.mouse.move(box!.x + 60, box!.y + 60);
  await page.mouse.down();
  await page.mouse.move(box!.x + 68, box!.y + 60, { steps: 2 });
  await page.mouse.up();
  await expect(page.locator("dialog.card-dialog")).toHaveAttribute("data-card-id", "elsa-02");
  await expect(exhibit).toHaveAttribute("aria-pressed", "false");
});

test("E-BRW-07 (superseded clause): a vertical drag tilts, never navigates, and does not scroll the room", async ({
  page,
}) => {
  await page.goto("/?photo=elsa-02");
  const dialog = page.locator("dialog.card-dialog[open]");
  const box = await page.locator(".card-dialog .card-face").boundingBox();
  await page.mouse.move(box!.x + 60, box!.y + 40);
  await page.mouse.down();
  await page.mouse.move(box!.x + 60, box!.y + 110, { steps: 4 });
  await page.mouse.up();
  await expect(dialog).toHaveAttribute("data-card-id", "elsa-02");
  await expect(page.locator(".card-dialog .card-face")).toHaveAttribute("aria-pressed", "false");
  expect(
    await page
      .locator(".card-dialog .card-face")
      .evaluate((el) => getComputedStyle(el).getPropertyValue("--elsa-tilt-x").trim()),
  ).not.toBe("0deg");
  expect(await dialog.evaluate((el) => el.scrollTop)).toBe(0);
});

test("E-BRW-01/02: chevrons are 44 px and named, and absent on a one-card list", async ({ page }) => {
  await page.goto("/?photo=elsa-01");
  for (const name of ["Vorherige Karte", "Nächste Karte"]) {
    const button = page.getByRole("button", { name });
    await expect(button).toBeVisible();
    const box = await button.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
  await page.goto("/?solo=1&photo=elsa-01");
  await expect(page.getByRole("button", { name: "Vorherige Karte" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Nächste Karte" })).toHaveCount(0);
});

test("E-OVF/E-AXE-07: the dialog fits 320×480 without scrolling and every action is ≥44 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await page.goto("/?photo=elsa-01");
  const dialog = page.locator("dialog.card-dialog[open]");
  expect(await dialog.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  for (const target of [
    page.getByRole("link", { name: "Foto speichern" }),
    page.getByRole("button", { name: "Teilen" }),
  ]) {
    await expect(target).toBeVisible();
    const box = await target.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
});

test("E-LIVE-09: a share succeeds once and the visible line is plain", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: async () => {} });
  });
  await page.goto("/?photo=elsa-01");
  await page.getByRole("button", { name: "Teilen" }).click();
  await expect(page.locator("#share-status")).toHaveText("Unterwegs.");
  expect(
    await page
      .locator("#share-status")
      .evaluate((el) => el.getAttribute("role") === null && el.getAttribute("aria-live") === null),
  ).toBe(true);
  await expect(page.locator("#live-status")).toHaveText("Unterwegs.");
});

test("E-LIVE-13: a failed copy speaks once and the visible line is plain", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: undefined });
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => Promise.reject(new Error("no")) },
    });
    Object.defineProperty(document, "execCommand", { value: () => false });
  });
  await page.goto("/?photo=elsa-01");
  await page.getByRole("button", { name: "Teilen" }).click();
  const failure =
    "Kopieren ging nicht. Der Link steht oben in der Adresszeile — dort bekommst du ihn.";
  await expect(page.locator("#share-status")).toHaveText(failure);
  expect(
    await page
      .locator("#share-status")
      .evaluate((el) => el.getAttribute("role") === null && el.getAttribute("aria-live") === null),
  ).toBe(true);
  await expect(page.locator("#live-status")).toHaveText(failure);
});
