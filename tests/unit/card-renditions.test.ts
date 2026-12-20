import { describe, expect, it } from "vitest";
import { statSync } from "node:fs";
import sharp from "sharp";
import {
  DETAIL_MAX_BYTES,
  DOWNLOAD_MAX_BYTES,
  detailPhoto,
  downloadTarget,
  isSafeMediaUrl,
} from "$lib/domain/card-renditions";
import { RENDITIONS, elsaOne as model, withRenditions } from "./support/card-model";

describe("detail/download rendition selection", () => {
  it("selects the detail rung and keeps the face's alt and focus", () => {
    expect(detailPhoto(withRenditions)).toEqual({
      src: "/img/photo-unavailable-detail.webp",
      alt: withRenditions.photo.alt,
      width: 1200,
      height: 900,
      focus: withRenditions.photo.focus,
    });
  });

  it("falls back to the face only when no rendition exists", () => {
    expect(detailPhoto({ ...model, renditions: undefined })).toEqual(model.photo);
  });

  it("no download rendition renders no target and never falls back to the face photo", () => {
    expect(downloadTarget(model)).toBeNull();
    expect(
      downloadTarget({ ...withRenditions, renditions: { ...RENDITIONS, download: null } }),
    ).toBeNull();
    expect(
      downloadTarget({
        ...withRenditions,
        renditions: {
          ...RENDITIONS,
          download: { url: "/photos/elsa-01.jpg", filename: "elsa-01.jpg" },
        },
      }),
    ).toBeNull();
  });

  it("rejects the original forms and accepts the ladder", () => {
    for (const url of [
      "/photos/elsa-01.jpg",
      "photos/elsa-01.jpg",
      "/photos.php?view=elsa-01.jpg",
      "https://cdn.example/x.jpg",
    ]) {
      expect(isSafeMediaUrl(url), url).toBe(false);
    }
    for (const url of [
      "/img/x.webp",
      "/photos/derived/detail/x.jpg",
      "photos.php?image=x.jpg&size=detail",
    ]) {
      expect(isSafeMediaUrl(url), url).toBe(true);
    }
  });

  it("ships placeholders inside their own rung", async () => {
    const detailMeta = await sharp("public/img/photo-unavailable-detail.webp").metadata();
    const downloadMeta = await sharp("public/img/photo-unavailable-download.webp").metadata();
    expect(Math.max(detailMeta.width ?? 0, detailMeta.height ?? 0)).toBe(1200);
    expect(Math.max(downloadMeta.width ?? 0, downloadMeta.height ?? 0)).toBe(1600);
    expect(statSync("public/img/photo-unavailable-detail.webp").size).toBeLessThanOrEqual(
      DETAIL_MAX_BYTES.webp,
    );
    expect(statSync("public/img/photo-unavailable-download.webp").size).toBeLessThanOrEqual(
      DOWNLOAD_MAX_BYTES.webp,
    );
  });
});
