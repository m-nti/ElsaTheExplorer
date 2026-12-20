/**
 * Catalogue domain — the bounded manifest view the entrance hall consumes.
 *
 * ADR-0004 is the contract: one normalizer, every malformed entry dropped and
 * counted, and no path that turns a legacy original (`photos/<file>`) into a
 * rendered URL. The full CardView pipeline arrives with the collection phase;
 * this module deliberately keeps only what the stage needs (identity, cover,
 * ratio, flags) so B3 cannot invent a second card model.
 */
import type { Locale } from "$lib/stores/dictionary";
import { isRarityTier } from "./rarity";

export type Localized = string | { readonly de: string; readonly en?: string };

export interface CataloguePhoto {
  readonly id: string;
  readonly name: Localized;
  readonly alt: Localized;
  readonly width: number;
  readonly height: number;
  /** Tile-rung URL, or null when the archive has no renderable picture. */
  readonly tile: string | null;
  /** Detail-rung (1200) URL, when the manifest advertises it. */
  readonly detail?: string | null;
  /** Download-rung (1600) URL, when the manifest advertises it. */
  readonly download?: string | null;
  readonly focus: { readonly x: number; readonly y: number } | null;
  readonly renderable: boolean;
  readonly demo: boolean;
  /** Editorial room slug (ADR-0004); unknown slugs fall back in `roomOf`. */
  readonly set?: string | null;
  /** ADR-0004 §`rarity`: a valid override wins; absent derives from the id hash. */
  readonly rarityOverride?: string | null;
  /** The one chase card marker (ADR-0004); content only. */
  readonly chase?: boolean;
  /** Optional editorial mood (ADR-0004); absent when not authored. */
  readonly mood?: Localized;
  /** Optional editorial story, mapped to `story` by the binder adapter. */
  readonly description?: Localized;
}

export interface Catalogue {
  readonly generated: string;
  readonly source: string;
  readonly photos: readonly CataloguePhoto[];
  /**
   * Entries rejected by the guards below, plus entries kept on their aliases
   * after an unsafe `images` block was dropped (ADR-0004 §3.3).
   */
  readonly dropped: number;
}

export class ManifestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ManifestError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asLocalized(value: unknown): Localized | null {
  if (typeof value === "string") return value.trim() === "" ? null : value;
  if (!isRecord(value)) return null;
  const de = value.de;
  if (typeof de !== "string" || de.trim() === "") return null;
  const en = value.en;
  if (en === undefined) return { de };
  return typeof en === "string" && en.trim() !== "" ? { de, en } : { de };
}

/**
 * Optional editorial field. Absent or empty is silent — the PHP emitter sends
 * `""` for an un-captioned photo, so counting it would flag every plain card.
 * A wrong type drops the field, not the entry, and is counted once like a
 * dropped `images` block (ADR-0004 §3.3).
 */
function optionalLocalized(value: unknown): {
  readonly value?: Localized;
  readonly invalid: boolean;
} {
  if (value === undefined || value === null) return { invalid: false };
  if (typeof value === "string") {
    return value.trim() === "" ? { invalid: false } : { value, invalid: false };
  }
  if (Array.isArray(value) && value.length === 0) return { invalid: false };
  if (isRecord(value)) {
    const authored = ["de", "en"].some(
      (language) => typeof value[language] === "string" && (value[language] as string).trim() !== "",
    );
    if (!authored) return { invalid: false };
  }
  const parsed = asLocalized(value);
  return parsed === null ? { invalid: true } : { value: parsed, invalid: false };
}

function isSafeTileUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.trim() === "") return false;
  if (value.includes("\\")) return false;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith("//")) return false;

  let resolved: URL;
  try {
    resolved = new URL(value, "https://archive.invalid/");
  } catch {
    return false;
  }
  if (resolved.origin !== "https://archive.invalid") return false;

  // The resolved pathname canonicalizes `..`; the original file is metadata,
  // never a URL (ADR-0004 §3.2/§3.3). APC/FTP hosts are case-insensitive, so the
  // guard matches the path case-insensitively too. ADR-0008's fixed ladder puts
  // derivatives under four directories; `photos/<file>` outside them is the
  // original and stays rejected.
  const path = resolved.pathname.toLowerCase();
  if (path.startsWith("/photos/")) {
    const rest = path.slice("/photos/".length);
    const directory = rest.split("/")[0] ?? "";
    if (!["derived", "thumbs", "converted", ".cache"].includes(directory)) return false;
  }
  return true;
}

/** The first safe URL in a rendition block, preferring the given formats. */
function renditionOf(
  entry: Record<string, unknown>,
  imagesSafe: boolean,
  rung: "detail" | "download",
): string | null {
  if (!imagesSafe) return null;
  const images = entry.images;
  if (!isRecord(images)) return null;
  const rendition = images[rung];
  if (!isRecord(rendition)) return null;
  const formats = rung === "download" ? (["jpeg", "webp"] as const) : (["webp", "jpeg"] as const);
  for (const format of formats) {
    const url = rendition[format];
    if (isSafeTileUrl(url)) return url;
  }
  return null;
}

function tileOf(entry: Record<string, unknown>, imagesSafe: boolean): string | null {
  const images = entry.images;
  if (imagesSafe && isRecord(images)) {
    const tile = images.tile;
    if (isRecord(tile)) {
      for (const format of ["webp", "jpeg"] as const) {
        const url = tile[format];
        if (isSafeTileUrl(url)) return url;
      }
    }
  }
  const thumb = entry.thumb;
  return isSafeTileUrl(thumb) ? thumb : null;
}

/**
 * ADR-0004 §3.3: one unsafe URL invalidates the whole `images` block. The entry
 * survives on its bounded aliases, so a bad webp can never quietly degrade to
 * the jpeg sibling as if nothing happened.
 */
function imagesAreSafe(images: unknown): boolean {
  if (images === undefined) return true;
  if (!isRecord(images)) return false;
  for (const rung of ["tile", "pack", "detail", "download"] as const) {
    const rendition = images[rung];
    if (rendition === undefined) continue;
    if (!isRecord(rendition)) return false;
    for (const format of ["jpeg", "webp"] as const) {
      const url = rendition[format];
      if (url !== undefined && !isSafeTileUrl(url)) return false;
    }
  }
  return true;
}

function focusOf(value: unknown): { x: number; y: number } | null | undefined {
  if (value === undefined || value === null) return null;
  if (!isRecord(value)) return undefined;
  const x = value.x;
  const y = value.y;
  if (typeof x !== "number" || typeof y !== "number") return undefined;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined;
  const clamp = (coordinate: number): number => Math.min(1, Math.max(0, coordinate));
  return { x: clamp(x), y: clamp(y) };
}

function optionalBoolean(value: unknown, fallback: boolean): boolean | undefined {
  if (value === undefined) return fallback;
  return typeof value === "boolean" ? value : undefined;
}

/**
 * Normalize a raw manifest body. Throws only when the manifest itself is
 * unusable; a single malformed photo is dropped and counted (ADR-0004 §3.4).
 */
export function normalizeCatalogue(raw: unknown): Catalogue {
  if (!isRecord(raw)) throw new ManifestError("Manifest is not an object");

  const generated = raw.generated;
  if (typeof generated !== "string" || generated.trim() === "") {
    throw new ManifestError("Manifest has no generated stamp");
  }
  const source = raw.source;
  if (typeof source !== "string" || source.trim() === "") {
    throw new ManifestError("Manifest has no source");
  }
  const entries = raw.photos;
  if (!Array.isArray(entries)) throw new ManifestError("Manifest has no photos array");

  const seen = new Set<string>();
  const photos: CataloguePhoto[] = [];
  let dropped = 0;

  for (const entry of entries) {
    if (!isRecord(entry)) {
      dropped += 1;
      continue;
    }

    const id = entry.id;
    if (typeof id !== "string" || id.trim() === "" || seen.has(id)) {
      dropped += 1;
      continue;
    }

    const width = entry.width;
    const height = entry.height;
    if (
      typeof width !== "number" ||
      typeof height !== "number" ||
      !Number.isFinite(width) ||
      !Number.isFinite(height) ||
      width <= 0 ||
      height <= 0
    ) {
      dropped += 1;
      continue;
    }

    const focus = focusOf(entry.focus);
    const renderable = optionalBoolean(entry.renderable, true);
    const demo = optionalBoolean(entry.demo, false);
    if (focus === undefined || renderable === undefined || demo === undefined) {
      dropped += 1;
      continue;
    }

    seen.add(id);
    const imagesSafe = imagesAreSafe(entry.images);
    // ADR-0004 §3.3: a dropped block is counted even though the entry survives.
    if (!imagesSafe) dropped += 1;
    const name = asLocalized(entry.name) ?? id;
    const alt = asLocalized(entry.alt) ?? name;
    const set = typeof entry.set === "string" && entry.set.trim() !== "" ? entry.set : null;
    const chase = entry.chase === true;
    const mood = optionalLocalized(entry.mood);
    const description = optionalLocalized(entry.description);
    if (mood.invalid) dropped += 1;
    if (description.invalid) dropped += 1;
    photos.push(
      Object.freeze({
        id,
        name,
        alt,
        width,
        height,
        tile: tileOf(entry, imagesSafe),
        detail: renditionOf(entry, imagesSafe, "detail"),
        download: renditionOf(entry, imagesSafe, "download"),
        focus,
        renderable,
        demo,
        set,
        chase,
        rarityOverride: isRarityTier(entry.rarity) ? entry.rarity : null,
        ...(mood.value === undefined ? {} : { mood: mood.value }),
        ...(description.value === undefined ? {} : { description: description.value }),
      }),
    );
  }

  return Object.freeze({
    generated,
    source,
    photos: Object.freeze(photos),
    dropped,
  });
}

export function localized(value: Localized | undefined, locale: Locale): string {
  if (value === undefined) return "";
  if (typeof value === "string") return value;
  return locale === "en" ? (value.en ?? value.de) : value.de;
}

export function coverPhoto(photos: readonly CataloguePhoto[]): CataloguePhoto | null {
  return photos.find((photo) => photo.renderable && photo.tile !== null) ?? null;
}

/**
 * GDD R8: a returning visitor sees the line only when the stored stamp differs
 * from the current manifest and at least one current id is unseen. A missing
 * stamp is a first visit and stays silent.
 */
export function newArrivalCount(
  photos: readonly CataloguePhoto[],
  seen: ReadonlySet<string>,
  lastStamp: string | null,
  currentStamp: string,
): number {
  if (lastStamp === null || lastStamp === currentStamp) return 0;
  return photos.reduce((count, photo) => (seen.has(photo.id) ? count : count + 1), 0);
}
