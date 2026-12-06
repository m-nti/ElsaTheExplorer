/**
 * Persistence wipe gate (#27).
 *
 * The reset control's whole promise is "no destructive action without a
 * confirmation" and "the confirmation clears everything". This suite owns the
 * second half: `wipe()` is a namespace sweep, not an allowlist, it is
 * idempotent, it survives a hostile key, and it reports availability instead of
 * pretending a write happened (ADR-0003 §3/§5, test-plan U-PST-13/15/16).
 *
 * The adapter is a fake: `localStorage` is not required in the node project,
 * and the real backend's only contract is the four methods below.
 */
import { describe, expect, it } from "vitest";
import { PersistenceStore, LEGACY_STORAGE_KEYS, STORAGE_KEYS, STORAGE_PREFIX, type StorageLike } from "$lib/io/persistence.svelte";

class FakeStorage implements StorageLike {
  readonly #items = new Map<string, string>();
  readonly #denied = new Set<string>();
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
    if (this.#denied.has(key)) throw new Error(`denied: ${key}`);
    this.#items.delete(key);
  }

  seed(entries: Readonly<Record<string, string>>): void {
    for (const [key, value] of Object.entries(entries)) this.#items.set(key, value);
  }

  denyRemoval(key: string): void {
    this.#denied.add(key);
  }

  keys(): readonly string[] {
    return [...this.#items.keys()].sort();
  }
}

describe("PersistenceStore.wipe", () => {
  it("removes every lucky-elsa.* key, registered or stale, and nothing else", () => {
    const backend = new FakeStorage();
    backend.seed({
      "lucky-elsa.lang.v2": '{"v":2,"data":"en"}',
      "lucky-elsa.sound.v2": '{"v":2,"data":false}',
      "lucky-elsa.seen.v2": '{"v":2,"data":["elsa-01"]}',
      "lucky-elsa.visits.v1": "3",
      "lucky-elsa.stale.v0": "old",
      "lucky-elsa.unknown.v9": "future",
      "lucky-elsa.probe.v1": "1",
      "another.tool.key": "keep",
      "elsa-cache-marker": "keep",
    });
    const store = new PersistenceStore(backend);

    expect(store.wipe()).toBe(7);
    expect(backend.keys()).toEqual(["another.tool.key", "elsa-cache-marker"]);
  });

  it("is idempotent", () => {
    const backend = new FakeStorage();
    backend.seed({ "lucky-elsa.seen.v2": "[]" });
    const store = new PersistenceStore(backend);

    expect(store.wipe()).toBe(1);
    expect(store.wipe()).toBe(0);
  });

  it("keeps clearing after one key refuses removal", () => {
    const backend = new FakeStorage();
    backend.seed({ "lucky-elsa.a.v1": "1", "lucky-elsa.b.v1": "2", "lucky-elsa.c.v1": "3" });
    backend.denyRemoval("lucky-elsa.b.v1");
    const store = new PersistenceStore(backend);

    expect(() => store.wipe()).not.toThrow();
    expect(store.wipe()).toBe(0);
    expect(backend.keys()).toEqual(["lucky-elsa.b.v1"]);
  });

  it("does nothing without a backend", () => {
    const store = new PersistenceStore(null);
    expect(store.wipe()).toBe(0);
    expect(store.available).toBe(false);
  });

  it("reports the namespace it sweeps", () => {
    expect(STORAGE_PREFIX).toBe("lucky-elsa.");
  });
});

describe("PersistenceStore.available", () => {
  it("is true for a working backend and leaves no probe key behind", () => {
    const backend = new FakeStorage();
    const store = new PersistenceStore(backend);

    expect(store.available).toBe(true);
    expect(backend.keys()).toEqual([]);
  });

  it("is false when the probe write throws", () => {
    const backend = new FakeStorage();
    backend.setItem = () => {
      throw new Error("QuotaExceededError");
    };
    const store = new PersistenceStore(backend);

    expect(store.available).toBe(false);
  });

  it("probes once, so a later failure does not flip a working session", () => {
    const backend = new FakeStorage();
    const store = new PersistenceStore(backend);
    expect(store.available).toBe(true);

    backend.setItem = () => {
      throw new Error("QuotaExceededError");
    };
    expect(store.available).toBe(true);
  });

  it("is false in a node environment with no localStorage", () => {
    expect(new PersistenceStore().available).toBe(false);
  });
});

/** The value parsers the production boot uses; kept local so the test asserts on raw data. */
const asText = (raw: unknown): string | null => (typeof raw === "string" ? raw : null);
const asFlag = (raw: unknown): boolean | null => (typeof raw === "boolean" ? raw : null);
const asSeen = (raw: unknown): readonly string[] | null =>
  Array.isArray(raw) && raw.every((entry) => typeof entry === "string") ? raw : null;

function envelope(data: unknown): string {
  return JSON.stringify({ v: 2, data });
}

function snapshot(backend: FakeStorage): Readonly<Record<string, string>> {
  return Object.fromEntries(
    backend.keys().map((key) => [key, backend.getItem(key) ?? ""] as const),
  );
}

describe("PersistenceStore read/write contract (U-PST-01…05)", () => {
  it("writes the v2 envelope for lang, sound and seen (U-PST-01)", () => {
    const backend = new FakeStorage();
    const store = new PersistenceStore(backend);

    store.write("lang", "en");
    store.write("sound", false);
    store.write("seen", ["elsa-01", "elsa-02"]);

    expect(JSON.parse(backend.getItem(STORAGE_KEYS.lang) ?? "null")).toEqual({ v: 2, data: "en" });
    expect(JSON.parse(backend.getItem(STORAGE_KEYS.sound) ?? "null")).toEqual({ v: 2, data: false });
    expect(JSON.parse(backend.getItem(STORAGE_KEYS.seen) ?? "null")).toEqual({
      v: 2,
      data: ["elsa-01", "elsa-02"],
    });
  });

  it("reads v1 bare values leniently and maps them into v2 (U-PST-02, U-PST-06)", () => {
    const backend = new FakeStorage();
    backend.seed({
      [LEGACY_STORAGE_KEYS.lang]: JSON.stringify("en"),
      [LEGACY_STORAGE_KEYS.sound]: JSON.stringify(true),
      [LEGACY_STORAGE_KEYS.seen]: JSON.stringify(["elsa-01", 7, null, "elsa-01", "", "elsa-02"]),
    });
    const store = new PersistenceStore(backend);

    store.migrate();

    expect(JSON.parse(backend.getItem(STORAGE_KEYS.lang) ?? "null")).toEqual({ v: 2, data: "en" });
    expect(JSON.parse(backend.getItem(STORAGE_KEYS.sound) ?? "null")).toEqual({ v: 2, data: true });
    expect(JSON.parse(backend.getItem(STORAGE_KEYS.seen) ?? "null")).toEqual({
      v: 2,
      data: ["elsa-01", "elsa-02"],
    });
    for (const key of Object.values(LEGACY_STORAGE_KEYS)) expect(backend.getItem(key)).toBeNull();
  });

  it("writes v2 before deleting v1, and leaves v1 intact when the v2 write throws (U-PST-03)", () => {
    const backend = new FakeStorage();
    backend.seed({ [LEGACY_STORAGE_KEYS.seen]: JSON.stringify(["elsa-01"]) });
    backend.setItem = () => {
      throw new Error("QuotaExceededError");
    };
    const store = new PersistenceStore(backend);

    expect(() => store.migrate()).not.toThrow();
    expect(backend.getItem(LEGACY_STORAGE_KEYS.seen)).toBe(JSON.stringify(["elsa-01"]));
    expect(backend.getItem(STORAGE_KEYS.seen)).toBeNull();
  });

  it("is idempotent: a second migration produces byte-identical storage (U-PST-04)", () => {
    const backend = new FakeStorage();
    backend.seed({
      [LEGACY_STORAGE_KEYS.lang]: JSON.stringify("de"),
      [LEGACY_STORAGE_KEYS.sound]: JSON.stringify(false),
      [LEGACY_STORAGE_KEYS.seen]: JSON.stringify(["elsa-03"]),
    });
    const store = new PersistenceStore(backend);

    store.migrate();
    const first = snapshot(backend);
    store.migrate();
    expect(snapshot(backend)).toEqual(first);
  });

  it("returns defaults without throwing on corrupt JSON, wrong types and null (U-PST-05)", () => {
    const backend = new FakeStorage();
    backend.seed({
      [STORAGE_KEYS.lang]: "not-json",
      [STORAGE_KEYS.sound]: JSON.stringify({ v: 2, data: "yes" }),
      [STORAGE_KEYS.seen]: JSON.stringify({ v: 2, data: "elsa-01" }),
    });
    const store = new PersistenceStore(backend);

    expect(store.read("lang", asText)).toBeNull();
    expect(store.read("sound", asFlag)).toBeNull();
    expect(store.read("seen", asSeen)).toBeNull();
    expect(() => store.migrate()).not.toThrow();
  });

  it("reads back a 500-id seen array as a set (U-PST-19)", () => {
    const backend = new FakeStorage();
    const store = new PersistenceStore(backend);
    const ids = Array.from({ length: 500 }, (_, index) => `elsa-${index + 1}`);

    store.write("seen", ids);
    const stored = store.read("seen", asSeen);

    expect(stored).not.toBeNull();
    expect(new Set(stored ?? []).size).toBe(500);
  });

  it("degrades to unavailable on a quota failure without throwing (U-PST-16)", () => {
    const backend = new FakeStorage();
    backend.setItem = () => {
      throw new Error("QuotaExceededError");
    };
    const store = new PersistenceStore(backend);

    expect(() => store.write("seen", ["elsa-01"])).not.toThrow();
    expect(store.available).toBe(false);
  });

  it("pins the ratified key register (U-PST-20)", () => {
    expect(STORAGE_KEYS).toEqual({
      lang: "lucky-elsa.lang.v2",
      sound: "lucky-elsa.sound.v2",
      seen: "lucky-elsa.seen.v2",
    });
    expect(LEGACY_STORAGE_KEYS).toEqual({
      lang: "lucky-elsa.lang.v1",
      sound: "lucky-elsa.sound.v1",
      seen: "lucky-elsa.seen.v1",
    });
  });
});

describe("PersistenceStore forward safety and pruning (U-PST-07…12)", () => {
  it("never overwrites a higher envelope version, and reads it as defaults (U-PST-07)", () => {
    const backend = new FakeStorage();
    const future = JSON.stringify({ v: 3, data: "en" });
    backend.seed({
      [STORAGE_KEYS.lang]: future,
      [LEGACY_STORAGE_KEYS.lang]: JSON.stringify("de"),
    });
    const store = new PersistenceStore(backend);

    expect(store.read("lang", asText)).toBeNull();
    store.migrate();
    store.write("lang", "de");
    expect(backend.getItem(STORAGE_KEYS.lang)).toBe(future);
    expect(backend.getItem(LEGACY_STORAGE_KEYS.lang)).toBe(JSON.stringify("de"));
  });

  it("keeps unknown lucky-elsa.* and foreign keys out of migration (U-PST-08/09)", () => {
    const backend = new FakeStorage();
    backend.seed({
      "lucky-elsa.unknown.v9": "future",
      "another.tool.key": "keep",
      [LEGACY_STORAGE_KEYS.sound]: JSON.stringify(true),
    });
    const store = new PersistenceStore(backend);

    store.migrate();

    expect(backend.getItem("lucky-elsa.unknown.v9")).toBe("future");
    expect(backend.getItem("another.tool.key")).toBe("keep");
    expect(backend.getItem(LEGACY_STORAGE_KEYS.sound)).toBeNull();
  });

  it("prunes ids absent from the manifest, keeps present ids and is order-insensitive (U-PST-10)", () => {
    const backend = new FakeStorage();
    const store = new PersistenceStore(backend);
    store.write("seen", ["elsa-03", "gone", "elsa-01", "also-gone"]);

    expect(store.pruneSeen(["elsa-01", "elsa-02", "elsa-03"])).toBe(2);
    expect(store.read("seen", asSeen)).toEqual(["elsa-03", "elsa-01"]);
  });

  it("clears seen when the manifest is empty (U-PST-11)", () => {
    const backend = new FakeStorage();
    const store = new PersistenceStore(backend);
    store.write("seen", ["elsa-01", "elsa-02"]);

    expect(store.pruneSeen([])).toBe(2);
    expect(store.read("seen", asSeen)).toEqual([]);
  });

  it("does not resurrect pruned ids on the next boot (U-PST-12)", () => {
    const backend = new FakeStorage();
    const first = new PersistenceStore(backend);
    first.write("seen", ["elsa-01", "removed"]);
    first.pruneSeen(["elsa-01"]);

    const second = new PersistenceStore(backend);
    second.migrate();
    second.pruneSeen(["elsa-01"]);
    expect(second.read("seen", asSeen)).toEqual(["elsa-01"]);
  });

  it("does nothing without a backend and never throws (U-PST-15)", () => {
    const store = new PersistenceStore(null);
    expect(store.read("seen", asSeen)).toBeNull();
    expect(() => store.write("seen", ["elsa-01"])).not.toThrow();
    expect(() => store.migrate()).not.toThrow();
    expect(store.pruneSeen(["elsa-01"])).toBe(0);
  });

  it("exposes the v2 key register and a clean reset target", () => {
    const backend = new FakeStorage();
    backend.seed({
      [STORAGE_KEYS.seen]: envelope(["elsa-01"]),
      "lucky-elsa.unknown.v1": "stale",
      "another.tool.key": "keep",
    });
    const store = new PersistenceStore(backend);

    expect(store.wipe()).toBe(2);
    expect(store.read("seen", asSeen)).toBeNull();
    expect(backend.getItem("another.tool.key")).toBe("keep");
  });
});

describe("PersistenceStore.readEvent flags (B3 Zuwachs)", () => {
  const asFlags = (raw: unknown): { lastManifestStamp?: string } | null =>
    typeof raw === "object" && raw !== null && !Array.isArray(raw)
      ? (raw as { lastManifestStamp?: string })
      : null;

  it("reads the bare .v1 flags payload and never unwraps an envelope", () => {
    const backend = new FakeStorage();
    backend.seed({
      "lucky-elsa.flags.v1": JSON.stringify({ lastManifestStamp: "2026-11-01T00:00:00.000Z" }),
    });
    const store = new PersistenceStore(backend);
    expect(store.readEvent("flags", asFlags)?.lastManifestStamp).toBe(
      "2026-11-01T00:00:00.000Z",
    );

    // The bare shape wins: an envelope is returned as written, not unwrapped.
    const wrapped = { v: 1, data: { lastManifestStamp: "2026-10-01T00:00:00.000Z" } };
    backend.seed({ "lucky-elsa.flags.v1": JSON.stringify(wrapped) });
    expect(store.readEvent("flags", (raw) => raw)).toEqual(wrapped);
    expect(store.readEvent("flags", asFlags)?.lastManifestStamp).toBeUndefined();
  });

  it("returns null for malformed JSON, a throwing parser or no storage", () => {
    const backend = new FakeStorage();
    backend.seed({ "lucky-elsa.flags.v1": "not-json" });
    const store = new PersistenceStore(backend);

    expect(store.readEvent("flags", asFlags)).toBeNull();
    backend.seed({ "lucky-elsa.flags.v1": JSON.stringify({ lastManifestStamp: "x" }) });
    expect(
      store.readEvent("flags", () => {
        throw new Error("parser");
      }),
    ).toBeNull();
    expect(new PersistenceStore(null).readEvent("flags", asFlags)).toBeNull();
  });
});
