/**
 * Tagline i18n gate (#66, B2/B3).
 *
 * The masthead tagline is dictionary copy. `app.tagline` in
 * `src/lib/stores/dictionary.ts` is the only place the sentence may live: the
 * `Masthead` renders `i18n.t("app.tagline")`, so both locales come from
 * `DICTIONARIES` and the DE line stays byte-identical to the copy deck.
 *
 * The literal was removed in 9cd9b85 (PR #80) as an incidental part of the
 * masthead work, but #66 stayed open with nothing holding the behaviour. This
 * gate is that missing guard: it fails if the sentence returns to the markup.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DICTIONARIES } from "$lib/stores/dictionary";
import { I18nStore } from "$lib/stores/i18n.svelte";

const MASTHEAD = readFileSync(
  new URL("../../src/lib/components/Masthead.svelte", import.meta.url),
  "utf8",
);

/** Owner-approved German line (copy deck `brand.tagline`, 2026-11-22). */
const DE_TAGLINE = "Das Leben einer Hündin, die weiß, dass sie wichtig ist.";

describe("masthead tagline", () => {
  it("renders from the i18n store, with no literal sentence in the markup", () => {
    expect(MASTHEAD).toContain('{i18n.t("app.tagline")}');
    expect(MASTHEAD).not.toContain(DICTIONARIES.de["app.tagline"]);
    expect(MASTHEAD).not.toContain(DICTIONARIES.en["app.tagline"]);
  });

  it("changes with the locale, both lines coming from the dictionary", () => {
    const store = new I18nStore();

    expect(store.locale).toBe("de");
    expect(store.t("app.tagline")).toBe(DICTIONARIES.de["app.tagline"]);

    store.setLocale("en");
    expect(store.locale).toBe("en");
    expect(store.t("app.tagline")).toBe(DICTIONARIES.en["app.tagline"]);

    expect(DICTIONARIES.de["app.tagline"]).not.toBe(DICTIONARIES.en["app.tagline"]);
  });

  it("keeps the German line byte-identical to the approved copy", () => {
    expect(DICTIONARIES.de["app.tagline"]).toBe(DE_TAGLINE);
  });
});
