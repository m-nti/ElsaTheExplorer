/**
 * Entrance display derivations — the phase → copy/layout contract (#14).
 *
 * Nothing here reads the DOM or a store: the hall component renders what these
 * functions return, so the four states cannot drift into five different copies.
 */
import type { CataloguePhase } from "$lib/stores/catalogue.svelte";
import type { MessageKey } from "$lib/stores/dictionary";

export function progressKey(phase: CataloguePhase): MessageKey {
  switch (phase) {
    case "ready":
      return "progress.overall";
    case "empty":
      return "state.empty.count";
    case "error":
      return "state.error.catalogue";
    case "loading":
      return "state.loading.stage";
  }
}

export function ctaKey(phase: CataloguePhase): MessageKey {
  return phase === "empty" ? "stage.cta.empty" : "stage.cta";
}

export function noteKey(phase: CataloguePhase): MessageKey | null {
  return phase === "ready" ? "progress.note" : null;
}

/** Integer-friendly percentage for the fill width; two decimals is enough. */
export function fillPercent(seen: number, total: number): string {
  if (!Number.isFinite(seen) || !Number.isFinite(total) || total <= 0) return "0%";
  const ratio = Math.min(1, Math.max(0, seen / total));
  return `${Number((ratio * 100).toFixed(2))}%`;
}

export function zuwachsKey(count: number): "zuwachs.line" | "zuwachs.line.one" {
  return count === 1 ? "zuwachs.line.one" : "zuwachs.line";
}

export interface HintParts {
  readonly before: string;
  readonly key: string;
  readonly after: string;
}

/** Split the deck's single backticked token so the view can render `<kbd>`. */
export function hintParts(text: string): HintParts {
  const match = /`([^`]+)`/.exec(text);
  if (match === null) return { before: text, key: "", after: "" };
  const index = match.index ?? 0;
  return {
    before: text.slice(0, index),
    key: match[1] ?? "",
    after: text.slice(index + match[0].length),
  };
}
