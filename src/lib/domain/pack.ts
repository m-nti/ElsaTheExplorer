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
  /** Index into `slots` of the promoted card, or null. */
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
    // `unit` is clamped below 1, so `offset <= copy.length - index - 1` and both
    // indices are in range. The guard exists only because
    // `noUncheckedIndexedAccess` types every read as possibly missing.
    /* v8 ignore next -- unreachable: unit() < 1 and index < take <= copy.length */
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
  // Resolve the default once: the production caller injects nothing, tests
  // always inject. One fallback branch, exercised by the public default.
  const rng = options.rng ?? Math.random;
  const catalogue = uniquePhotos(photos);
  if (catalogue.length === 0) {
    return { slots: [], lap, lapComplete: false, promotionSlot: null };
  }

  const catalogueIds = new Set(catalogue.map((photo) => photo.id));
  const seen = new Set<string>();
  for (const id of seenIds) if (catalogueIds.has(id)) seen.add(id);

  const size = Math.min(PACK_SIZE, catalogue.length);
  const unseen = catalogue.filter((photo) => !seen.has(photo.id));
  const chosen = sample(unseen, Math.min(unseen.length, size), rng);

  if (chosen.length < size) {
    const chosenIds = new Set(chosen.map((photo) => photo.id));
    const fillers = catalogue.filter((photo) => seen.has(photo.id) && !chosenIds.has(photo.id));
    chosen.push(...sample(fillers, size - chosen.length, rng));
  }

  const allCommon = chosen.every((photo) => intrinsicRarity(photo) === "common");
  const promoteIndex = allCommon && chosen.length > 0
    ? Math.floor(unit(rng) * chosen.length)
    : null;

  const decorated = chosen.map((photo, index) => {
    const slot: PackSlot = { photoId: photo.id, promoted: index === promoteIndex };
    return {
      slot,
      rank: RARITY_RANK[presentedRarity(photo, slot)],
      tie: unit(rng),
    };
  });

  decorated.sort((left, right) => left.rank - right.rank || left.tie - right.tie);

  const slots = decorated.map((entry) => entry.slot);
  // The field is an index into `slots`, so it is resolved after the sort: the
  // promoted card always sorts last when it is the only holo.
  const promotionSlot =
    promoteIndex === null ? null : slots.findIndex((slot) => slot.promoted);

  return {
    slots,
    lap,
    lapComplete: unseen.length > 0 && unseen.length <= size,
    promotionSlot,
  };
}
