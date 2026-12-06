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
  /** Bumped by `request` and `restart`; the theatre keys its run on it. */
  run = $state(0);

  request(cards: readonly CardFaceModel[], opener: HTMLElement | null): void {
    this.cards = cards;
    this.run += 1;
    this.open = true;
    focusReturn.capture("pack", opener);
  }

  restart(): void {
    this.run += 1;
  }

  finish(): void {
    this.open = false;
  }
}

export const pack = new PackStore();
