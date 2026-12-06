import { expect, it } from "vitest";
import { CollectionStore } from "$lib/stores/collection.svelte";

it("batch-marks unseen ids once and reports the new count", () => {
  const store = new CollectionStore();
  expect(store.markSeenBatch(["a", "b", "a"])).toBe(2);
  expect(store.markSeenBatch(["b", "c"])).toBe(1);
  expect([...store.seen].sort()).toEqual(["a", "b", "c"]);
});
