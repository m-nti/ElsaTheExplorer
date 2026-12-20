/**
 * The Standard-tier audit of the three PWA surfaces (E-AXE-11/12/13) plus the
 * four geometry/motion assertions axe cannot make.
 */
import { expect, test, type Browser, type Page } from "@playwright/test";
import {
  analyzeA11y,
  blockingViolations,
  describeViolations,
  focusAppearance,
  targetSizes,
} from "../support/a11y";
import { deployBuildA, deployBuildB, waitForController } from "./support/sw";

const COPY = {
  install: "Auf dem Gerät ablegen",
  dismissInstall: "Nicht jetzt",
  reload: "Neu laden",
  later: "Später",
};

async function expectAxeClean(page: Page): Promise<void> {
  const report = await analyzeA11y(page);
  const blocking = blockingViolations(report.violations);
  expect(blocking, describeViolations(blocking).join("\n")).toEqual([]);
}

async function promptEvent(page: Page): Promise<void> {
  await page.evaluate(() => {
    const event = new Event("beforeinstallprompt") as Event & {
      prompt: () => Promise<void>;
      userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
    };
    Object.defineProperty(event, "prompt", { value: () => Promise.resolve() });
    Object.defineProperty(event, "userChoice", {
      value: Promise.resolve({ outcome: "accepted" as const }),
    });
    window.dispatchEvent(event);
  });
}

test("E-AXE-11: the install row on visit 2 is clean and target-sized", async ({ browser }) => {
  const context = await browser.newContext({ locale: "de-DE" });
  const first = await context.newPage();
  await first.goto("/");
  const page = await context.newPage();
  await page.goto("/");
  await promptEvent(page);

  const cta = page.getByRole("button", { name: COPY.install, exact: true });
  await expect(cta).toBeVisible();
  await expectAxeClean(page);

  const sizes = await targetSizes(page);
  for (const label of [COPY.install, COPY.dismissInstall]) {
    const control = sizes.find((entry) => entry.label === label);
    expect(control, `${label} is missing`).toBeDefined();
    expect(control?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(control?.height ?? 0).toBeGreaterThanOrEqual(44);
  }

  await cta.focus();
  const ring = await focusAppearance(page);
  expect(ring?.outlineWidth ?? 0).toBeGreaterThanOrEqual(2);
  expect(ring?.outlineOffset ?? 0).toBeGreaterThanOrEqual(2);
  expect(ring?.contrast ?? 0).toBeGreaterThanOrEqual(3);
  await context.close();
});

test("E-AXE-12: the update row is clean and announces once", async ({ page }) => {
  test.setTimeout(120_000);
  await deployBuildA(page);
  await page.goto("/");
  await waitForController(page);
  await deployBuildB(page);
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    await registration?.update();
  });
  await expect(page.getByRole("button", { name: COPY.reload, exact: true })).toBeVisible({
    timeout: 20_000,
  });

  await expectAxeClean(page);
  await expect(page.locator("#live-status")).toContainText("Neue Fassung bereit");
  const statusRegions = await page.locator('[role="status"]').count();
  expect(statusRegions).toBe(1);

  const sizes = await targetSizes(page);
  for (const label of [COPY.reload, COPY.later]) {
    const control = sizes.find((entry) => entry.label === label);
    expect(control?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
});

test("E-AXE-13: the offline badge is clean and never colour-only", async ({ page }) => {
  await page.goto("/?pwa=offline");
  const badge = page.locator('[data-pwa-row="badge"]');
  await expect(badge).toContainText("Offline");
  await expect(badge).toContainText("Sammlung vom");
  await expectAxeClean(page);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("leaves no animation or transition on the rows", async ({ page }) => {
    await page.goto("/?pwa=offline");
    await expect(page.locator('[data-pwa-row="badge"]')).toContainText("Offline");
    const moving = await page.evaluate(() =>
      [...document.querySelectorAll("[data-pwa-row]")].flatMap((row) => {
        const style = getComputedStyle(row);
        const animations = row.getAnimations().length;
        return style.animationName !== "none" || style.transitionDuration !== "0s" || animations > 0
          ? [row.getAttribute("data-pwa-row")]
          : [];
      }),
    );
    expect(moving).toEqual([]);
  });
});

test("the iOS sheet returns focus to the stable install row", async ({ browser }: { browser: Browser }) => {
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

  const row = page.locator('[data-pwa-row="install"]');
  const opener = row.getByRole("button").first();
  await expect(opener).toBeVisible();
  await opener.focus();
  await opener.press("Enter");
  await expect(page.locator("dialog.pwa__sheet")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.pwa__sheet")).not.toBeVisible();
  await expect(row).toHaveText("");
  await expect(row).toBeFocused();
  await context.close();
});
