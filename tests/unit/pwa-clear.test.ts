/**
 * U-PWA reset: the cache action deletes every `elsa-cat-*` / `elsa-img-*` cache
 * and the IDB index, never the precache, and one refusal does not abort the rest
 * (ADR-0009 §9).
 */
import { describe, expect, it } from "vitest";
import { clearAppData, pickDataCaches } from "$lib/pwa/clearCaches";

describe("clear offline data", () => {
  it("selects only the data caches", () => {
    expect(
      pickDataCaches([
        "elsa-precache-abc",
        "elsa-cat-v1",
        "elsa-img-tile-v1",
        "elsa-img-large-v1",
        "other",
      ]),
    ).toEqual(["elsa-cat-v1", "elsa-img-tile-v1", "elsa-img-large-v1"]);
  });

  it("clears the data caches and the index, keeping the shell", async () => {
    const deleted: string[] = [];
    const idb: string[] = [];
    const result = await clearAppData({
      caches: {
        keys: async () => ["elsa-precache-abc", "elsa-cat-v1", "elsa-img-tile-v1", "other"],
        delete: async (name) => {
          deleted.push(name);
          return true;
        },
      },
      idb: {
        delete: async (name) => {
          idb.push(name);
        },
      },
    });
    expect(deleted).toEqual(["elsa-cat-v1", "elsa-img-tile-v1"]);
    expect(idb).toEqual(["elsa-cache-index"]);
    expect(result.caches).toEqual(["elsa-cat-v1", "elsa-img-tile-v1"]);
    expect(result.removed).toBe(3);
  });

  it("keeps going when one cache or the index delete rejects", async () => {
    const deleted: string[] = [];
    const result = await clearAppData({
      caches: {
        keys: async () => ["elsa-cat-v1", "elsa-img-tile-v1"],
        delete: async (name) => {
          if (name === "elsa-cat-v1") throw new Error("refused");
          deleted.push(name);
          return true;
        },
      },
      idb: {
        delete: async () => {
          throw new Error("blocked");
        },
      },
    });
    expect(deleted).toEqual(["elsa-img-tile-v1"]);
    expect(result.caches).toEqual(["elsa-cat-v1", "elsa-img-tile-v1"]);
    expect(result.removed).toBe(1);
  });
});
