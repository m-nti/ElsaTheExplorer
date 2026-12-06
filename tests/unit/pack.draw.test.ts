/**
 * Pack draw invariants — test-plan §5.1 (U-PACK-01…14).
 *
 * The rules are PRD F1/F5/F6: four cards (or all, if fewer), no duplicate
 * inside a pack, unseen-first, and a full walk of the collection per lap.
 * Every draw is seeded, so a failure prints a replayable seed.
 */
import { describe, expect, it } from "vitest";
import { drawPack } from "$lib/domain/pack";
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

  it("stays linear-ish: 500 photos × 200 draws under 250 ms (U-PACK-14)", () => {
    const photos = photoFixture(500);
    const started = performance.now();
    for (let seed = 0; seed < 200; seed += 1) {
      drawPack(photos, new Set(), { rng: mulberry32(seed) });
    }
    expect(performance.now() - started).toBeLessThan(250);
  });
});
