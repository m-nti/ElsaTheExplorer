/**
 * Catalogue → binder cards (#16, B3 seam; #158 editorial fields).
 *
 * The manifest's `CataloguePhoto` is the real catalogue record; the binder needs
 * the card-face shape plus the editorial `set`/`chase` fields. This is the one
 * adapter, so the real route and the fixture route feed `BinderShelf` the same
 * `BinderCard` contract. Editorial copy comes from the manifest (`mood`,
 * `description`); every other non-manifest field is derived from data already
 * present or from canon copy — no per-card editorial table is invented.
 */
import type { BinderCard } from "$lib/domain/collection-progress";
import { fantasyStats } from "$lib/domain/card-stats";
import { cardStars } from "$lib/domain/card-stars";
import { localized, type CataloguePhoto } from "$lib/domain/manifest";
import { intrinsicRarity, type RarityTier } from "$lib/domain/rarity";
import {
  DICTIONARIES,
  formatMessage,
  type Locale,
  type MessageKey,
} from "$lib/stores/dictionary";

const RARITY_LABEL_KEYS = {
  common: "card.rarity.common",
  rare: "card.rarity.rare",
  holo: "card.rarity.holo",
} as const satisfies Record<RarityTier, MessageKey>;

/** Detail-rung long edge (ADR-0008). The rendered box keeps the source ratio. */
const DETAIL_LONG_EDGE = 1200;

function detailDimensions(photo: CataloguePhoto): { width: number; height: number } {
  const long = Math.max(photo.width, photo.height);
  if (long <= DETAIL_LONG_EDGE) return { width: photo.width, height: photo.height };
  const scale = DETAIL_LONG_EDGE / long;
  return { width: Math.round(photo.width * scale), height: Math.round(photo.height * scale) };
}

function renditionsOf(photo: CataloguePhoto):
  | { detail: { src: string; width: number; height: number }; download: { url: string; filename: string } | null }
  | undefined {
  if (photo.detail === undefined || photo.detail === null) return undefined;
  const { width, height } = detailDimensions(photo);
  return {
    detail: { src: photo.detail, width, height },
    download:
      photo.download === undefined || photo.download === null
        ? null
        : { url: photo.download, filename: `${photo.id}.jpg` },
  };
}

/** The fixed edition mark; the manifest carries no edition field. */
export const CARD_EDITION = "Erste Auflage · Serie I";

/** Matches the existing card model: `ELSA · 0001 / 0004`. */
const SERIAL_WIDTH = 4;

function padded(value: number): string {
  return String(value).padStart(SERIAL_WIDTH, "0");
}

/**
 * The foot serial: the catalogue position over the catalogue size. `card.serial`
 * is the same template in both locales ("ELSA · {number}"), so reading the DE
 * row here cannot leak German copy into the number itself.
 */
export function cardSerial(index: number, total: number): string {
  const denominator = Math.max(index + 1, total);
  return formatMessage(DICTIONARIES.de["card.serial"], {
    number: `${padded(index + 1)} / ${padded(denominator)}`,
  });
}

/**
 * The keyword is derived, never authored: the first word of the mood, else the
 * first word of the story. Empty when the manifest carries neither, so a plain
 * card has no invented keyword.
 */
export function keywordFrom(mood: string, story: string): string {
  for (const source of [mood, story]) {
    const match = /\p{L}[\p{L}\p{N}-]*/u.exec(source);
    if (match !== null) return match[0];
  }
  return "";
}

export function binderCardFromCatalogue(
  photo: CataloguePhoto,
  index: number,
  locale: Locale,
  total: number,
): BinderCard {
  const rarity = intrinsicRarity(photo);
  const renditions = renditionsOf(photo);
  const mood = localized(photo.mood, locale);
  const story = localized(photo.description, locale);
  return {
    id: photo.id,
    number: `No. ${String(index + 1).padStart(2, "0")}`,
    name: localized(photo.name, locale),
    mood,
    rarity,
    rarityLabel: DICTIONARIES[locale][RARITY_LABEL_KEYS[rarity]],
    stars: cardStars(rarity),
    edition: CARD_EDITION,
    keyword: keywordFrom(mood, story),
    story,
    printLine: DICTIONARIES[locale]["card.stats.label"],
    stats: fantasyStats(photo.id, locale),
    serial: cardSerial(index, total),
    credit: DICTIONARIES[locale]["card.credit"],
    photo: {
      src: photo.tile ?? "/img/photo-unavailable.webp",
      alt: localized(photo.alt, locale),
      width: photo.width,
      height: photo.height,
      ...(photo.focus === null ? {} : { focus: photo.focus }),
    },
    set: photo.set ?? null,
    chase: photo.chase === true,
    ...(renditions === undefined ? {} : { renditions }),
  };
}
