/**
 * E-PWA-11: the browser's own installability verdict, not a Lighthouse score
 * (the PWA category no longer exists — ADR-0009 §Validation Checklist).
 *
 * A CDP session is why this lives in its own file: `Page.getInstallabilityErrors`
 * is a Chromium domain, and the `pwa` project is Chromium-only. A failed seed
 * must name a *required* icon (192/512), never the maskable one, which is a
 * Lighthouse audit rather than an installability error.
 */
import { expect, test } from "@playwright/test";

test("Chromium reports the built app as installable", async ({ page, context }) => {
  await page.goto("/");
  const cdp = await context.newCDPSession(page);
  await cdp.send("Page.enable");

  const result = (await cdp.send("Page.getInstallabilityErrors")) as {
    installabilityErrors: { errorId: string; errorArguments?: { name: string; value: string }[] }[];
  };
  expect(result.installabilityErrors).toEqual([]);

  const manifest = (await cdp.send("Page.getAppManifest")) as {
    url: string;
    errors: { message: string }[];
    data?: string;
  };
  expect(manifest.errors).toEqual([]);
  expect(manifest.url).toContain("/manifest.webmanifest");
  // `getInstallabilityErrors` is empty on every manifest in current Chromium
  // (the criteria were relaxed with Lighthouse's PWA-category removal), so the
  // parseable document is the assertion that can still fail.
  expect(manifest.data).toBeTruthy();
  const parsed = JSON.parse(manifest.data ?? "{}") as { icons?: unknown[] };
  expect(parsed.icons).toHaveLength(3);
});
