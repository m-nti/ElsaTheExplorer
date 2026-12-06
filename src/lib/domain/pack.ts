/**
 * Pack draw — pure, seeded, DOM-free (PRD F1/F4/F5/F6).
 *
 * The caller passes the current lap's seen ids. When a draw consumes the last
 * unseen photo it reports `lapComplete`; the caller clears the lap's seen-set
 * (GDD R-H: the walk restarts) and calls again with `lap + 1`. The result is a
 * set of slots, never photo copies: promotion is one boolean on one slot.
 */
import { intrinsicRarity, presentedRarity, type RarityTier } from "./rarity";

export const PACK_SIZE = 4;

/** The fields the draw needs; `PhotoRecord` satisfies this structurally. */
export interface PackPhoto {
  readonly id: string;
  readonly rarityOverride?: string | null;
}

export interface PackSlot {
  readonly photoId: string;
  readonly promoted: boolean;
}

export interface DrawResult {
  readonly slots: readonly PackSlot[];
  readonly lap: number;
  /** True only on the draw that consumes the last unseen photo. */
  readonly lapComplete: boolean;
  /** Pre-order slot index that was promoted, or null. */
  readonly promotionSlot: number | null;
}

export interface DrawOptions {
  readonly rng?: () => number;
  readonly lap?: number;
}

const RARITY_RANK: Readonly<Record<RarityTier, number>> = {
  common: 0,
  rare: 1,
  holo: 2,
};

function unit(rng: () => number): number {
  const value = rng();
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(value, 0), 0.999_999_999_999_999_9);
}

/** Partial Fisher–Yates: `count` distinct entries from `pool`, deterministic. */
function sample<T>(pool: readonly T[], count: number, rng: () => number): T[] {
  const copy = [...pool];
  const take = Math.min(count, copy.length);
  for (let index = 0; index < take; index += 1) {
    const offset = Math.floor(unit(rng) * (copy.length - index));
    const swap = index + offset;
    const current = copy[index];
    const other = copy[swap];
    if (current === undefined || other === undefined) continue;
    copy[index] = other;
    copy[swap] = current;
  }
  return copy.slice(0, take);
}

function uniquePhotos(photos: readonly PackPhoto[]): readonly PackPhoto[] {
  const ids = new Set<string>();
  const catalogue: PackPhoto[] = [];
  for (const photo of photos) {
    if (ids.has(photo.id)) continue;
    ids.add(photo.id);
    catalogue.push(photo);
  }
  return catalogue;
}

export function drawPack(
  photos: readonly PackPhoto[],
  seenIds: Iterable<string>,
  options: DrawOptions = {},
): DrawResult {
  const lap =
    options.lap !== undefined && Number.isInteger(options.lap) && options.lap >= 1
      ? options.lap
      : 1;
  const catalogue = uniquePhotos(photos);
  if (catalogue.length === 0) {
    return { slots: [], lap, lapComplete: false, promotionSlot: null };
  }

  const catalogueIds = new Set(catalogue.map((photo) => photo.id));
  const seen = new Set<string>();
  for (const id of seenIds) if (catalogueIds.has(id)) seen.add(id);

  const size = Math.min(PACK_SIZE, catalogue.length);
  const unseen = catalogue.filter((photo) => !seen.has(photo.id));
  const chosen = sample(unseen, Math.min(unseen.length, size), options.rng ?? Math.random);

  if (chosen.length < size) {
    const chosenIds = new Set(chosen.map((photo) => photo.id));
    const fillers = catalogue.filter((photo) => seen.has(photo.id) && !chosenIds.has(photo.id));
    chosen.push(...sample(fillers, size - chosen.length, options.rng ?? Math.random));
  }

  const allCommon = chosen.every((photo) => intrinsicRarity(photo) === "common");
  const promoteIndex = allCommon && chosen.length > 0
    ? Math.floor(unit(options.rng ?? Math.random) * chosen.length)
    : null;

  const byId = new Map(catalogue.map((photo) => [photo.id, photo] as const));
  const decorated = chosen.map((photo, index) => {
    const slot: PackSlot = { photoId: photo.id, promoted: index === promoteIndex };
    const resolved = byId.get(photo.id) ?? photo;
    return {
      slot,
      rank: RARITY_RANK[presentedRarity(resolved, slot)],
      tie: unit(options.rng ?? Math.random),
    };
  });

  decorated.sort((left, right) => left.rank - right.rank || left.tie - right.tie);

  return {
    slots: decorated.map((entry) => entry.slot),
    lap,
    lapComplete: unseen.length > 0 && unseen.length <= size,
    promotionSlot: promoteIndex,
  };
}
