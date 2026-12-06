/**
 * Pack store — the one entry point B3 calls (#15).
 *
 * The draw happens before the dialog opens; this store holds the four models
 * and the session number the theatre resets on. It never touches the
 * catalogue, the collection or storage: the theatre reports a close result and
 * App restores focus (`ADR-0010` §3).
 */
import type { CardFaceModel } from "$lib/domain/card";
import { focusReturn } from "$lib/a11y/focus.svelte";

export class PackStore {
  open = $state(false);
  cards = $state<readonly CardFaceModel[]>([]);
  /** Bumped by `request` and `reopen`; the theatre keys its run on it. */
  run = $state(0);

  request(cards: readonly CardFaceModel[], opener: HTMLElement | null): void {
    this.cards = cards;
    this.run += 1;
    this.open = true;
    focusReturn.capture("pack", focusableOpener(opener));
  }

  /**
   * A footer "Noch ein Pack": the same accession starts a new run. It keeps
   * the opener captured by the previous `request`, so the final close still
   * returns to the control that started the chain.
   */
  reopen(): void {
    this.run += 1;
    this.open = true;
  }

  finish(): void {
    this.open = false;
  }
}

/** `<body>` and detached nodes are not legal focus-return targets. */
function focusableOpener(opener: HTMLElement | null): HTMLElement | null {
  if (opener === null) return null;
  // The node unit project has no DOM; the caller's typed value is enough there.
  if (typeof HTMLElement === "undefined") return opener;
  if (!(opener instanceof HTMLElement)) return null;
  if (opener === document.body || opener === document.documentElement) return null;
  return opener.isConnected ? opener : null;
}

export const pack = new PackStore();
