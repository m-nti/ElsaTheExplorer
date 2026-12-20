/**
 * The detail rung, the no-original rule and the save derivative (#17).
 *
 * Rows: E-DLV-04 (JPEG half), E-ORG-01/02 (no original request), E-ORG-03/04
 * (the save is the 1600 derivative, requested only after the click), E-ORG-05
 * (client half: `?view=` is never requested).
 */
import { expect, test } from "@playwright/test";
import { statSync } from "node:fs";
import sharp from "sharp";
import { DETAIL_MAX_BYTES, DOWNLOAD_MAX_BYTES } from "../../src/lib/domain/card-renditions";
import { mockElsaCatalogue } from "./support/detail-catalogue";
import {
  detailJpeg,
  downloadJpeg,
  isOriginalPhotoUrl,
  mockDetail,
  watchRequests,
} from "./support/images";

test.beforeEach(async ({ page }) => {
  await mockElsaCatalogue(page);
});

test("E-DLV-04 JPEG/E-ORG-01/02: the room renders one 1200 px JPEG, before and after the flip, and requests no original", async ({
  page,
}) => {
  const log = watchRequests(page);
  await mockDetail(page, { detail: await detailJpeg(), download: await downloadJpeg() });
  await page.goto("/?photo=elsa-01");
  await expect(page.locator(".card-dialog img.photo")).toBeVisible();
  const natural = await page
    .locator(".card-dialog img.photo")
    .evaluate((img: HTMLImageElement) => ({ w: img.naturalWidth, h: img.naturalHeight }));
  expect(Math.max(natural.w, natural.h)).toBe(1200);
  await page.keyboard.press("f");
  await expect(page.locator(".card-dialog .card-face")).toHaveAttribute("aria-pressed", "true");
  expect(log.detailResponses()).toHaveLength(1);
  expect(log.detailResponses()[0]!.bytes).toBeLessThanOrEqual(DETAIL_MAX_BYTES.jpeg);
  expect(log.urls.some((url) => isOriginalPhotoUrl(url)), log.urls.join("\n")).toBe(false);
  expect(log.urls.some((url) => url.includes("view="))).toBe(false);
});

test("E-ORG-03/04: save is a 1600 derivative, requested only after the click, and within its ceiling", async ({
  page,
}) => {
  const log = watchRequests(page);
  await mockDetail(page, { detail: await detailJpeg(), download: await downloadJpeg() });
  await page.goto("/?photo=elsa-01");
  expect(log.downloadUrls()).toHaveLength(0);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Foto speichern" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("elsa-01.jpg");
  expect(log.downloadUrls()).toHaveLength(1);
  expect(log.downloadUrls()[0]).not.toContain("detail");
  const file = await download.path();
  expect(statSync(file!).size).toBeLessThanOrEqual(DOWNLOAD_MAX_BYTES.jpeg);
  const meta = await sharp(file!).metadata();
  expect(Math.max(meta.width ?? 0, meta.height ?? 0)).toBe(1600);
});
