/**
 * The PWA byte budgets — one typed source (U-PWA-05, U-PWA-07).
 *
 * `tests/fixtures/image-budgets.json` mirrors these values for the plain `.mjs`
 * gates (no TypeScript loader); `tests/unit/pwa.limits.test.ts` keeps the two
 * equal in both directions. No other module holds a second table.
 *
 * Values are the ratified ADR-0009 §1/§4/§9 numbers:
 *   tile 55 KB / pack 110 KB / detail 210 KB JPEG, + 8 KiB slack;
 *   pools 400 / 20 MiB and 200 / 32 MiB;
 *   device total 400 KiB + 2 MiB + 20 MiB + 32 MiB = 57 032 704 B.
 */

export type Rendition = "tile" | "pack" | "detail";
export type ImageFormat = "jpeg" | "webp";
export type PoolName = "tile" | "large";

export interface PoolBudget {
  readonly entries: number;
  readonly bytes: number;
}

export interface Limits {
  readonly renditionBytes: Readonly<Record<Rendition, Readonly<Record<ImageFormat, number>>>>;
  readonly slackBytes: number;
  readonly pools: Readonly<Record<PoolName, PoolBudget>>;
  readonly snapshotBytes: number;
  readonly snapshotEntries: number;
  readonly precacheBytes: number;
  readonly workerBytes: number;
  readonly deviceBytes: number;
}

export const LIMITS: Limits = {
  renditionBytes: {
    tile: { jpeg: 55_000, webp: 36_000 },
    pack: { jpeg: 110_000, webp: 80_000 },
    detail: { jpeg: 210_000, webp: 150_000 },
  },
  slackBytes: 8_192,
  pools: {
    tile: { entries: 400, bytes: 20_971_520 },
    large: { entries: 200, bytes: 33_554_432 },
  },
  snapshotBytes: 2_097_152,
  snapshotEntries: 2,
  precacheBytes: 409_600,
  workerBytes: 25_600,
  deviceBytes: 57_032_704,
};

/** The admission ceiling: the rendition's format ceiling plus the slack. */
export function ceilingFor(rendition: Rendition, format: ImageFormat): number {
  return LIMITS.renditionBytes[rendition][format] + LIMITS.slackBytes;
}

/** Two pools so a detail habit cannot evict the binder's tiles. */
export function poolFor(rendition: Rendition): PoolName {
  return rendition === "tile" ? "tile" : "large";
}
