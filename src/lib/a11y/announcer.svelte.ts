/**
 * Announcer — the only module that writes an accessibility live region
 * (ADR-0010 §1–§2).
 *
 * Regions are mounted once in `App.svelte` and never created here: a region
 * built in the same frame as its first message is not announced by several
 * screen readers, and re-creating one to "force" an announcement is exactly the
 * failure this store exists to prevent. Writes are replacing, never queued; a
 * message stays until the next one.
 *
 * This ticket needs the polite half only (`#live-status`). The assertive
 * `#live-alert` ships empty and has no writer: it is admitted for a critical
 * failure a visitor cannot otherwise discover, and the reset is not one.
 */

import { LayerStack } from "./layer-stack";

const POLITE_REGION_ID = "live-status";

/** Both regions move together; `#live-alert` ships empty on purpose. */
const REGION_IDS = ["live-status", "live-alert"] as const;

interface RegionHome {
  readonly parent: Node;
  readonly next: Node | null;
}

/** The only surface the store needs; `HTMLElement` satisfies it structurally. */
export interface AnnouncementRegion {
  textContent: string | null;
}

export type RegionResolver = () => AnnouncementRegion | null;

function resolveDocumentRegion(): AnnouncementRegion | null {
  if (typeof document === "undefined") return null;
  return document.getElementById(POLITE_REGION_ID);
}

/** §0.4.4 / D26: a terminal `!` never reaches an accessibility string. */
function normalise(message: string): string {
  return message.replace(/!\s*$/, ".");
}

export class AnnouncerStore {
  readonly #resolve: RegionResolver;
  readonly #stack = new LayerStack<HTMLDialogElement>();
  /** Recorded once per region, on its first relocation. */
  readonly #homes = new WeakMap<Element, RegionHome>();

  constructor(resolve: RegionResolver = resolveDocumentRegion) {
    this.#resolve = resolve;
  }

  /**
   * Relocate both regions into the topmost dialog (ADR-0010 §1). Node identity
   * never changes: this is one `append`, not a re-creation, so a probe set on
   * the node before the dialog opens survives its close.
   */
  follow(dialog: HTMLDialogElement): void {
    if (typeof document === "undefined") return;
    this.#stack.push(dialog);
    this.#moveTo(dialog);
  }

  /**
   * Remove that dialog (or the top) and move the regions to the new topmost
   * dialog, or home when none is left. Idempotent: a double `close` cannot
   * strand a region inside a detached dialog.
   */
  release(dialog?: HTMLDialogElement): void {
    if (typeof document === "undefined") return;
    const top = this.#stack.current();
    const target = dialog ?? top;
    if (target !== null) this.#stack.remove(target);
    const next = this.#stack.current();
    if (next !== null && next.isConnected) {
      this.#moveTo(next);
      return;
    }
    this.#returnHome();
  }

  #moveTo(parent: Node): void {
    for (const id of REGION_IDS) {
      const region = document.getElementById(id);
      if (region === null) continue;
      if (!this.#homes.has(region)) {
        const home = region.parentNode;
        if (home !== null) {
          this.#homes.set(region, { parent: home, next: region.nextSibling });
        }
      }
      parent.appendChild(region);
    }
  }

  #returnHome(): void {
    for (const id of REGION_IDS) {
      const region = document.getElementById(id);
      const home = region === null ? undefined : this.#homes.get(region);
      if (region === null || home === undefined || !home.parent.isConnected) continue;
      const next = home.next;
      if (next !== null && next.parentNode === home.parent) {
        home.parent.insertBefore(region, next);
      } else {
        home.parent.appendChild(region);
      }
    }
  }

  say(message: string): void {
    const region = this.#resolve();
    if (region === null) return;

    const text = normalise(message);
    if (region.textContent === text) {
      // Screen readers announce a change; an identical write is silent. Blank
      // first, then rewrite on the next frame (synchronously where no frame
      // exists, which is the node test environment).
      region.textContent = "";
      const rewrite = (): void => {
        region.textContent = text;
      };
      if (typeof requestAnimationFrame === "function") requestAnimationFrame(rewrite);
      else rewrite();
      return;
    }

    region.textContent = text;
  }
}

export const announcer = new AnnouncerStore();
