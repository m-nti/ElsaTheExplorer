/**
 * Rarity single source of truth — test-plan §5.3 (U-RAR-01…17).
 *
 * Rarity belongs to the photo: `fnv1a(id#rarity) % 100` with the ratified
 * 64/88 thresholds, or a valid manifest override. A pack promotion is a
 * presentation flag on a slot, never a copied or mutated photo record. This is
 * the regression suite for v1's copy bug.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { binderCardView, packCardView } from "$lib/domain/cardview";
import { drawPack } from "$lib/domain/pack";
import {
  fnv1a,
  HOLO_THRESHOLD,
  intrinsicRarity,
  presentedRarity,
  RARE_THRESHOLD,
  rarityFromRoll,
  rarityRoll,
  type RaritySource,
} from "$lib/domain/rarity";
import { mulberry32, photoFixture, seenFirst } from "./support/rng";

const RARITY_SOURCE = readFileSync(
  new URL("../../src/lib/domain/rarity.ts", import.meta.url),
  "utf8",
);

function source(id: string, rarityOverride: string | null = null): RaritySource {
  return { id, rarityOverride };
}

describe("intrinsicRarity is a pure function of id and override (U-RAR-01…05)", () => {
  it("pins the FNV-1a hash and the roll (U-RAR-03)", () => {
    expect(fnv1a("")).toBe(2_166_136_261);
    expect(fnv1a("a")).toBe(3_826_002_220);
    expect(rarityRoll("elsa-01")).toBe(74);
    expect(RARE_THRESHOLD).toBe(64);
    expect(HOLO_THRESHOLD).toBe(88);
  });

  it("maps the threshold boundaries exactly (U-RAR-03)", () => {
    expect(rarityFromRoll(0)).toBe("common");
    expect(rarityFromRoll(63)).toBe("common");
    expect(rarityFromRoll(64)).toBe("rare");
    expect(rarityFromRoll(87)).toBe("rare");
    expect(rarityFromRoll(88)).toBe("holo");
    expect(rarityFromRoll(99)).toBe("holo");
  });

  it("returns the same rarity for the same id across 10,000 calls and a module reload (U-RAR-02)", async () => {
    const photo = source("elsa-42");
    const expected = intrinsicRarity(photo);
    for (let call = 0; call < 10_000; call += 1) {
      expect(intrinsicRarity(photo)).toBe(expected);
    }

    vi.resetModules();
    const reloaded = await import("$lib/domain/rarity");
    expect(reloaded.intrinsicRarity(photo)).toBe(expected);
  });

  it("lets a valid override win for common, rare and holo (U-RAR-04)", () => {
    for (const tier of ["common", "rare", "holo"] as const) {
      expect(intrinsicRarity(source("elsa-01", tier))).toBe(tier);
    }
  });

  it("falls back to the hash for empty, null, undefined or invalid overrides (U-RAR-05)", () => {
    const hashed = intrinsicRarity(source("elsa-01"));
    for (const override of ["", null, "epic", "HOLO", " rare "]) {
      expect(intrinsicRarity(source("elsa-01", override))).toBe(hashed);
    }
    expect(intrinsicRarity({ id: "elsa-01" })).toBe(hashed);
  });
});

describe("presentedRarity is pack-scoped (U-RAR-06…09)", () => {
  const rare = source("elsa-01");

  it("with no slot equals the intrinsic rarity (U-RAR-06)", () => {
    expect(presentedRarity(rare, null)).toBe(intrinsicRarity(rare));
  });

  it("is holo when the slot is promoted (U-RAR-07)", () => {
    expect(presentedRarity(rare, { promoted: true })).toBe("holo");
  });

  it("is intrinsic when the slot is not promoted (U-RAR-08)", () => {
    expect(presentedRarity(rare, { promoted: false })).toBe(intrinsicRarity(rare));
  });

  it("never downgrades a rare card when defensively promoted (U-RAR-09)", () => {
    expect(presentedRarity(source("elsa-01", "rare"), { promoted: true })).toBe("holo");
  });
});

describe("the binder never sees a pack promotion (U-RAR-10…15)", () => {
  it("keeps a promoted common card common in the binder while the pack shows holo (U-RAR-10)", () => {
    const photos = photoFixture(12);
    let sawPromotion = false;

    for (let seed = 0; seed < 200; seed += 1) {
      const result = drawPack(photos, seenFirst(photos, 4), { rng: mulberry32(seed) });
      for (const [index, slot] of result.slots.entries()) {
        const photo = photos.find((candidate) => candidate.id === slot.photoId);
        expect(photo, `seed ${seed}: ${slot.photoId}`).toBeDefined();
        if (photo === undefined) continue;

        const binder = binderCardView(photo);
        expect(binder.photoId, `seed ${seed}`).toBe(slot.photoId);
        expect(Object.keys(binder).sort(), `seed ${seed}`).toEqual(["photoId", "rarity"]);

        if (slot.promoted) {
          sawPromotion = true;
          // The promotion exists only on the slot: the binder still reports the
          // photo's intrinsic tier, the pack view reports holo.
          expect(binder.rarity, `seed ${seed}: promotion leaked into the binder`).not.toBe("holo");
          expect(binder.rarity).toBe(intrinsicRarity(photo));
          expect(packCardView(slot, index, photos)?.rarity).toBe("holo");
        } else {
          expect(binder.rarity, `seed ${seed}`).toBe(packCardView(slot, index, photos)?.rarity);
        }
      }
    }

    expect(sawPromotion, "the sample must include a promoted pack").toBe(true);
  });

  it("does not let promotion survive packs.clear(): the binder ignores every slot (U-RAR-11)", () => {
    const photos = photoFixture(8, () => "common");
    const result = drawPack(photos, new Set(), { rng: mulberry32(7) });
    expect(result.slots.some((slot) => slot.promoted)).toBe(true);

    for (const photo of photos) expect(binderCardView(photo).rarity).toBe("common");
  });

  it("works on a frozen PhotoRecord (U-RAR-12)", () => {
    const record = Object.freeze(source("elsa-01", "rare"));
    expect(Object.isFrozen(record)).toBe(true);
    expect(Reflect.set(record, "id", "mutated")).toBe(false);
    expect(intrinsicRarity(record)).toBe("rare");
  });

  it("leaves a snapshot of the whole photos array unchanged after 1,000 draws (U-RAR-13)", () => {
    const photos = photoFixture(20);
    const before = JSON.stringify(photos);
    for (let seed = 0; seed < 1_000; seed += 1) {
      drawPack(photos, seenFirst(photos, seed % 20), { rng: mulberry32(seed) });
    }
    expect(JSON.stringify(photos)).toBe(before);
  });

  it("returns slots with exactly photoId and promoted (U-RAR-14)", () => {
    const result = drawPack(photoFixture(4, () => "common"), new Set(), { rng: mulberry32(1) });
    for (const slot of result.slots) {
      expect(Object.keys(slot).sort()).toEqual(["photoId", "promoted"]);
    }
  });

  it("resolves packCardView by id and reports the presented rarity, without cloning (U-RAR-15)", () => {
    const photos = photoFixture(8, () => "common");
    const result = drawPack(photos, new Set(), { rng: mulberry32(3) });
    for (const [index, slot] of result.slots.entries()) {
      const view = packCardView(slot, index, photos);
      expect(view?.photoId).toBe(slot.photoId);
      expect(view?.index).toBe(index + 1);
      const photo = photos.find((candidate) => candidate.id === slot.photoId);
      expect(view?.rarity).toBe(photo ? presentedRarity(photo, slot) : undefined);
      expect(view && Object.keys(view).sort()).toEqual(["index", "photoId", "rarity"]);
    }
  });

  it("returns null for a slot whose photo is no longer in the collection (U-RAR-15)", () => {
    const photos = photoFixture(4);
    const view = packCardView({ photoId: "elsa-99", promoted: false }, 0, photos);
    expect(view).toBeNull();
  });
});

describe("rarity stays one source (U-RAR-16…17)", () => {
  it("keeps every rarity label out of rarity.ts — labels live in the token table (U-RAR-16)", () => {
    expect(RARITY_SOURCE).not.toMatch(/Häufig|Selten|Holo-Pracht|Common|Rare|Holo splendor/);
  });

  it("can reach every tier from real ids, so no enum branch is dead (U-RAR-17)", () => {
    const tiers = new Set<string>();
    for (let index = 1; index <= 500; index += 1) {
      tiers.add(intrinsicRarity(source(`elsa-${String(index).padStart(2, "0")}`)));
    }
    expect([...tiers].sort()).toEqual(["common", "holo", "rare"]);
  });
});
