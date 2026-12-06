import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

const activeFocusId = (page: Page) =>
  page.evaluate(() => document.activeElement?.getAttribute("data-focus-id"));

test("close button returns focus to the invoking tile", async ({ page }) => {
  await page.goto("/");
  await page.locator('[data-focus-id="elsa-02"]').click();
  await expect(page.locator("dialog[open]")).toBeVisible();
  await page.getByRole("button", { name: "Diese Karte schließen" }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect.poll(() => activeFocusId(page)).toBe("elsa-02");
});

test("Escape returns focus to the invoking tile", async ({ page }) => {
  await page.goto("/");
  await page.locator('[data-focus-id="elsa-03"]').focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("dialog[open]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect.poll(() => activeFocusId(page)).toBe("elsa-03");
});

test("deep-link close falls back to the CTA, never body", async ({ page }) => {
  await page.goto("/?photo=elsa-02");
  await expect(page.locator("dialog[open]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe("open-pack");
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false);
});

test("browser Back closes the dialog and returns focus to the invoking tile", async ({ page }) => {
  await page.goto("/");
  await page.locator('[data-focus-id="elsa-04"]').click();
  await expect(page.locator("dialog[open]")).toBeVisible();
  await page.goBack();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect.poll(() => activeFocusId(page)).toBe("elsa-04");
});

test("backdrop click closes and returns focus to the invoking tile", async ({ page }) => {
  await page.goto("/");
  await page.locator('[data-focus-id="elsa-01"]').click();
  await expect(page.locator("dialog[open]")).toBeVisible();
  // The dialog is centred and narrower than the viewport; a corner click is the backdrop.
  await page.mouse.click(2, 2);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect.poll(() => activeFocusId(page)).toBe("elsa-01");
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
  await page.locator('[data-focus-id="elsa-02"]').click();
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
  expect(atNextFrame).toBe("elsa-02");
});
