/**
 * The detail and download rungs, and the safe-media guard (#17, ADR-0008).
 *
 * The reading room renders the **detail** rendition (1200 px) and offers the
 * **download** rendition (1600 px). Neither is ever the original: no `<img
 * src>`, CSS `url()` or `fetch()` may address `photos/<file>` outside the
 * derivative directories (E-ORG-01/02). Rung identity is the manifest adapter's
 * contract (#14/#21); this module owns the client's half — which URL it is
 * allowed to render, and the byte ceilings the media suite measures.
 */
import type { CardFaceModel, CardPhoto } from "./card";

/** 1200 px detail rung: delivery budgets, hard per file (ADR-0008 §1). */
export const DETAIL_MAX_BYTES = Object.freeze({ jpeg: 210_000, webp: 150_000 });

/** 1600 px download rung: delivery budgets, hard per file. */
export const DOWNLOAD_MAX_BYTES = Object.freeze({ jpeg: 500_000, webp: 350_000 });

export interface DetailRendition {
  readonly src: string;
  readonly width: number;
  readonly height: number;
}

export interface DownloadTarget {
  readonly url: string;
  readonly filename: string;
}

/** The rungs a card may carry. A card without a download renders no save link. */
export interface CardRenditions {
  readonly detail: DetailRendition;
  readonly download: DownloadTarget | null;
}

/** `photos/<file>` is legal only under a derivative directory. */
const SAFE_PHOTO_DIRS = ["derived", "thumbs", "converted", ".cache"] as const;

/**
 * Prove **not-original**, not rung identity: reject a cross-origin URL, any
 * `?view=` URL, and any `photos/<file>` not under a derivative directory. The
 * fixed ladder (`/img/…`, `photos/derived/<rung>/…`,
 * `photos.php?image=…&size=…`) is accepted.
 */
export function isSafeMediaUrl(url: string): boolean {
  const raw = url.trim();
  if (raw === "") return false;
  if (raw.includes("\\")) return false;
  if (/[?&]view=/i.test(raw)) return false;

  let resolved: URL;
  try {
    resolved = new URL(raw, "https://archive.invalid/");
  } catch {
    return false;
  }
  if (resolved.origin !== "https://archive.invalid") return false;

  const path = resolved.pathname.toLowerCase();
  if (!path.startsWith("/photos/")) return true;

  const rest = path.slice("/photos/".length);
  const first = rest.split("/")[0] ?? "";
  return (SAFE_PHOTO_DIRS as readonly string[]).includes(first);
}

/**
 * The photo the room renders: the detail rung with the face's alt and focus
 * when the URL is safe, else the face photo (never the other way round — the
 * face is a bounded derivative, so this is a degradation, not an original).
 */
export function detailPhoto(model: CardFaceModel): CardPhoto {
  const detail = model.renditions?.detail;
  if (detail === undefined || !isSafeMediaUrl(detail.src)) return model.photo;
  return {
    src: detail.src,
    alt: model.photo.alt,
    width: detail.width,
    height: detail.height,
    ...(model.photo.focus === undefined ? {} : { focus: model.photo.focus }),
  };
}

/**
 * The save target: `null` when the card is not renderable, has no download
 * rendition, or the URL is unsafe. It never falls back to the face photo, the
 * detail URL or an original.
 */
export function downloadTarget(model: CardFaceModel): DownloadTarget | null {
  if (model.renderable === false) return null;
  const download = model.renditions?.download;
  if (download === null || download === undefined) return null;
  if (!isSafeMediaUrl(download.url)) return null;
  const filename = download.filename.trim();
  if (filename === "") return null;
  return { url: download.url, filename };
}
