import type { Page } from "@playwright/test";
import sharp from "sharp";
import { DETAIL_RENDITION, DOWNLOAD_RENDITION } from "./detail-catalogue";

/**
 * Synthetic JPEG buffers for the media proof (#17, ADR-0008).
 *
 * No committed photo is used: each buffer is generated at the rung's long edge
 * so the suite can assert the delivered bytes and the decoded dimensions, not
 * a repository fixture's metadata.
 */
const cache = new Map<number, Buffer>();

async function jpeg(width: number, height: number): Promise<Buffer> {
  const key = width;
  const cached = cache.get(key);
  if (cached !== undefined) return cached;
  const buffer = await sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 32, g: 40, b: 58 },
    },
  })
    .jpeg({ quality: 82 })
    .toBuffer();
  cache.set(key, buffer);
  return buffer;
}

/** 1200 px long edge, 4:3 — the detail rung. */
export function detailJpeg(): Promise<Buffer> {
  return jpeg(1200, 900);
}

/** 1600 px long edge, 4:3 — the download rung. */
export function downloadJpeg(): Promise<Buffer> {
  return jpeg(1600, 1200);
}

/** Serve the two rungs as JPEG, with the save response an attachment. */
export async function mockDetail(
  page: Page,
  rungs: { readonly detail: Buffer; readonly download: Buffer },
): Promise<void> {
  await page.route(`**${DETAIL_RENDITION}`, (route) =>
    route.fulfill({ body: rungs.detail, contentType: "image/jpeg" }),
  );
  await page.route(`**${DOWNLOAD_RENDITION}`, (route) =>
    route.fulfill({
      body: rungs.download,
      contentType: "image/jpeg",
      headers: { "Content-Disposition": 'attachment; filename="elsa-01.jpg"' },
    }),
  );
}

export interface RequestLog {
  readonly urls: string[];
  detailResponses(): { bytes: number }[];
  downloadUrls(): string[];
}

/**
 * Record every request URL plus the detail image's served body length. A body
 * read is async and may reject on an aborted request; an aborted request is not
 * a served byte, and the rendered-image assertion catches that case.
 */
export function watchRequests(page: Page): RequestLog {
  const urls: string[] = [];
  const details: { bytes: number }[] = [];
  const downloads: string[] = [];

  page.on("request", (request) => {
    urls.push(request.url());
  });
  page.on("download", (download) => {
    downloads.push(download.url());
  });
  page.on("response", (response) => {
    if (!response.url().includes("photo-unavailable-detail.webp")) return;
    void response
      .body()
      .then((body) => details.push({ bytes: body.length }))
      .catch(() => {});
  });

  return {
    urls,
    detailResponses: () => details,
    // A browser download is not a page request event; its own event carries the
    // URL, which is what proves the save hit the 1600 rung.
    downloadUrls: () => downloads,
  };
}

/** A URL that addresses the archive's original photo store, not a derivative. */
export function isOriginalPhotoUrl(url: string): boolean {
  return /^https?:\/\/[^/]+\/photos\/(?!derived\/|thumbs\/|converted\/|\.cache\/)/i.test(url);
}
