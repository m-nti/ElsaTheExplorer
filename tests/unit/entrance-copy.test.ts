/**
 * Entrance-hall copy gate (#14).
 *
 * `design/copy/copy-deck.md` is the string of record; `dictionary.ts` is the
 * runtime. This test reads the deck's own rows (§1–§3, §7, §8) and pins the
 * entrance-hall keys to them byte for byte, so a re-voiced deck line and a
 * missed dictionary edit cannot ship as two different strings.
 *
 * It also holds the surface's voice rules: German is the layout driver, no
 * string carries more than one `!`, only the Zuwachs line may carry one, and
 * the water/Heft/Katalog canon words never appear.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DICTIONARIES, LOCALES } from "$lib/stores/dictionary";

interface DeckRow {
  readonly de: string;
  readonly en: string;
  readonly max: number | null;
}

const DECK = readFileSync(new URL("../../design/copy/copy-deck.md", import.meta.url), "utf8");

/** Dictionary key → deck key. They differ only where the deck names the brand. */
const KEY_MAP = [
  ["app.tagline", "brand.tagline"],
  ["meta.title", "meta.title"],
  ["stage.eyebrow", "stage.eyebrow"],
  ["stage.h1", "stage.h1"],
  ["stage.h1.line1", "stage.h1.line1"],
  ["stage.h1.line2", "stage.h1.line2"],
  ["stage.lede", "stage.lede"],
  ["stage.cta", "stage.cta"],
  ["stage.cta.empty", "stage.cta.empty"],
  ["stage.seal.aria", "stage.seal.aria"],
  ["stage.seal.edition", "stage.seal.edition"],
  ["stage.hint", "stage.hint"],
  ["progress.overall", "progress.overall"],
  ["progress.note", "progress.note"],
  ["zuwachs.line", "zuwachs.line"],
  ["zuwachs.line.one", "zuwachs.line.one"],
  ["state.loading.stage", "state.loading.stage"],
  ["state.empty.count", "state.empty.count"],
  ["state.empty.owner", "state.empty.owner"],
  ["state.error.catalogue", "state.error.catalogue"],
  ["nav.wordmark.aria", "nav.wordmark.aria"],
  ["nav.skip", "nav.skip"],
  ["nav.lang.group", "nav.lang.group"],
  ["nav.lang.de", "nav.lang.de"],
  ["nav.lang.de.aria", "nav.lang.de.aria"],
  ["nav.lang.en", "nav.lang.en"],
  ["nav.lang.en.aria", "nav.lang.en.aria"],
  ["nav.sound.on", "nav.sound.on"],
  ["nav.sound.off", "nav.sound.off"],
  ["nav.sound.aria", "nav.sound.aria"],
  ["live.lang.switch", "live.lang.switch"],
  ["live.pack.open", "live.pack.open"],
] as const;

/** Only the Zuwachs line is allowed the surface's one exclamation mark. */
const EXCLAMATION_KEYS = new Set(["zuwachs.line", "zuwachs.line.one"]);

const BANNED = /\b(heft|katalog|nass|regen|schlamm|bade)/i;

function deckRows(): Map<string, DeckRow> {
  const rows = new Map<string, DeckRow>();
  let section = "";
  for (const line of DECK.split("\n")) {
    const heading = /^## (\d+)\./.exec(line);
    if (heading !== null) {
      section = heading[1] ?? "";
      continue;
    }
    if (!["1", "2", "3", "7", "8"].includes(section)) continue;
    const row = /^\|\s*`([^`]+)`\s*\|/.exec(line);
    if (row === null) continue;
    const key = row[1] ?? "";
    if (rows.has(key)) continue;
    const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
    const de = cells[1] ?? "";
    const en = cells[2] ?? "";
    // Rows that point at another key ("see `brand.tagline`") are references,
    // not strings; the target row carries the value.
    if (de.startsWith("see ") || de.startsWith("**PROPOSED**")) continue;
    const max = /^\d+$/.test(cells[3] ?? "") ? Number(cells[3]) : null;
    rows.set(key, { de, en, max });
  }
  return rows;
}

describe("entrance-hall copy", () => {
  it("reads every deck row it claims to pin", () => {
    const rows = deckRows();
    for (const [, deckKey] of KEY_MAP) {
      expect(rows.get(deckKey), `${deckKey} missing from the deck`).toBeDefined();
    }
  });

  it("matches the deck byte for byte in both languages", () => {
    const rows = deckRows();
    for (const [dictionaryKey, deckKey] of KEY_MAP) {
      const row = rows.get(deckKey);
      if (row === undefined) continue;
      expect(DICTIONARIES.de[dictionaryKey], `${dictionaryKey} DE`).toBe(row.de);
      expect(DICTIONARIES.en[dictionaryKey], `${dictionaryKey} EN`).toBe(row.en);
    }
  });

  it("stays inside the deck's numeric budgets", () => {
    const rows = deckRows();
    for (const [dictionaryKey, deckKey] of KEY_MAP) {
      const row = rows.get(deckKey);
      if (row?.max === null || row === undefined) continue;
      expect(DICTIONARIES.de[dictionaryKey].length, `${dictionaryKey} DE budget`).toBeLessThanOrEqual(
        row.max,
      );
      expect(DICTIONARIES.en[dictionaryKey].length, `${dictionaryKey} EN budget`).toBeLessThanOrEqual(
        row.max,
      );
    }
  });

  it("carries at most one `!`, and only on the Zuwachs line", () => {
    for (const locale of LOCALES) {
      for (const [dictionaryKey] of KEY_MAP) {
        const value = DICTIONARIES[locale][dictionaryKey];
        const marks = [...value].filter((character) => character === "!").length;
        expect(marks, `${dictionaryKey} ${locale}`).toBeLessThanOrEqual(1);
        if (!EXCLAMATION_KEYS.has(dictionaryKey)) {
          expect(marks, `${dictionaryKey} ${locale} must not exclaim`).toBe(0);
        }
      }
    }
  });

  it("keeps the canon vocabulary", () => {
    for (const locale of LOCALES) {
      for (const [dictionaryKey] of KEY_MAP) {
        expect(DICTIONARIES[locale][dictionaryKey], `${dictionaryKey} ${locale}`).not.toMatch(
          BANNED,
        );
      }
    }
  });
});
