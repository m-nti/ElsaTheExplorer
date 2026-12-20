/**
 * E-PWA-07: nothing on visit 1, exactly one quiet row from visit 2, a permanent
 * dismissal, no prompt event without a click, and no layout shift attributable
 * to the row (ADR-0009 §8).
 */
import { expect, test, type Browser, type Page } from "@playwright/test";

async function openVisit(browser: Browser, options: { prompt?: boolean; lang?: string } = {}) {
  const context = await browser.newContext({ locale: "de-DE", colorScheme: "dark" });
  const page = await context.newPage();
  await installShiftObserver(page);
  await page.goto(options.lang === "en" ? "/?lang=en" : "/");
  await expect(page.locator('[data-pwa-row="install"]')).toBeAttached();
  if (options.prompt) await dispatchPrompt(page);
  return { context, page };
}

async function installShiftObserver(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const scope = window as unknown as { __pwaShifts?: number };
    scope.__pwaShifts = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & {
        sources?: { node?: Node | null }[];
      })[]) {
        const inRow = entry.sources?.some((source) => {
          const node = source.node;
          return node instanceof Element && node.closest('[data-pwa-row="install"]') !== null;
        });
        if (inRow === true) scope.__pwaShifts = (scope.__pwaShifts ?? 0) + entry.duration;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
}

async function dispatchPrompt(page: Page): Promise<void> {
  await page.evaluate(() => {
    const scope = window as unknown as { __prompted?: number };
    scope.__prompted = 0;
    const event = new Event("beforeinstallprompt") as Event & {
      prompt: () => Promise<void>;
      userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
    };
    Object.defineProperty(event, "prompt", {
      value: () => {
        scope.__prompted = (scope.__prompted ?? 0) + 1;
        return Promise.resolve();
      },
    });
    Object.defineProperty(event, "userChoice", {
      value: Promise.resolve({ outcome: "accepted" as const }),
    });
    window.dispatchEvent(event);
  });
}

test("visit 1 renders three empty rows and no dialog", async ({ browser }) => {
  const { context, page } = await openVisit(browser);
  await expect(page.locator('[data-pwa-row]')).toHaveCount(3);
  for (const row of ["badge", "update", "install"]) {
    await expect(page.locator(`[data-pwa-row="${row}"]`)).toHaveText("");
  }
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page.locator("#live-status")).not.toContainText("Neue Fassung bereit");
  await context.close();
});

test("visit 2 offers one row, prompts only on click, and never returns after dismissal", async ({
  browser,
}) => {
  const first = await openVisit(browser);

  const second = await first.context.newPage();
  await installShiftObserver(second);
  await second.goto("/");
  await dispatchPrompt(second);
  const installRow = second.locator('[data-pwa-row="install"]');
  await expect(installRow.getByRole("button", { name: "Auf dem Gerät ablegen" })).toBeVisible();
  await expect(installRow.getByRole("button")).toHaveCount(2);
  expect(await second.evaluate(() => (window as unknown as { __prompted?: number }).__prompted)).toBe(0);

  await installRow.getByRole("button", { name: "Auf dem Gerät ablegen" }).click();
  expect(await second.evaluate(() => (window as unknown as { __prompted?: number }).__prompted)).toBe(1);
  expect(await second.evaluate(() => (window as unknown as { __pwaShifts?: number }).__pwaShifts ?? 0)).toBe(0);
  await expect(installRow).toHaveText("");

  // Without an `appinstalled` event the row may return; the dismissal is the
  // permanent decision this test pins.
  await second.reload();
  await dispatchPrompt(second);
  await expect(installRow.getByRole("button", { name: "Nicht jetzt" })).toBeVisible();
  await installRow.getByRole("button", { name: "Nicht jetzt" }).click();
  await expect(installRow).toHaveText("");

  await second.reload();
  await dispatchPrompt(second);
  await expect(second.locator('[data-pwa-row="install"]')).toHaveText("");

  const third = await first.context.newPage();
  await third.goto("/");
  await dispatchPrompt(third);
  await expect(third.locator('[data-pwa-row="install"]')).toHaveText("");

  await third.goto("/?lang=en");
  await dispatchPrompt(third);
  await expect(third.locator('[data-pwa-row="install"]')).toHaveText("");
  await first.context.close();
});

test("a standing dismissal survives the store's own reload", async ({ browser }) => {
  const first = await openVisit(browser);
  const second = await first.context.newPage();
  await second.goto("/");
  await dispatchPrompt(second);
  const installRow = second.locator('[data-pwa-row="install"]');
  await installRow.getByRole("button", { name: "Nicht jetzt" }).click();
  await expect(installRow).toHaveText("");

  await second.reload();
  await dispatchPrompt(second);
  await expect(second.locator('[data-pwa-row="install"]')).toHaveText("");
  await first.context.close();
});

test("standalone suppresses the offer even with a captured prompt", async ({ browser }) => {
  const context = await browser.newContext({ locale: "de-DE" });
  await context.addInitScript(() => {
    const original = window.matchMedia.bind(window);
    window.matchMedia = (query: string) => {
      if (query.includes("display-mode: standalone")) {
        return {
          matches: true,
          media: query,
          onchange: null,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
          addListener: () => undefined,
          removeListener: () => undefined,
          dispatchEvent: () => false,
        } as MediaQueryList;
      }
      return original(query);
    };
  });
  const first = await context.newPage();
  await first.goto("/");
  const second = await context.newPage();
  await second.goto("/");
  await dispatchPrompt(second);
  await expect(second.locator('[data-pwa-row="install"]')).toHaveText("");
  await context.close();
});

test("iOS shows the sheet once from the row, and Escape hides the row for good", async ({ browser }) => {
  const context = await browser.newContext({ locale: "de-DE" });
  await context.addInitScript(() => {
    Object.defineProperty(navigator, "userAgent", {
      get: () => "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
    });
  });
  const first = await context.newPage();
  await first.goto("/");
  const page = await context.newPage();
  await page.goto("/");

  const installRow = page.locator('[data-pwa-row="install"]');
  const button = installRow.getByRole("button").first();
  await expect(button).toBeVisible();
  await button.click();
  const sheet = page.locator("dialog.pwa__sheet");
  await expect(sheet).toBeVisible();
  await expect(sheet).toHaveAttribute("open", "");

  await page.keyboard.press("Escape");
  await expect(sheet).not.toBeVisible();
  // Same page: acknowledging the once-only sheet retires the row, leaves no CTA
  // to reopen the dialog, and returns focus to the stable reserved row.
  await expect(installRow).toHaveText("");
  await expect(installRow.getByRole("button")).toHaveCount(0);
  await expect(installRow).toBeFocused();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  const stored = await page.evaluate(() => localStorage.getItem("lucky-elsa.install.v1") ?? "");
  expect(stored).toContain("iosShown");

  const next = await context.newPage();
  await next.goto("/");
  await expect(next.locator('[data-pwa-row="install"]')).toHaveText("");
  await context.close();
});
