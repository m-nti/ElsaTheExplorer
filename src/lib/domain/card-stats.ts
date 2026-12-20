/**
 * The three openly imaginary stats (PRD F2a).
 *
 * Values are derived, never authored: the same id always prints the same
 * numbers, and every value lands in 60-99 so a card can never read as a real
 * measurement outside the scale. The salt keeps the three traits independent
 * of one another and of the rarity roll, so a card cannot inherit a tier from
 * its stats or vice versa.
 */
import type { CardStat } from "$lib/domain/card";
import { fnv1a } from "$lib/domain/rarity";
import { DICTIONARIES, type Locale, type MessageKey } from "$lib/stores/dictionary";

export const FANTASY_STAT_KEYS = ["eyeContact", "calm", "travel"] as const;

const LABELS = {
  eyeContact: "card.stat.eyeContact",
  calm: "card.stat.calm",
  travel: "card.stat.travel",
} as const satisfies Record<(typeof FANTASY_STAT_KEYS)[number], MessageKey>;

/** Three rows, in reading order, with a value in 60-99 derived from the id. */
export function fantasyStats(id: string, locale: Locale): readonly CardStat[] {
  return FANTASY_STAT_KEYS.map((key) => ({
    label: DICTIONARIES[locale][LABELS[key]],
    value: String(60 + (fnv1a(`${id}#stat:${key}`) % 40)),
  }));
}
