/**
 * U-PWA-05 / U-PWA-07: the byte budgets are one typed source.
 *
 * The fixture is the `.mjs` gates' copy of the same numbers (they run without a
 * TypeScript loader), so the parity test fails in both directions: a new
 * rendition or a changed ceiling on either side is red.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LIMITS, ceilingFor, poolFor, type PoolName, type Rendition } from "$lib/pwa/limits";

function toFixture(limits: typeof LIMITS) {
  return {
    renditions: limits.renditionBytes,
    slackBytes: limits.slackBytes,
    pools: limits.pools,
    snapshot: { bytes: limits.snapshotBytes, entries: limits.snapshotEntries },
    precacheBytes: limits.precacheBytes,
    workerBytes: limits.workerBytes,
    deviceBytes: limits.deviceBytes,
  };
}

describe("pwa limits", () => {
  it("places the ceiling exactly at ceiling + slack", () => {
    expect(ceilingFor("tile", "jpeg")).toBe(63_192);
    expect(ceilingFor("detail", "webp")).toBe(158_192);
  });

  it("routes pack and detail to the large pool, tile to its own", () => {
    const renditions: readonly Rendition[] = ["tile", "pack", "detail"];
    const pools: readonly PoolName[] = renditions.map(poolFor);
    expect(pools).toEqual(["tile", "large", "large"]);
  });

  it("pins the four pool and device numbers", () => {
    expect(LIMITS.pools).toEqual({
      tile: { entries: 400, bytes: 20_971_520 },
      large: { entries: 200, bytes: 33_554_432 },
    });
    expect(LIMITS.deviceBytes).toBe(57_032_704);
  });

  it("keeps the precache, worker and snapshot ceilings", () => {
    expect(LIMITS.precacheBytes).toBe(409_600);
    expect(LIMITS.workerBytes).toBe(25_600);
    expect(LIMITS.snapshotBytes).toBe(2_097_152);
    expect(LIMITS.snapshotEntries).toBe(2);
  });

  it("matches tests/fixtures/image-budgets.json in both directions", () => {
    const fixture = JSON.parse(readFileSync("tests/fixtures/image-budgets.json", "utf8"));
    expect(fixture).toEqual(toFixture(LIMITS));
  });

  it("declares every rendition in both formats", () => {
    expect(Object.keys(LIMITS.renditionBytes).sort()).toEqual(["detail", "pack", "tile"]);
    for (const rendition of ["tile", "pack", "detail"] as const) {
      expect(LIMITS.renditionBytes[rendition].jpeg).toBeGreaterThan(0);
      expect(LIMITS.renditionBytes[rendition].webp).toBeGreaterThan(0);
    }
  });
});
