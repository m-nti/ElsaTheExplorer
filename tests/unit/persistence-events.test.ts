/**
 * Event-key contract (#16, ADR-0003 §1): `sets.v1` / `flags.v1` are
 * self-describing bare payloads. The key suffix is the version, so the adapter
 * must not wrap them in the `{v,data}` envelope and must not unwrap one.
 */
import { expect, it } from "vitest";
import { EVENT_STORAGE_KEYS, PersistenceStore, STORAGE_KEYS, parseSeenIds } from "$lib/io/persistence.svelte";

const FLAGS = { milestones: [], lastManifestStamp: "", diploma: null, masterIndex: false };

/** The four `Storage` methods plus a write counter and a seed helper. */
class FakeStorage {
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

  seed(entries: Readonly<Record<string, string>>): void {
    for (const [key, value] of Object.entries(entries)) this.#items.set(key, value);
  }
}

it("writes a bare payload, not an envelope, into the .v1 event key", () => {
  const backend = new FakeStorage();
  const store = new PersistenceStore(backend);
  expect(store.writeEvent("flags", FLAGS)).toBe(true);
  expect(backend.getItem("lucky-elsa.flags.v1")).toBe(JSON.stringify(FLAGS));
  expect(backend.getItem("lucky-elsa.flags.v2")).toBeNull();
});

it("does not unwrap an envelope written into an event key", () => {
  const backend = new FakeStorage();
  backend.seed({ "lucky-elsa.sets.v1": '{"v":2,"data":{}}' });
  const store = new PersistenceStore(backend);
  expect(store.readEvent("sets", (raw) => Object.keys(raw as object))).toEqual(["v", "data"]);
});

it("returns null for malformed JSON and for an unavailable backend", () => {
  const backend = new FakeStorage();
  backend.seed({ "lucky-elsa.sets.v1": "not json" });
  expect(new PersistenceStore(backend).readEvent("sets", (raw) => raw)).toBeNull();
  expect(new PersistenceStore(null).readEvent("sets", (raw) => raw)).toBeNull();
  expect(new PersistenceStore(null).writeEvent("sets", {})).toBe(false);
});

it("pins the ratified key names (U-PST-20)", () => {
  expect(STORAGE_KEYS).toEqual({
    lang: "lucky-elsa.lang.v2",
    sound: "lucky-elsa.sound.v2",
    seen: "lucky-elsa.seen.v2",
  });
  expect(EVENT_STORAGE_KEYS).toEqual({
    sets: "lucky-elsa.sets.v1",
    flags: "lucky-elsa.flags.v1",
  });
});

it("parseSeenIds drops non-strings and keeps a clean list", () => {
  expect(parseSeenIds(["a", 2, null, "b"])).toBeNull();
  expect(parseSeenIds(["a", "b"])).toEqual(["a", "b"]);
  expect(parseSeenIds("a")).toBeNull();
});
