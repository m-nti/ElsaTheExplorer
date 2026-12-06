/**
 * Collection hydration (#14): the stage's counts must survive a manifest load.
 *
 * `hydrate` used to replace the reactive set, which left `$derived` readers on
 * the old instance and showed "0 von 8" after a returning visitor loaded. The
 * fix mutates the live set; this test pins the contents, and the entrance e2e
 * pins the reactivity.
 */
import { describe, expect, it } from "vitest";
import { CollectionStore } from "$lib/stores/collection.svelte";

describe("CollectionStore.hydrate", () => {
  it("replaces the seen set and the total", () => {
    const store = new CollectionStore();
    store.markSeen("old");

    store.hydrate(["a", "b"], 8);

    expect(store.has("old")).toBe(false);
    expect(store.has("a")).toBe(true);
    expect(store.count).toBe(2);
    expect(store.total).toBe(8);
  });

  it("reset clears the set and the total", () => {
    const store = new CollectionStore();
    store.hydrate(["a"], 8);

    store.reset();

    expect(store.count).toBe(0);
    expect(store.total).toBe(0);
    expect(store.has("a")).toBe(false);
  });
});
