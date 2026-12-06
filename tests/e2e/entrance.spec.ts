/**
 * Entrance hall (#14) — the shell, the CTA gate and the four states.
 *
 * The stage must paint before the catalogue resolves; the CTA is genuinely
 * disabled until `ready`; Empty and Error must never collapse into one copy.
 * The remaining state/FCP/reduced-motion assertions are added in Task 9.
 */
import { expect, test, type Page } from "@playwright/test";
import {
  EMPTY_MANIFEST,
  READY_MANIFEST,
  mockCatalogue,
  mockCatalogueDelay,
  mockCatalogueError,
} from "./support/catalogue";

const CTA = (page: Page) => page.getByRole("button", { name: "Pack öffnen", exact: true });
const SEAL = (page: Page) =>
  page.getByRole("button", { name: "Ein Pack Elsa-Karten öffnen", exact: true });
const LINE = (page: Page) => page.locator("#catalogue-label");

test("ready: shell, progress line and both open triggers are live", async ({ page }) => {
  await mockCatalogue(page);
  await page.goto("/");

  await expect(page.locator("#stage h1")).toHaveText("Was steckt in der Sammlung?");
  await expect(LINE(page)).toHaveText("Du hast 0 von 8 gesammelt.");
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuemax", "8");
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
  await expect(CTA(page)).toBeEnabled();
  await expect(SEAL(page)).toBeEnabled();
  await expect(page.getByText("Jede Karte kommt dran, bevor eine wieder auftaucht.")).toBeVisible();
});

test("loading: the shell paints first and both triggers stay disabled", async ({ page }) => {
  await mockCatalogueDelay(page, READY_MANIFEST, 1_200);
  await page.goto("/");

  await expect(page.locator("#stage h1")).toBeVisible();
  await expect(LINE(page)).toHaveText("Karten werden gesucht");
  await expect(CTA(page)).toBeDisabled();
  await expect(SEAL(page)).toBeDisabled();

  await expect(CTA(page)).toBeEnabled({ timeout: 5_000 });
  await expect(LINE(page)).toHaveText("Du hast 0 von 8 gesammelt.");
});

test("empty: the CTA changes label and Empty is not Error", async ({ page }) => {
  await mockCatalogue(page, EMPTY_MANIFEST);
  await page.goto("/");

  await expect(page.getByRole("button", { name: "Noch keine Karten", exact: true })).toBeDisabled();
  await expect(LINE(page)).toHaveText("Leer, aber bereit");
  await expect(page.getByText("Die Sammlung kommt gleich wieder.")).toHaveCount(0);
  await expect(page.getByRole("progressbar")).toHaveCount(0);
});

test("error: the failure line is distinct and never asks the visitor to run npm", async ({ page }) => {
  await mockCatalogueError(page);
  await page.goto("/");

  await expect(LINE(page)).toHaveText("Die Sammlung kommt gleich wieder.");
  await expect(CTA(page)).toBeDisabled();
  await expect(SEAL(page)).toBeDisabled();
  await expect(page.getByText("Leer, aber bereit")).toHaveCount(0);
  await expect(page.getByText(/npm run photos/)).toHaveCount(0);
});
