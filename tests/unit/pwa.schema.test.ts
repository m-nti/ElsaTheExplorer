/**
 * U-PWA-08: every runtime cache name derives from one schema constant, the
 * precache name derives from the build hash instead, and a snapshot from an
 * older schema is discarded rather than read.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CACHE_SCHEMA,
  COLLECTION_CACHE,
  DATA_CACHES,
  DERIVATIVE_SIZES,
  LARGE_CACHE,
  NEVER_CACHED_QUERY_KEYS,
  PRECACHE_PREFIX,
  TILE_CACHE,
  dataCacheNames,
  isCurrentSnapshot,
  parseManifestBody,
  precacheCacheName,
} from "$lib/pwa/schema";

describe("pwa schema", () => {
  it("derives every runtime name from the schema and never the precache name", () => {
    expect(dataCacheNames(2)).toEqual({
      collection: "elsa-cat-v2",
      tile: "elsa-img-tile-v2",
      large: "elsa-img-large-v2",
    });
    expect(dataCacheNames(1)).toEqual({
      collection: COLLECTION_CACHE,
      tile: TILE_CACHE,
      large: LARGE_CACHE,
    });
    expect(precacheCacheName("abc123")).toBe("elsa-precache-abc123");
    expect(PRECACHE_PREFIX).toBe("elsa-precache-");
  });

  it("enumerates exactly the three data caches, all elsa-prefixed", () => {
    expect(DATA_CACHES).toEqual([COLLECTION_CACHE, TILE_CACHE, LARGE_CACHE]);
    expect(DATA_CACHES).toEqual(Object.values(dataCacheNames(CACHE_SCHEMA)));
    for (const name of DATA_CACHES) expect(name.startsWith("elsa-")).toBe(true);
    expect(DATA_CACHES.some((name) => name.startsWith(PRECACHE_PREFIX))).toBe(false);
  });

  it("uses the schema-derived DATA_CACHES in the worker's activate allowlist", () => {
    const worker = readFileSync(new URL("../../src/sw/sw.ts", import.meta.url), "utf8");
    expect(worker).toContain("DATA_CACHES");
    expect(worker).not.toMatch(/dataCacheNames\(\s*\d+\s*\)/);
  });

  it("exports the never-cached list and the rendition ladder once", () => {
    expect([...NEVER_CACHED_QUERY_KEYS]).toEqual(["download", "view", "capabilities", "thumb"]);
    expect([...DERIVATIVE_SIZES]).toEqual(["tile", "pack", "detail"]);
  });

  it("refuses a body that is not a manifest", () => {
    expect(parseManifestBody("{}")).toBeNull();
    expect(parseManifestBody('{"photos":{}}')).toBeNull();
    expect(parseManifestBody('{"photos":[]}')).toBeNull();
    expect(parseManifestBody('{"generated":"x","photos":[{"id":1}]}')).toBeNull();
    expect(parseManifestBody("not json")).toBeNull();
    expect(parseManifestBody(readFileSync("photos.json", "utf8"))?.photos).toEqual([]);
  });

  it("keeps only string ids from a valid body", () => {
    expect(parseManifestBody('{"generated":"g","photos":[{"id":"a","x":1},{"id":"b"}]}')).toEqual({
      generated: "g",
      photos: [{ id: "a" }, { id: "b" }],
    });
  });

  it("accepts only a current snapshot with a parseable body", () => {
    const snapshot = {
      schema: CACHE_SCHEMA,
      generated: "2026-12-06T10:00:00Z",
      fetchedAt: 1,
      body: '{"generated":"2026-12-06T10:00:00Z","photos":[]}',
    };
    expect(isCurrentSnapshot(snapshot)).toBe(true);
    expect(isCurrentSnapshot({ ...snapshot, schema: CACHE_SCHEMA - 1 })).toBe(false);
    expect(isCurrentSnapshot({ ...snapshot, body: "{}" })).toBe(false);
    expect(isCurrentSnapshot({ ...snapshot, fetchedAt: "1" })).toBe(false);
    expect(isCurrentSnapshot({ ...snapshot, generated: 1 })).toBe(false);
    expect(isCurrentSnapshot(null)).toBe(false);
  });
});
