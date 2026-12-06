/**
 * i18n dictionary parity — test-plan §5.6 (U-I18N-01…07, 13, 15, 17).
 *
 * DE is the master and EN must satisfy the same `Dictionary`. These runtime
 * checks catch what the type system cannot: a key present in both but with
 * different placeholders, an empty value, or copy that breaks the voice canon.
 */
import { describe, expect, it } from "vitest";
import { DICTIONARIES, formatMessage, LOCALES } from "$lib/stores/dictionary";

const KEYS = Object.keys(DICTIONARIES.de).sort();

function placeholders(value: string): string[] {
  return [...new Set([...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1] ?? ""))].sort();
}

describe("dictionary shape (U-I18N-01…04)", () => {
  it("has the same key set in every locale, with no extras either side (U-I18N-02)", () => {
    for (const locale of LOCALES) {
      expect(Object.keys(DICTIONARIES[locale]).sort(), locale).toEqual(KEYS);
    }
  });

  it("has no empty or whitespace-only value (U-I18N-03)", () => {
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(DICTIONARIES[locale])) {
        expect(value.trim().length, `${locale}:${key}`).toBeGreaterThan(0);
      }
    }
  });

  it("keeps the placeholder set identical across DE and EN for every key (U-I18N-04)", () => {
    for (const key of KEYS) {
      const de = DICTIONARIES.de[key as keyof typeof DICTIONARIES.de];
      const en = DICTIONARIES.en[key as keyof typeof DICTIONARIES.en];
      expect(placeholders(en), key).toEqual(placeholders(de));
    }
  });
});

describe("formatting (U-I18N-05/06)", () => {
  it("substitutes every named placeholder and leaves no braces behind", () => {
    const rendered = formatMessage("Karte {number} öffnen: {name}, {state}", {
      number: "01",
      name: "Elsa",
      state: "gesammelt",
    });

    expect(rendered).toBe("Karte 01 öffnen: Elsa, gesammelt");
    expect(rendered).not.toMatch(/[{}]/);
  });

  it("leaves an unknown placeholder raw instead of printing undefined (documented behavior)", () => {
    expect(formatMessage("Karte {number}", {})).toBe("Karte {number}");
    expect(formatMessage("Karte {number}", { number: "01" })).toBe("Karte 01");
  });

  it("renders every dictionary string with no unresolved placeholder when all names are supplied", () => {
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(DICTIONARIES[locale])) {
        const names = Object.fromEntries(placeholders(value).map((name) => [name, "x"]));
        expect(formatMessage(value, names), `${locale}:${key}`).not.toMatch(/\{\w+\}/);
      }
    }
  });
});

describe("voice and canon copy (U-I18N-13/15/17)", () => {
  it("keeps the brand name fixed in both languages (U-I18N-13)", () => {
    for (const locale of LOCALES) expect(DICTIONARIES[locale]["app.title"]).toBe("Elsa the Explorer");
  });

  it("contains no water vocabulary in either language (U-I18N-15)", () => {
    const water = /\b(rain|mud|bath|bathe|wet|nass|regen|schlamm|bad|wasser|water|puddle)\b/i;
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(DICTIONARIES[locale])) {
        expect(value, `${locale}:${key}`).not.toMatch(water);
      }
    }
  });

  it("allows at most one exclamation mark per string (U-I18N-17)", () => {
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(DICTIONARIES[locale])) {
        expect((value.match(/!/g) ?? []).length, `${locale}:${key}`).toBeLessThanOrEqual(1);
      }
    }
  });

  it("carries no exclamation mark in error, destructive, live-region or accessibility copy (U-I18N-17)", () => {
    const protectedKey = /(error|offline|reset|live\.|aria|alt|state\.|tile\.aria)/i;
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(DICTIONARIES[locale])) {
        if (!protectedKey.test(key)) continue;
        expect(value, `${locale}:${key}`).not.toContain("!");
      }
    }
  });

  it("uses the canon collection vocabulary and no retired names", () => {
    const retired = /Sammelheft|Katalog|Catalogue|katalogisiert|catalogued|gesehen|unseen|\bbinder\b|\bHeft\b/i;
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(DICTIONARIES[locale])) {
        expect(value, `${locale}:${key}`).not.toMatch(retired);
      }
    }
  });
});
