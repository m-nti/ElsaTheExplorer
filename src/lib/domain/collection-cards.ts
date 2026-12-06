/**
 * Catalogue → binder cards (#16, B3 seam).
 *
 * The manifest's `CataloguePhoto` is the real catalogue record; the binder needs
 * the card-face shape plus the editorial `set`/`chase` fields. This is the one
 * adapter, so the real route and the fixture route feed `BinderShelf` the same
 * `BinderCard` contract. Card-detail copy beyond identity/photo belongs to #17.
 */
import type { BinderCard } from "$lib/domain/collection-progress";
import { cardStars } from "$lib/domain/card-stars";
import { localized, type CataloguePhoto } from "$lib/domain/manifest";
import { intrinsicRarity, type RarityTier } from "$lib/domain/rarity";
import {
  DICTIONARIES,
  type Locale,
  type MessageKey,
} from "$lib/stores/dictionary";

const RARITY_LABEL_KEYS = {
  common: "card.rarity.common",
  rare: "card.rarity.rare",
  holo: "card.rarity.holo",
} as const satisfies Record<RarityTier, MessageKey>;

export function binderCardFromCatalogue(
  photo: CataloguePhoto,
  index: number,
  locale: Locale,
): BinderCard {
  const rarity = intrinsicRarity(photo);
  return {
    id: photo.id,
    number: `No. ${String(index + 1).padStart(2, "0")}`,
    name: localized(photo.name, locale),
    mood: "",
    rarity,
    rarityLabel: DICTIONARIES[locale][RARITY_LABEL_KEYS[rarity]],
    stars: cardStars(rarity),
    edition: "",
    keyword: "",
    story: "",
    printLine: "",
    stats: [],
    serial: "",
    credit: "",
    photo: {
      src: photo.tile ?? "/img/photo-unavailable.webp",
      alt: localized(photo.alt, locale),
      width: photo.width,
      height: photo.height,
      ...(photo.focus === null ? {} : { focus: photo.focus }),
    },
    set: photo.set ?? null,
    chase: photo.chase === true,
  };
}
