/**
 * Binder store (#16): adopt stored snapshots, settle once per transaction, and
 * persist only the payloads whose reference changed (ADR-0010 §2).
 */
import { expect, it } from "vitest";
import { BinderStore } from "$lib/stores/binder.svelte";
import { PersistenceStore, type StorageLike } from "$lib/io/persistence.svelte";
import {
  milestoneAnnouncement,
  roomName,
  setCompleteAnnouncement,
} from "$lib/domain/collection-copy";

/** The four `Storage` methods plus a write counter and a seed helper. */
class FakeStorage implements StorageLike {
  readonly #items = new Map<string, string>();
  writes = 0;

  get length(): number {
    return this.#items.size;
  }

  key(index: number): string | null {
    return [...this.#items.keys()][index] ?? null;
  }

  getItem(key: string): string | null {
    return this.#items.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.writes += 1;
    this.#items.set(key, value);
  }

  removeItem(key: string): void {
    this.#items.delete(key);
  }
}

function makeStore() {
  const backend = new FakeStorage();
  const said: string[] = [];
  let chimes = 0;
  const store = new BinderStore({
    storage: new PersistenceStore(backend),
    announce: (message) => said.push(message),
    chime: () => {
      chimes += 1;
    },
  });
  return { backend, store, said, chimes: () => chimes };
}

const four = [
  { id: "a", set: "nap-wing" },
  { id: "b", set: "nap-wing" },
  { id: "c" },
  { id: "d", set: "portrait-room" },
];

it("hydrates, completes the room, announces the room then the milestones", () => {
  const { store, backend, said, chimes } = makeStore();
  store.hydrate(four, new Set(["a", "b"]), { sets: null, flags: null });

  expect(backend.getItem("lucky-elsa.sets.v1")).toContain("nap-wing");
  expect(JSON.parse(backend.getItem("lucky-elsa.flags.v1")!).milestones).toEqual(["25", "50"]);
  expect(said).toEqual([
    setCompleteAnnouncement(roomName("nap-wing", "de"), "de"),
    milestoneAnnouncement("25", "de"),
    milestoneAnnouncement("50", "de"),
  ]);
  expect(chimes()).toBe(1);
});

it("settle is idempotent: no second write, no second announcement", () => {
  const { store, backend, said } = makeStore();
  store.hydrate(four, new Set(["a", "b"]), { sets: null, flags: null });
  const writes = backend.writes;

  store.settle(four, new Set(["a", "b"]));

  expect(backend.writes).toBe(writes);
  expect(said).toHaveLength(3);
});

it("preserves the flags fields this ticket does not own", () => {
  const { store, backend } = makeStore();
  const diploma = { completedAt: "2026-01-01T00:00:00.000Z", cards: 4, lap: 1, ownerLine: "x" };
  store.hydrate(four, new Set(["a", "b"]), {
    sets: null,
    flags: { milestones: ["25"], lastManifestStamp: "abc", diploma, masterIndex: true },
  });

  const written = JSON.parse(backend.getItem("lucky-elsa.flags.v1")!);
  expect(written.milestones).toEqual(["25", "50"]);
  expect(written.lastManifestStamp).toBe("abc");
  expect(written.diploma).toEqual(diploma);
  expect(written.masterIndex).toBe(true);
});

it("reports a frame from the stored snapshots", () => {
  const { store } = makeStore();
  store.hydrate(four, new Set(["a", "b"]), { sets: null, flags: null });
  expect(store.frameUnlocked("nap-wing")).toBe(true);
  expect(store.frameUnlocked("new-acquisitions")).toBe(false);
});

it("reset clears memory and writes nothing (the wipe already ran)", () => {
  const { store, backend } = makeStore();
  store.hydrate(four, new Set(["a", "b"]), { sets: null, flags: null });
  const writes = backend.writes;

  store.reset();

  expect(store.sets).toEqual({});
  expect(store.flags.milestones).toEqual([]);
  expect(backend.writes).toBe(writes);
});
