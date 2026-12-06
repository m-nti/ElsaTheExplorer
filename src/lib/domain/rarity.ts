/**
 * Rarity is a domain concept: a card's tier is derived (or overridden) before
 * it reaches the view layer. The typed tier table in `design/tokens/tokens.ts`
 * uses this union as its exhaustiveness key, so adding a tier is a compile-time
 * change in the domain, not a CSS edit.
 *
 * Rarity belongs to the photo (PRD F3): the same id always hashes to the same
 * tier, across reloads and packs. A pack's one-card shine is a presentation
 * flag on a slot, never a copied or mutated photo record — the v1 copy bug.
 */

export const RARITY_TIERS = ["common", "rare", "holo"] as const;

export type RarityTier = (typeof RARITY_TIERS)[number];

/** The domain name used by the architecture's rarity contract. */
export type Rarity = RarityTier;

/** `fnv1a(id#rarity) % 100`; the v1 cut points, ratified unchanged. */
export const RARE_THRESHOLD = 64;
export const HOLO_THRESHOLD = 88;

/** The fields `intrinsicRarity` needs; `PhotoRecord` satisfies it structurally. */
export interface RaritySource {
  readonly id: string;
  readonly rarityOverride?: string | null;
}

export function isRarityTier(value: unknown): value is RarityTier {
  return typeof value === "string" && (RARITY_TIERS as readonly string[]).includes(value);
}

/** FNV-1a, 32-bit. The one hash the rarity rule and its tests share. */
export function fnv1a(input: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** The 0–99 roll for a photo id. */
export function rarityRoll(id: string): number {
  return fnv1a(`${id}#rarity`) % 100;
}

/** Map a roll to a tier: rare at 64, holo at 88, exactly as v1. */
export function rarityFromRoll(roll: number): RarityTier {
  if (roll >= HOLO_THRESHOLD) return "holo";
  if (roll >= RARE_THRESHOLD) return "rare";
  return "common";
}

/**
 * The card's own rarity. A valid manifest override wins; an empty, null,
 * missing or unknown override falls back to the stable hash.
 */
export function intrinsicRarity(photo: RaritySource): RarityTier {
  if (isRarityTier(photo.rarityOverride)) return photo.rarityOverride;
  return rarityFromRoll(rarityRoll(photo.id));
}

/**
 * What the reader sees in a pack. Promotion is a pack-scoped presentation
 * flag; the photo's intrinsic tier is untouched, so the binder can never
 * disagree with itself.
 */
export function presentedRarity(
  photo: RaritySource,
  slot: { readonly promoted: boolean } | null,
): RarityTier {
  if (slot?.promoted === true) return "holo";
  return intrinsicRarity(photo);
}
