import { defineConfig, devices } from "@playwright/test";

/**
 * The port is per-run, not per-checkout: two worktrees sharing 4173 made #26
 * report a pass against the sibling's `dist/` (issue #24 comment). Override with
 * `ELSA_E2E_PORT`; server reuse is opt-in, so a foreign listener fails fast
 * instead of being tested.
 */
const port = Number(process.env.ELSA_E2E_PORT ?? 4173);
if (!Number.isInteger(port) || port < 1 || port > 65_535) {
  throw new Error(`ELSA_E2E_PORT must be a TCP port, got ${process.env.ELSA_E2E_PORT}`);
}
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  /**
   * Two workers, not "100%": this suite opens four engines over a five-by-five
   * card matrix, and every context records a video that is encoded and ditched
   * at teardown. Sixteen concurrent contexts end in "Tearing down context
   * exceeded the test timeout" — a teardown measurement reported as a failure —
   * while the tests themselves take ~1.4 s each. Measured on this 4-core
   * Windows host: 4 workers → 6.1 min with 9-10 teardown failures; 2 workers →
   * 1.5 min, 64/64 green. Re-measured on the merged #24 suite (280 cases, four
   * projects, 2026-12-06): 2 workers → 7.8 min, 266 passed / 14 skipped / 0
   * failed. Raise it only with a run to back it.
   */
  workers: 2,
  // Kept from the #24 suite: the slowest case (cardface tilt on mobile-safari)
  // measured 36.7 s and three more measured 28-32 s, so main's 30 s budget would
  // fail them. This is a load/hang guard, not an assertion: every wait inside a
  // spec is condition-based.
  timeout: 60_000,
  reporter: [
    ["list"],
    ["html", { open: "never", outputFolder: "reports/playwright-html" }],
    ["junit", { outputFile: "reports/playwright.xml" }],
  ],
  use: {
    baseURL,
    locale: "de-DE",
    timezoneId: "Europe/Berlin",
    colorScheme: "dark",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    serviceWorkers: "block",
  },
  expect: {
    timeout: 10_000,
    toHaveScreenshot: { maxDiffPixelRatio: 0.01 },
  },
  webServer: {
    command: `npm run preview -- --port ${port}`,
    url: baseURL,
    reuseExistingServer: process.env.PLAYWRIGHT_REUSE_SERVER === "1",
    timeout: 120_000,
  },
  projects: [
    /**
     * FreeType hinting quantises glyph advances to the pixel grid, so a 5.57 %
     * `size-adjust` does not scale a hinted width by 5.57 %: at 13 px on
     * ubuntu-latest the same fallback measures 440 px hinted and 424.69 px
     * unhinted against Chivo's 429 / 424.88 (#127). The metric contract is a
     * property of advances, not of a rasteriser's grid, so the Chromium projects
     * run with fractional advances — the mode Windows already uses. The CLS
     * assertions still run in this mode and still catch a *dropped* face (the
     * #127 Ultra defect measured 0.0118 here); the flag is a FreeType switch and
     * is ignored by WebKit.
     */
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], launchOptions: { args: ["--font-render-hinting=none"] } },
    },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
    {
      name: "mobile-chrome",
      use: { ...devices["Pixel 7"], launchOptions: { args: ["--font-render-hinting=none"] } },
    },
    { name: "mobile-safari", use: { ...devices["iPhone 13"] } },
  ],
});
