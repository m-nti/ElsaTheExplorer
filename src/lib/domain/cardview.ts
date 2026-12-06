/**
 * Derived card read models — the one place rarity is resolved for a context.
 *
 * `binderCardView(photo)` never sees a pack slot, so a promotion cannot leak
 * into the collection (the v1 copy bug). `packCardView` resolves the photo by
 * id and reports the slot-scoped presentation tier; it never clones the record.
 */
import type { PackSlot } from "./pack";
import { intrinsicRarity, presentedRarity, type RaritySource, type RarityTier } from "./rarity";

export interface BinderCardView {
  readonly photoId: string;
  readonly rarity: RarityTier;
}

export interface PackCardView {
  readonly photoId: string;
  /** 1-based position in the settled pack. */
  readonly index: number;
  readonly rarity: RarityTier;
}

export function binderCardView(photo: RaritySource): BinderCardView {
  return { photoId: photo.id, rarity: intrinsicRarity(photo) };
}

export function packCardView(
  slot: PackSlot,
  index: number,
  photos: readonly RaritySource[],
): PackCardView | null {
  const photo = photos.find((candidate) => candidate.id === slot.photoId);
  if (photo === undefined) return null;
  return {
    photoId: slot.photoId,
    index: index + 1,
    rarity: presentedRarity(photo, slot),
  };
}
