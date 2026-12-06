/**
 * Copy lint — test-plan §5.6 U-I18N-09/10 and the copy deck's voice law.
 *
 * The interaction matrix is the source of record for what the product can do.
 * A string may not promise an interaction the matrix does not define (the v1
 * "promises swiping" defect), and a seeded control proves the audit can fail.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DICTIONARIES, LOCALES, type Dictionary, type Locale } from "$lib/stores/dictionary";

const INTERACTIONS = readFileSync(
  new URL("../../design/ux/interaction-patterns.md", import.meta.url),
  "utf8",
).toLowerCase();

/** The matrix terms the audit covers (test-plan U-I18N-09). */
const INTERACTION_TERMS = [
  "swipe",
  "wischen",
  "press",
  "drück",
  "click",
  "klick",
  "scroll",
  "drag",
  "tap",
  "tippen",
  "von vorn",
  "reset",
] as const;

interface Finding {
  readonly locale: Locale;
  readonly key: string;
  readonly reason: "interaction" | "shortcut";
  readonly term: string;
}

/**
 * Every interaction verb in copy must appear in the matrix. A single-key
 * shortcut claim (standalone `R`) is rejected unless the matrix names it.
 */
function auditCopy(dictionary: Dictionary, locale: Locale): Finding[] {
  const findings: Finding[] = [];
  for (const [key, value] of Object.entries(dictionary)) {
    const lower = value.toLowerCase();

    for (const term of INTERACTION_TERMS) {
      if (!lower.includes(term)) continue;
      if (!INTERACTIONS.includes(term)) findings.push({ locale, key, reason: "interaction", term });
    }

    const promisesReset = /(von vorn|start over|reset|zurücksetzen)/i.test(value);
    if (promisesReset && /\bR\b/.test(value)) {
      findings.push({ locale, key, reason: "shortcut", term: "R" });
    }
  }
  return findings;
}

describe("interaction-copy audit (U-I18N-09/10)", () => {
  it("maps every interaction verb in the shipped dictionary to the matrix", () => {
    const findings = LOCALES.flatMap((locale) => auditCopy(DICTIONARIES[locale], locale));
    expect(findings).toEqual([]);
  });

  it("fails a seeded positive control that promises an unimplemented R reset shortcut (U-I18N-10)", () => {
    const seeded: Dictionary = {
      ...DICTIONARIES.de,
      "reset.trigger": "Drücke R, um von vorn zu beginnen.",
    };
    const findings = auditCopy(seeded, "de");
    expect(findings).toContainEqual({ locale: "de", key: "reset.trigger", reason: "shortcut", term: "R" });
  });

  it("fails a seeded control that promises an interaction absent from the matrix", () => {
    const seeded: Dictionary = {
      ...DICTIONARIES.de,
      "catalogue.lede": "Wischen nach links für mehr.",
    };
    const findings = auditCopy(seeded, "de");
    expect(findings.some((finding) => finding.reason === "interaction" && finding.term === "wischen")).toBe(
      true,
    );
  });

  it("still recognises the interactions the matrix does define", () => {
    const seeded: Dictionary = {
      ...DICTIONARIES.de,
      "catalogue.lede": "Drücke P, um ein Pack zu öffnen.",
    };
    expect(auditCopy(seeded, "de")).toEqual([]);
  });
});

describe("copy-deck discipline (copy-lint)", () => {
  it("keeps every value a single line (no embedded newlines)", () => {
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(DICTIONARIES[locale])) {
        expect(value, `${locale}:${key}`).not.toContain("\n");
      }
    }
  });

  it("keeps the reset confirmation body on the ratified canon (U-I18N-14)", () => {
    expect(DICTIONARIES.de["reset.body"]).toContain("Das löscht die Sammlung");
    expect(DICTIONARIES.de["reset.body"]).toContain("Ton und Sprache kehren auf Standard zurück.");
    expect(DICTIONARIES.en["reset.body"]).toContain("This clears the Collection");
    expect(DICTIONARIES.en["reset.body"]).toContain("Sound and language go back to default.");
  });

  it("never uses the gifting or marketing voice", () => {
    const banned = /\b(für dich|for you|gift|Geschenk|chance|Lucky|Glück)\b/i;
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(DICTIONARIES[locale])) {
        expect(value, `${locale}:${key}`).not.toMatch(banned);
      }
    }
  });
});
