/**
 * The reading-room session store (#17).
 *
 * One rune store owns the open card, the face, the keyboard tilt rack and the
 * share status. It calls injected ports for every side effect â€” announcement,
 * seen-write, opener capture/restore, URL patch, share â€” so the whole session
 * is testable in the node project and no component reaches storage, history or
 * the announcer itself.
 *
 * Navigation swaps the model **in place** (no `{#key}`), which is what keeps
 * focus on the `<dialog>` element across a step (E-FOC-14).
 */
import { nextFace, type CardFaceModel, type CardFaceSide } from "$lib/domain/card";
import { cardAriaLabel, flipLine, navigationLine, openLine } from "$lib/domain/card-announce";
import { detailPhoto, downloadTarget, type DownloadTarget } from "$lib/domain/card-renditions";
import {
  shareMessageKey,
  sharePayload,
  shareWith,
  type ShareOutcome,
  type SharePayload,
} from "$lib/domain/card-share";
import { TILT_MAX_PITCH, TILT_STEP } from "$lib/domain/tilt";
import { announcer } from "$lib/a11y/announcer.svelte";
import { focusReturn } from "$lib/a11y/focus.svelte";
import { withPhotoParam } from "$lib/a11y/deep-link";
import { collection } from "$lib/stores/collection.svelte";
import { binder } from "$lib/stores/binder.svelte";
import { i18n } from "$lib/stores/i18n.svelte";
import { DICTIONARIES } from "$lib/stores/dictionary";

export interface DetailPorts {
  announce(message: string): void;
  markSeen(id: string): void;
  settle(cards: readonly CardFaceModel[]): void;
  capture(opener: Element | null): void;
  restore(): void;
  patchUrl(id: string | null, mode: "push" | "replace"): void;
  href(): string;
  share(payload: SharePayload): Promise<ShareOutcome>;
  after(ms: number, fn: () => void): () => void;
}

/** The visible status lives this long; the announcement is not timed. */
const STATUS_MS = 3_400;

/** Three presses of 7Â° satisfies the Â±18Â° keyboard rack. */
const MAX_TILT_STEPS = Math.ceil(TILT_MAX_PITCH / TILT_STEP);

export interface OpenOptions {
  /** `none` skips the URL write (the deep link already carries it). */
  readonly url?: "push" | "none";
}

export class DetailStore {
  readonly #ports: DetailPorts;
  #cards = $state<readonly CardFaceModel[]>([]);
  #index = $state(-1);
  #faceSide = $state<CardFaceSide>("front");
  #tiltSteps = $state(0);
  #status = $state("");
  #sharing = $state(false);
  #statusTimer: (() => void) | null = null;

  constructor(ports: DetailPorts = browserDetailPorts()) {
    this.#ports = ports;
  }

  get cards(): readonly CardFaceModel[] {
    return this.#cards;
  }

  get index(): number {
    return this.#index;
  }

  get model(): CardFaceModel | null {
    return this.#cards[this.#index] ?? null;
  }

  get isOpen(): boolean {
    return this.#index >= 0;
  }

  get face(): CardFaceSide {
    return this.#faceSide;
  }

  get tiltSteps(): number {
    return this.#tiltSteps;
  }

  get status(): string {
    return this.#status;
  }

  get sharing(): boolean {
    return this.#sharing;
  }

  /** The card with the detail rung as its photo; null when closed. */
  get view(): CardFaceModel | null {
    const model = this.model;
    if (model === null) return null;
    return { ...model, photo: detailPhoto(model) };
  }

  get download(): DownloadTarget | null {
    const model = this.model;
    return model === null ? null : downloadTarget(model);
  }

  /** Open a known card. An unknown id touches no port and leaves the URL alone. */
  open(
    cards: readonly CardFaceModel[],
    id: string,
    opener: Element | null,
    opts: OpenOptions = {},
  ): boolean {
    const index = cards.findIndex((card) => card.id === id);
    if (index < 0) return false;

    this.#cards = cards;
    this.#index = index;
    this.#faceSide = "front";
    this.#tiltSteps = 0;
    this.#clearStatus();
    this.#sharing = false;

    this.#ports.capture(opener);
    this.#ports.markSeen(id);
    if (opts.url !== "none") this.#ports.patchUrl(id, "push");
    this.#ports.announce(openLine(this.#modelAt(index), i18n.locale));
    return true;
  }

  /** Close: one restore, one URL clean-up, and a second call is inert. */
  closed(): void {
    if (this.#index < 0) return;
    this.#clearStatus();
    this.#sharing = false;
    this.#index = -1;
    this.#cards = [];
    this.#faceSide = "front";
    this.#tiltSteps = 0;
    this.#ports.patchUrl(null, "replace");
    this.#ports.restore();
  }

  /** Step the whole shipped list and wrap at both ends. */
  step(delta: -1 | 1): void {
    const total = this.#cards.length;
    if (total < 2 || this.#index < 0) return;

    const index = (this.#index + delta + total) % total;
    this.#index = index;
    this.#faceSide = "front";
    this.#tiltSteps = 0;
    this.#clearStatus();

    const model = this.#modelAt(index);
    this.#ports.markSeen(model.id);
    this.#ports.patchUrl(model.id, "replace");
    this.#ports.announce(navigationLine(model, { number: index + 1, total }, i18n.locale));
    // Settle after the seen mark and the navigation line, so a room completion
    // or milestone is the last thing the visitor hears (mirrors `openCard`).
    this.#ports.settle(this.#cards);
  }

  flip(): void {
    if (this.#index < 0) return;
    this.#faceSide = nextFace(this.#faceSide);
    this.#ports.announce(flipLine(this.#faceSide, i18n.locale));
  }

  tilt(delta: -1 | 1): void {
    if (this.#index < 0) return;
    this.#tiltSteps = Math.min(
      MAX_TILT_STEPS,
      Math.max(-MAX_TILT_STEPS, this.#tiltSteps + delta),
    );
  }

  /** Share the current card. One at a time; a cancelled share writes nothing. */
  async share(): Promise<void> {
    const model = this.model;
    if (model === null || this.#sharing) return;

    this.#sharing = true;
    let outcome: ShareOutcome;
    try {
      outcome = await this.#ports.share(sharePayload(model, this.#ports.href(), i18n.locale));
    } finally {
      this.#sharing = false;
    }

    const key = shareMessageKey(outcome);
    if (key === null) return;

    const message = DICTIONARIES[i18n.locale][key];
    this.#status = message;
    this.#ports.announce(message);
    this.#statusTimer = this.#ports.after(STATUS_MS, () => {
      this.#status = "";
    });
  }

  /** The label a screen reader hears on open â€” exposed for the dialog title. */
  ariaLabel(): string {
    const model = this.model;
    return model === null ? "" : cardAriaLabel(model, i18n.locale);
  }

  #modelAt(index: number): CardFaceModel {
    const model = this.#cards[index];
    if (model === undefined) throw new RangeError(`No card at index ${index}`);
    return model;
  }

  #clearStatus(): void {
    this.#statusTimer?.();
    this.#statusTimer = null;
    this.#status = "";
  }
}

/** The browser's side effects: one history patch, one focus restore, one share. */
export function browserDetailPorts(): DetailPorts {
  return {
    announce: (message) => announcer.say(message),
    markSeen: (id) => {
      collection.markSeen(id);
    },
    settle: (cards) => {
      binder.settle(cards, collection.seen);
    },
    capture: (opener) => focusReturn.capture("card", opener),
    restore: () => {
      queueMicrotask(() => {
        focusReturn.restore("card");
      });
    },
    patchUrl: (id, mode) => {
      const url = `${location.pathname}${withPhotoParam(location.search, id)}${location.hash}`;
      if (mode === "push") history.pushState({ photo: id }, "", url);
      else history.replaceState({ photo: id }, "", url);
    },
    href: () => location.href,
    share: (payload) => shareWith(payload),
    after: (ms, fn) => {
      const timer = setTimeout(fn, ms);
      return () => clearTimeout(timer);
    },
  };
}

export const detail = new DetailStore();
