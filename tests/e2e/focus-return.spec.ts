import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { mockCatalogue } from "./support/manifest";
import { mockElsaCatalogue } from "./support/detail-catalogue";

const activeFocusId = (page: Page) =>
  page.evaluate(() => document.activeElement?.getAttribute("data-focus-id"));

test.beforeEach(async ({ page }) => {
  await mockCatalogue(page);
});

test("close button returns focus to the invoking tile", async ({ page }) => {
  await page.goto("/");
  await page.locator('[data-focus-id="fx-02"]').click();
  await expect(page.locator("dialog[open]")).toBeVisible();
  await page.getByRole("button", { name: "Diese Karte schließen" }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect.poll(() => activeFocusId(page)).toBe("fx-02");
});

test("Escape returns focus to the invoking tile", async ({ page }) => {
  await page.goto("/");
  await page.locator('[data-focus-id="fx-03"]').focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("dialog[open]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect.poll(() => activeFocusId(page)).toBe("fx-03");
});

test("deep-link close falls back through the ladder, never body", async ({ page }) => {
  await page.goto("/?photo=fx-02");
  await expect(page.locator("dialog[open]")).toBeVisible();
  await page.keyboard.press("Escape");
  // No invoker existed. ADR-0010 §3 (rung 3) returns focus to the CTA when it
  // can take focus and to `#stage` while the catalogue is loading/empty/error.
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.id))
    .toMatch(/^(open-pack|stage)$/);
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false);
});

test("browser Back closes the dialog and returns focus to the invoking tile", async ({ page }) => {
  await page.goto("/");
  await page.locator('[data-focus-id="fx-04"]').click();
  await expect(page.locator("dialog[open]")).toBeVisible();
  await page.goBack();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect.poll(() => activeFocusId(page)).toBe("fx-04");
});

test("backdrop click closes and returns focus to the invoking tile", async ({ page }) => {
  await page.goto("/");
  await page.locator('[data-focus-id="fx-01"]').click();
  await expect(page.locator("dialog[open]")).toBeVisible();
  // The dialog is centred and narrower than the viewport; a corner click is the backdrop.
  await page.mouse.click(2, 2);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect.poll(() => activeFocusId(page)).toBe("fx-01");
});

test("an unknown deep link opens no dialog and leaves the URL alone", async ({ page }) => {
  await page.goto("/?photo=missing");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  expect(new URL(page.url()).searchParams.get("photo")).toBe("missing");
});

test("E-FOC-15: the dialog takes focus itself, and restore beats the next painted frame", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator('[data-focus-id="fx-02"]').click();
  await expect(page.locator("dialog[open]")).toBeVisible();

  // Shipped invariant: opening focus lands on the dialog element, never chasing
  // its content. E-FOC-14's own criterion (step to the next card, then assert the
  // dialog still holds focus) needs the detail stepper, which does not ship (#17),
  // so that row is reported blocked rather than claimed from this assertion.
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe("DIALOG");

  await page.getByRole("button", { name: "Diese Karte schließen" }).click();

  // E-FOC-15: the restore runs in a microtask after the native close reset, so
  // the first painted frame already shows the opener. `<body>` here would be the
  // one-frame flash ADR-0010 §3 exists to prevent.
  const atNextFrame = await page.evaluate(
    () =>
      new Promise<string | null>((resolve) => {
        requestAnimationFrame(() => {
          if (document.activeElement === document.body) resolve("body");
          else resolve(document.activeElement?.getAttribute("data-focus-id") ?? "other");
        });
      }),
  );
  expect(atNextFrame).toBe("fx-02");
});

test("E-FOC-14: closing after navigation returns focus to the original tile, never body", async ({
  page,
}) => {
  await mockElsaCatalogue(page);
  await page.goto("/");
  await page.locator('[data-focus-id="elsa-02"]').click();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Escape");
  await expect.poll(() => activeFocusId(page)).toBe("elsa-02");
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false);
});
