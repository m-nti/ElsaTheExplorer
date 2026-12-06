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
  // Four workers is the CI shape and the local shape. "100%" spawned a page per
  // core; the iPhone/WebKit projects then shared a CPU budget that made a 30 s
  // test timeout a load signal rather than a defect signal (observed on #24's
  // pre-push run). Determinism over peak parallelism.
  workers: 4,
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
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
    { name: "mobile-chrome", use: { ...devices["Pixel 7"] } },
    { name: "mobile-safari", use: { ...devices["iPhone 13"] } },
  ],
});
