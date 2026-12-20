/**
 * The PWA copy contract: 16 keys, both languages, identical placeholders, one
 * deck row each, no `!` in an error/announcement/reset string, and every value
 * inside its character cap (docs/test-plan.md §6.12, ADR-0009 §7/§8/§9).
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DICTIONARIES, type MessageKey } from "$lib/stores/dictionary";

const PWA_KEYS = [
  "state.offline.nocache",
  "state.offline.badge",
  "state.offline.date",
  "state.offline.age",
  "state.online.restored",
  "update.ready",
  "update.reload",
  "update.dismiss",
  "install.cta",
  "install.dismiss",
  "install.ios.title",
  "install.ios.body",
  "install.ios.close",
  "reset.cache.cta",
  "reset.cache.body",
  "reset.cache.done",
] as const satisfies readonly MessageKey[];

const CAPS: Readonly<Record<(typeof PWA_KEYS)[number], number>> = {
  "state.offline.nocache": 110,
  "state.offline.badge": 12,
  "state.offline.date": 60,
  "state.offline.age": 80,
  "state.online.restored": 60,
  "update.ready": 40,
  "update.reload": 20,
  "update.dismiss": 12,
  "install.cta": 40,
  "install.dismiss": 16,
  "install.ios.title": 40,
  "install.ios.body": 70,
  "install.ios.close": 20,
  "reset.cache.cta": 40,
  "reset.cache.body": 130,
  "reset.cache.done": 50,
};

const DECK = readFileSync(new URL("../../design/copy/copy-deck.md", import.meta.url), "utf8");

function placeholders(value: string): string[] {
  return [...value.matchAll(/\{([a-z]+)\}/g)].map((match) => match[1] ?? "").sort();
}

describe("PWA copy", () => {
  it("has every key in both languages with identical placeholders", () => {
    for (const key of PWA_KEYS) {
      expect(DICTIONARIES.de[key], key).toBeTruthy();
      expect(DICTIONARIES.en[key], key).toBeTruthy();
      expect(placeholders(DICTIONARIES.en[key]), key).toEqual(placeholders(DICTIONARIES.de[key]));
    }
  });

  it("carries a deck row for every key", () => {
    for (const key of PWA_KEYS) expect(DECK).toContain("`" + key + "`");
  });

  it("never uses the bang in an error, announcement or reset string", () => {
    for (const key of PWA_KEYS) {
      expect(DICTIONARIES.de[key] + DICTIONARIES.en[key], key).not.toContain("!");
    }
  });

  it("stays inside its character cap", () => {
    for (const key of PWA_KEYS) {
      expect(DICTIONARIES.de[key].length, `DE ${key}`).toBeLessThanOrEqual(CAPS[key]);
      expect(DICTIONARIES.en[key].length, `EN ${key}`).toBeLessThanOrEqual(CAPS[key]);
    }
  });

  it("uses the canon noun in both languages and no water vocabulary", () => {
    expect(DICTIONARIES.de["state.offline.date"]).toContain("Sammlung");
    expect(DICTIONARIES.en["state.offline.date"]).toContain("Collection");
    for (const key of PWA_KEYS) {
      expect(DICTIONARIES.de[key]).not.toMatch(/\bNass\w*|\bRegen\w*|\bBad\w*/i);
    }
  });
});
