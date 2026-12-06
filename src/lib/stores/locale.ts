/**
 * Locale actions — one place that applies a language to the whole document.
 *
 * `I18nStore` owns the locale and the dictionary; this module owns the side
 * effects the Language Toggle pattern requires: `<html lang>`, `<title>`,
 * `og:locale`, the `?lang=` override and `lucky-elsa.lang.v2` (ADR-0003).
 * Switching never animates and writes exactly one announcement.
 */
import { announcer } from "$lib/a11y/announcer.svelte";
import { withLangParam } from "$lib/a11y/deep-link";
import { persistence } from "$lib/io/persistence.svelte";
import { i18n, type Locale } from "$lib/stores/i18n.svelte";

export interface ApplyLocaleOptions {
  /** Persist the choice; `false` is used by Reset, whose wipe already cleared it. */
  readonly persist?: boolean;
  /** Rewrite `?lang=` in the address bar; `false` on first paint. */
  readonly updateUrl?: boolean;
}

export function applyLocale(locale: Locale, options: ApplyLocaleOptions = {}): void {
  i18n.setLocale(locale);

  if (typeof document !== "undefined") {
    document.title = i18n.t("meta.title");
    document.documentElement.lang = locale;
    const ogLocale = document.querySelector('meta[property="og:locale"]');
    ogLocale?.setAttribute("content", locale === "de" ? "de_DE" : "en_GB");
  }

  if (options.persist === true) {
    persistence.write("lucky-elsa.lang.v2", locale);
  }

  if (options.updateUrl === true && typeof window !== "undefined") {
    history.replaceState(history.state, "", withLangParam(window.location.search, locale));
  }
}

/** Pressing the active language is a no-op — no announcement, no write. */
export function switchLocaleTo(locale: Locale): void {
  if (i18n.locale === locale) return;
  applyLocale(locale, { persist: true, updateUrl: true });
  announcer.say(i18n.t("live.lang.switch"));
}

export function switchLocale(): void {
  switchLocaleTo(i18n.locale === "de" ? "en" : "de");
}
