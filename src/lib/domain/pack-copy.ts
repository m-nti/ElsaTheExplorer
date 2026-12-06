/**
 * Pack copy formatters — the four spoken lines of the accession (#15).
 *
 * Data-only on purpose: they read `DICTIONARIES[locale]` rather than the rune
 * `i18n` store, so a node test needs no browser and no Svelte compilation. The
 * component passes `i18n.locale`; the deck (`design/copy/copy-deck.md` §4) owns
 * every string. Every returned line is a complete sentence, and none carries a
 * terminal `!` (copy-deck §0.4.4 / D26).
 */
import type { CardFaceModel } from "$lib/domain/card";
import { DICTIONARIES, formatMessage, type Locale } from "$lib/stores/dictionary";

/** Clamp a zero-based index into the 1-based range the spoken lines use. */
function position(index: number, count: number): number {
  const total = Math.max(1, Math.trunc(count));
  return Math.min(Math.max(Math.trunc(index) + 1, 1), total);
}

/** `pack.card.action` — the action half of the pack card's accessible name. */
export function packCardAction(index: number, count: number, locale: Locale): string {
  return formatMessage(DICTIONARIES[locale]["pack.card.action"], {
    n: String(position(index, count)),
  });
}

/** `pack.card.aria` — the card button's accessible name. */
export function packCardLabel(
  index: number,
  count: number,
  model: CardFaceModel,
  locale: Locale,
): string {
  return formatMessage(DICTIONARIES[locale]["pack.card.aria"], {
    n: String(position(index, count)),
    name: model.name,
    rarity: model.rarityLabel,
  });
}

/** `pack.card.revealed` — one complete line at the card's own settle frame. */
export function revealAnnouncement(
  index: number,
  count: number,
  model: CardFaceModel,
  locale: Locale,
): string {
  return formatMessage(DICTIONARIES[locale]["pack.card.revealed"], {
    i: String(position(index, count)),
    n: String(Math.max(1, Math.trunc(count))),
    name: model.name,
    rarity: model.rarityLabel,
  });
}

/** `pack.skipped` — written before a mid-reveal close starts. */
export function skipAnnouncement(collected: number, total: number, locale: Locale): string {
  return formatMessage(DICTIONARIES[locale]["pack.skipped"], {
    k: String(Math.max(0, Math.trunc(collected))),
    n: String(Math.max(1, Math.trunc(total))),
  });
}

/** `pack.summary` / `pack.summary.one` — once, at the pull-back end. */
export function summaryAnnouncement(names: readonly string[], locale: Locale): string {
  const key = names.length === 1 ? "pack.summary.one" : "pack.summary";
  return formatMessage(DICTIONARIES[locale][key], {
    n: String(names.length),
    names: names.join(", "),
  });
}
