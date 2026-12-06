/**
 * Composed card labels and announcement lines (copy-deck §5, #17).
 *
 * The card's accessible name is composed once here so a screen-reader visitor
 * reads a catalogue entry instead of Tab-walking six text nodes
 * (`card-detail` §12). Speech is localised by the deck, not by the fixture: the
 * visible rarity chip keeps `model.rarityLabel`, but the spoken rarity reads
 * `card.rarity.<tier>` in the active language.
 *
 * Data only — no store import — so the node unit project can read it.
 */
import type { CardFaceSide, CardFaceModel } from "./card";
import type { RarityTier } from "./rarity";
import { tileNumberLabel } from "./tile";
import {
  DICTIONARIES,
  formatMessage,
  type Locale,
  type MessageKey,
} from "$lib/stores/dictionary";

/** Catalogue position: 1-based, plus the whole list's length. */
export interface CardPosition {
  readonly number: number;
  readonly total: number;
}

const RARITY_KEYS = {
  common: "card.rarity.common",
  rare: "card.rarity.rare",
  holo: "card.rarity.holo",
} as const satisfies Record<RarityTier, MessageKey>;

function render(
  locale: Locale,
  key: MessageKey,
  values: Readonly<Record<string, string>> = {},
): string {
  return formatMessage(DICTIONARIES[locale][key], values);
}

/** The spoken rarity word, independent of the fixture's chip text. */
export function rarityName(tier: RarityTier, locale: Locale): string {
  return DICTIONARIES[locale][RARITY_KEYS[tier]];
}

/** The printed number without its `No.` plate prefix (`01`), per the deck. */
export function openLine(model: CardFaceModel, locale: Locale): string {
  return render(locale, "card.aria.open", {
    n: tileNumberLabel(model.number),
    name: model.name,
    rarity: rarityName(model.rarity, locale),
  });
}

export function positionLine(position: CardPosition, locale: Locale): string {
  return render(locale, "card.aria.position", {
    n: String(position.number),
    total: String(position.total),
  });
}

/** One write, two complete sentences — position, then the opened card (E-BRW-09). */
export function navigationLine(
  model: CardFaceModel,
  position: CardPosition,
  locale: Locale,
): string {
  return `${positionLine(position, locale)} ${openLine(model, locale)}`;
}

/** The face name announced on a flip. */
export function flipLine(face: CardFaceSide, locale: Locale): string {
  return render(locale, face === "back" ? "card.flip.back" : "card.flip.front");
}

/**
 * The exhibit's composed accessible name: open line, mood, story, then the
 * Fantasiewerte label immediately before its values, then the serial. The label
 * precedes the numbers so they can never read as data (F2a); whitespace is
 * collapsed and the string never carries a `!`.
 */
export function cardAriaLabel(model: CardFaceModel, locale: Locale): string {
  const parts = [openLine(model, locale)];

  const mood = model.mood.trim();
  if (mood.length > 0) parts.push(render(locale, "card.mood", { mood }));

  const story = model.story.trim();
  if (story.length > 0) parts.push(story);

  if (model.stats.length > 0) {
    parts.push(render(locale, "card.stats.label"));
    parts.push(model.stats.map((stat) => `${stat.label} ${stat.value}`).join(", "));
  }

  const serial = model.serial.trim();
  if (serial.length > 0) parts.push(serial);

  return parts.join(" ").replace(/\s+/g, " ");
}
