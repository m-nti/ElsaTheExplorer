/**
 * Pack draw invariants — test-plan §5.1 (U-PACK-01…14).
 *
 * The rules are PRD F1/F5/F6: four cards (or all, if fewer), no duplicate
 * inside a pack, unseen-first, and a full walk of the collection per lap.
 * Every draw is seeded, so a failure prints a replayable seed.
 */
import { describe, expect, it } from "vitest";
import { drawPack, PACK_SIZE } from "$lib/domain/pack";
import { mulberry32, photoFixture, seenFirst } from "./support/rng";

const EIGHT = photoFixture(8);

function ids(slots: readonly { readonly photoId: string }[]): string[] {
  return slots.map((slot) => slot.photoId);
}

describe("drawPack size and membership", () => {
  it("returns exactly min(4, photos.length) slots (U-PACK-01)", () => {
    for (const count of [0, 1, 2, 3, 4, 5, 6, 500]) {
      const photos = photoFixture(count);
      const result = drawPack(photos, new Set(), { rng: mulberry32(count + 1) });
      expect(result.slots.length, `${count} photos`).toBe(Math.min(4, count));
    }
  });

  it("never repeats a photo inside one pack across 10,000 seeded draws (U-PACK-02)", () => {
    for (let seed = 0; seed < 10_000; seed += 1) {
      const drawn = ids(drawPack(EIGHT, new Set(), { rng: mulberry32(seed) }).slots);
      expect(new Set(drawn).size, `seed ${seed}: ${drawn.join(",")}`).toBe(drawn.length);
    }
  });

  it("only returns ids that exist in the input manifest (U-PACK-03)", () => {
    const known = new Set(EIGHT.map((photo) => photo.id));
    for (let seed = 0; seed < 200; seed += 1) {
      for (const id of ids(drawPack(EIGHT, seenFirst(EIGHT, 3), { rng: mulberry32(seed) }).slots)) {
        expect(known.has(id), `seed ${seed}: invented ${id}`).toBe(true);
      }
    }
  });

  it("yields all four slots unseen when four or more are unseen (U-PACK-04)", () => {
    const seen = seenFirst(EIGHT, 3);
    for (let seed = 0; seed < 100; seed += 1) {
      const drawn = ids(drawPack(EIGHT, seen, { rng: mulberry32(seed) }).slots);
      for (const id of drawn) expect(seen.has(id), `seed ${seed}`).toBe(false);
    }
  });

  it("includes both remaining unseen photos and fills from seen when only two are unseen (U-PACK-05)", () => {
    const seen = seenFirst(EIGHT, 6);
    const unseen = ["elsa-07", "elsa-08"];
    for (let seed = 0; seed < 200; seed += 1) {
      const drawn = ids(drawPack(EIGHT, seen, { rng: mulberry32(seed) }).slots);
      expect(drawn, `seed ${seed}`).toContain(unseen[0]);
      expect(drawn, `seed ${seed}`).toContain(unseen[1]);
      for (const id of drawn) {
        if (!unseen.includes(id)) expect(seen.has(id), `seed ${seed}: ${id} is not seen`).toBe(true);
      }
    }
  });

  it("does not mutate the photos or the seen-set (U-PACK-06)", () => {
    const photos = photoFixture(8);
    const seen = seenFirst(photos, 3);
    const before = [...seen].sort();
    expect(Object.isFrozen(photos)).toBe(true);

    drawPack(photos, seen, { rng: mulberry32(9) });

    expect([...seen].sort()).toEqual(before);
  });

  it("returns [] for an empty manifest without throwing (U-PACK-10)", () => {
    const result = drawPack([], new Set(), { rng: mulberry32(1) });
    expect(result.slots).toEqual([]);
    expect(result.lapComplete).toBe(false);
  });

  it("returns every photo when fewer than four exist, with no placeholders (U-PACK-11)", () => {
    for (const count of [1, 2, 3]) {
      const photos = photoFixture(count);
      const drawn = ids(drawPack(photos, new Set(), { rng: mulberry32(count) }).slots);
      expect(drawn).toHaveLength(count);
      expect(new Set(drawn)).toEqual(new Set(photos.map((photo) => photo.id)));
    }
  });
});

describe("drawPack laps and determinism", () => {
  it("walks the whole binder once per lap and never repeats before the walk ends (U-PACK-07)", () => {
    let seen = new Set<string>();
    let lap = 1;
    let walked: string[] = [];

    for (let pack = 0; pack < 40; pack += 1) {
      const result = drawPack(EIGHT, seen, { rng: mulberry32(pack), lap });
      expect(result.lap, `pack ${pack}`).toBe(lap);
      walked.push(...ids(result.slots));
      for (const id of ids(result.slots)) seen.add(id);

      if (result.lapComplete) {
        expect(new Set(walked).size, `lap ${lap} repeats: ${walked.join(",")}`).toBe(EIGHT.length);
        expect(walked).toHaveLength(EIGHT.length);
        seen = new Set();
        walked = [];
        lap += 1;
      }
    }
  });

  it("flags the boundary exactly on the draw that consumes the last unseen photo (U-PACK-08)", () => {
    const oneBefore = drawPack(EIGHT, seenFirst(EIGHT, 3), { rng: mulberry32(1), lap: 1 });
    expect(oneBefore.lapComplete, "five unseen is not the boundary").toBe(false);

    const boundary = drawPack(EIGHT, seenFirst(EIGHT, 5), { rng: mulberry32(1), lap: 1 });
    expect(boundary.lapComplete, "three unseen is inside the last pack").toBe(true);

    const exact = drawPack(EIGHT, seenFirst(EIGHT, 4), { rng: mulberry32(1), lap: 1 });
    expect(exact.lapComplete, "exactly four unseen fills the pack").toBe(true);

    const nextLap = drawPack(EIGHT, new Set(), { rng: mulberry32(1), lap: 2 });
    expect(nextLap.lap).toBe(2);
    expect(nextLap.lapComplete).toBe(false);
    expect(nextLap.slots).toHaveLength(4);
  });

  it("is edge-triggered: one restart flag per lap, never repeated (U-PACK-09)", () => {
    let seen = new Set<string>();
    let lap = 1;
    let flags = 0;

    for (let pack = 0; pack < 20; pack += 1) {
      const result = drawPack(EIGHT, seen, { rng: mulberry32(pack), lap });
      if (result.lapComplete) {
        flags += 1;
        seen = new Set();
        lap += 1;
      } else {
        for (const id of ids(result.slots)) seen.add(id);
      }
    }

    expect(flags).toBe(10);
    expect(lap).toBe(11);
  });

  it("is deterministic for the same photos, seen-set and seed (U-PACK-12)", () => {
    const seen = seenFirst(EIGHT, 2);
    const first = drawPack(EIGHT, seen, { rng: mulberry32(1234) });
    const second = drawPack(EIGHT, seen, { rng: mulberry32(1234) });
    expect(second).toEqual(first);
  });

  it("produces different orders for different seeds, not a fixed shuffle (U-PACK-13)", () => {
    const orders = new Set<string>();
    for (let seed = 0; seed < 100; seed += 1) {
      orders.add(ids(drawPack(EIGHT, new Set(), { rng: mulberry32(seed) }).slots).join(","));
    }
    expect(orders.size).toBeGreaterThan(1);
  });

  it("keeps the rng call count bounded per draw, independent of catalogue size (U-PACK-14)", () => {
    // Wall-clock is host-dependent and made this case flaky; the property that
    // matters is structural: drawing four cards from four must take the same
    // bounded number of rng calls as drawing four from 500 — no scan-and-draw
    // loop that grows with the catalogue.
    function callsFor(count: number): number {
      const photos = photoFixture(count, () => "common");
      let calls = 0;
      const rng = mulberry32(7);
      drawPack(photos, new Set(), {
        rng: () => {
          calls += 1;
          return rng();
        },
      });
      return calls;
    }

    const small = callsFor(8);
    const large = callsFor(500);
    expect(small).toBeLessThanOrEqual(2 * PACK_SIZE + 1);
    expect(large).toBe(small);
  });
});

describe("drawPack hostile inputs", () => {
  it("treats a non-finite rng value as 0 instead of producing an out-of-range slot", () => {
    const nonFinite = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
    for (const value of nonFinite) {
      const result = drawPack(EIGHT, new Set(), { rng: () => value });
      const drawn = ids(result.slots);
      expect(drawn, String(value)).toHaveLength(PACK_SIZE);
      expect(new Set(drawn).size, String(value)).toBe(drawn.length);
    }
  });

  it("dedupes a manifest that repeats an id, keeping the first record", () => {
    const repeated = [
      { id: "elsa-01", rarityOverride: "common" as const },
      { id: "elsa-01", rarityOverride: "holo" as const },
      ...photoFixture(4).map((photo) => ({ ...photo })),
    ];

    const result = drawPack(repeated, new Set(), { rng: mulberry32(3) });
    const drawn = ids(result.slots);
    expect(drawn).toHaveLength(PACK_SIZE);
    expect(new Set(drawn).size).toBe(PACK_SIZE);
  });

  it("ignores seen ids that are no longer in the manifest (a pruned photo)", () => {
    const photos = photoFixture(8);
    const seen = new Set([...seenFirst(photos, 3), "elsa-99", "elsa-98"]);

    const result = drawPack(photos, seen, { rng: mulberry32(4) });
    expect(result.slots, "stray ids must not shrink the pack").toHaveLength(PACK_SIZE);
    expect(result.lapComplete, "five unseen photos is not the boundary").toBe(false);
    for (const id of ids(result.slots)) {
      expect(seenFirst(photos, 3).has(id), `${id} is a real seen id`).toBe(false);
    }
  });

  it("draws a valid pack when the caller injects no rng (production default)", () => {
    const drawn = ids(drawPack(EIGHT, new Set()).slots);
    expect(drawn).toHaveLength(PACK_SIZE);
    expect(new Set(drawn).size).toBe(PACK_SIZE);
    for (const id of drawn) {
      expect(EIGHT.some((photo) => photo.id === id), `${id} is in the manifest`).toBe(true);
    }
  });
});
