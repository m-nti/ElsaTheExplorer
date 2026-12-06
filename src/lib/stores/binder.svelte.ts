/**
 * Binder store (#16) — the only stateful collection module.
 *
 * It adopts the stored snapshots, calls the pure `advance()` reducer once per
 * collection transaction, persists only payloads whose reference changed, and
 * speaks through the one announcer. Components never read or write `sets.v1` /
 * `flags.v1` themselves (ADR-0003 §3).
 */
import { SvelteDate } from "svelte/reactivity";
import { announcer } from "$lib/a11y/announcer.svelte";
import { persistence, type PersistenceStore } from "$lib/io/persistence.svelte";
import {
  EMPTY_FLAGS,
  EMPTY_SETS,
  type FlagsV1,
  type SetsV1,
} from "$lib/domain/collection-state";
import {
  advance,
  frameUnlocked as frameIsUnlocked,
  type AdvanceResult,
  type RoomId,
  type RoomMember,
} from "$lib/domain/collection-progress";
import {
  milestoneAnnouncement,
  roomName,
  setCompleteAnnouncement,
} from "$lib/domain/collection-copy";
import { audio } from "$lib/stores/audio.svelte";
import { i18n } from "$lib/stores/i18n.svelte";

export interface BinderDeps {
  readonly storage: Pick<PersistenceStore, "readEvent" | "writeEvent">;
  announce(message: string): void;
  chime(): void;
}

export interface StoredProgress {
  readonly sets: SetsV1 | null;
  readonly flags: FlagsV1 | null;
}

export class BinderStore {
  readonly #storage: BinderDeps["storage"];
  readonly #announce: BinderDeps["announce"];
  readonly #chime: BinderDeps["chime"];

  #sets = $state<SetsV1>(EMPTY_SETS);
  #flags = $state<FlagsV1>(EMPTY_FLAGS);

  constructor(
    deps: BinderDeps = {
      storage: persistence,
      announce: (message) => announcer.say(message),
      chime: () => {
        audio.play("chime");
      },
    },
  ) {
    this.#storage = deps.storage;
    this.#announce = deps.announce;
    this.#chime = deps.chime;
  }

  get sets(): SetsV1 {
    return this.#sets;
  }

  get flags(): FlagsV1 {
    return this.#flags;
  }

  /** Adopt the boot read, then settle once so a completed collection speaks. */
  hydrate(
    cards: readonly RoomMember[],
    seen: ReadonlySet<string>,
    stored: StoredProgress,
  ): AdvanceResult {
    this.#sets = stored.sets ?? EMPTY_SETS;
    this.#flags = stored.flags ?? EMPTY_FLAGS;
    return this.settle(cards, seen);
  }

  /**
   * One settle per collection transaction. A second call with the same state
   * returns the same references, writes nothing and says nothing.
   */
  settle(cards: readonly RoomMember[], seen: ReadonlySet<string>): AdvanceResult {
    const result = advance({
      cards,
      seen,
      sets: this.#sets,
      flags: this.#flags,
      now: new SvelteDate().toISOString(),
    });

    if (result.sets !== this.#sets) {
      this.#storage.writeEvent("sets", result.sets);
      this.#sets = result.sets;
    }
    if (result.flags !== this.#flags) {
      this.#storage.writeEvent("flags", result.flags);
      this.#flags = result.flags;
    }

    for (const room of result.completed) {
      this.#announce(
        setCompleteAnnouncement(roomName(room, i18n.locale), i18n.locale),
      );
      this.#chime();
    }
    for (const pct of result.milestones) {
      this.#announce(milestoneAnnouncement(pct, i18n.locale));
    }

    return result;
  }

  frameUnlocked(room: RoomId): boolean {
    return frameIsUnlocked(room, this.#sets);
  }

  /** The wipe already removed the keys; reset clears only the in-memory copies. */
  reset(): void {
    this.#sets = EMPTY_SETS;
    this.#flags = EMPTY_FLAGS;
  }
}

export const binder = new BinderStore();
