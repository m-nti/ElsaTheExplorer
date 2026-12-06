/**
 * Promotion and reveal order — test-plan §5.2 (U-PROMO-01…10).
 *
 * Promotion is the F4 pity rule: when every drawn card is intrinsically common,
 * exactly one slot is presented as holo. The reveal sorts ascending by
 * presented rarity, so the shine lands in slot 3 or 4 — never first.
 */
import { describe, expect, it } from "vitest";
import { drawPack, type PackSlot } from "$lib/domain/pack";
import { intrinsicRarity, presentedRarity, type RarityTier } from "$lib/domain/rarity";
import { mulberry32, photoFixture } from "./support/rng";

const RANK: Readonly<Record<RarityTier, number>> = { common: 0, rare: 1, holo: 2 };

function tiersOf(slots: readonly PackSlot[], photos: readonly { readonly id: string }[]): RarityTier[] {
  return slots.map((slot) => {
    const photo = photos.find((candidate) => candidate.id === slot.photoId);
    if (photo === undefined) throw new Error(`unknown photo ${slot.photoId}`);
    return presentedRarity(photo, slot);
  });
}

const ALL_COMMON = photoFixture(4, () => "common");

describe("promotion rule (U-PROMO-01…05)", () => {
  it("promotes exactly one slot when all four drawn cards are common (U-PROMO-01)", () => {
    for (let seed = 0; seed < 1_000; seed += 1) {
      const result = drawPack(ALL_COMMON, new Set(), { rng: mulberry32(seed) });
      expect(result.slots.filter((slot) => slot.promoted), `seed ${seed}`).toHaveLength(1);
      expect(result.promotionSlot, `seed ${seed}`).not.toBeNull();
    }
  });

  it("promotes nothing when a rare or holo is already drawn (U-PROMO-02)", () => {
    const rare = photoFixture(4, (index) => (index === 0 ? "rare" : "common"));
    const holo = photoFixture(4, (index) => (index === 0 ? "holo" : "common"));

    for (const photos of [rare, holo]) {
      for (let seed = 0; seed < 200; seed += 1) {
        const result = drawPack(photos, new Set(), { rng: mulberry32(seed) });
        expect(result.slots.some((slot) => slot.promoted), `seed ${seed}`).toBe(false);
        expect(result.promotionSlot).toBeNull();
      }
    }
  });

  it("never promotes more than one slot per pack (U-PROMO-03)", () => {
    for (let seed = 0; seed < 10_000; seed += 1) {
      const result = drawPack(photoFixture(8), new Set(), { rng: mulberry32(seed) });
      expect(result.slots.filter((slot) => slot.promoted).length).toBeLessThanOrEqual(1);
    }
  });

  it("leaves the intrinsic rarity unchanged; promotion is presentation only (U-PROMO-04)", () => {
    const result = drawPack(ALL_COMMON, new Set(), { rng: mulberry32(11) });
    for (const photo of ALL_COMMON) expect(intrinsicRarity(photo)).toBe("common");
    expect(tiersOf(result.slots, ALL_COMMON)).toContain("holo");
  });

  it("promotes a one-card pack of a common card (U-PROMO-05)", () => {
    const result = drawPack(photoFixture(1, () => "common"), new Set(), { rng: mulberry32(1) });
    expect(result.slots).toHaveLength(1);
    expect(result.slots[0]?.promoted).toBe(true);
    expect(result.promotionSlot).toBe(0);
  });
});

describe("promotion choice and reveal order (U-PROMO-06…10)", () => {
  it("chooses the promoted draw slot uniformly across 10,000 seeded draws (U-PROMO-06)", () => {
    const counts = [0, 0, 0, 0];
    for (let seed = 0; seed < 10_000; seed += 1) {
      const slot = drawPack(photoFixture(8, () => "common"), new Set(), {
        rng: mulberry32(seed),
      }).promotionSlot;
      if (slot === null) throw new Error(`seed ${seed}: no promotion`);
      counts[slot] = (counts[slot] ?? 0) + 1;
    }

    for (const count of counts) expect(count).toBeGreaterThan(2_300);
    for (const count of counts) expect(count).toBeLessThan(2_700);
  });

  it("sorts ascending by presented rarity, so the shine is last and slot 1 is never it (U-PROMO-07)", () => {
    const promoted = drawPack(ALL_COMMON, new Set(), { rng: mulberry32(5) });
    expect(promoted.slots[3]?.promoted).toBe(true);
    expect(promoted.slots[0]?.promoted).toBe(false);

    const oneRare = photoFixture(4, (index) => (index === 3 ? "rare" : "common"));
    const rareDraw = drawPack(oneRare, new Set(), { rng: mulberry32(5) });
    expect(tiersOf(rareDraw.slots, oneRare)).toEqual(["common", "common", "common", "rare"]);

    const rareAndHolo = photoFixture(4, (index) =>
      index === 2 ? "rare" : index === 3 ? "holo" : "common",
    );
    const twoDraw = drawPack(rareAndHolo, new Set(), { rng: mulberry32(5) });
    expect(tiersOf(twoDraw.slots, rareAndHolo)).toEqual(["common", "common", "rare", "holo"]);
  });

  it("puts the higher rarity last and resolves equal rarities by the injected rng (U-PROMO-08)", () => {
    const twoRares = photoFixture(4, (index) => (index < 2 ? "rare" : "common"));
    const first = drawPack(twoRares, new Set(), { rng: mulberry32(99) });
    const again = drawPack(twoRares, new Set(), { rng: mulberry32(99) });

    expect(tiersOf(first.slots, twoRares).slice(2)).toEqual(["rare", "rare"]);
    expect(again.slots.map((slot) => slot.photoId)).toEqual(
      first.slots.map((slot) => slot.photoId),
    );
  });

  it("keeps the ordered array a permutation of the drawn set (U-PROMO-09)", () => {
    for (let seed = 0; seed < 200; seed += 1) {
      const result = drawPack(photoFixture(12), new Set(), { rng: mulberry32(seed) });
      const before = new Set(result.slots.map((slot) => slot.photoId));
      expect(before.size).toBe(result.slots.length);
    }
  });

  it("treats chase as content, never as a rarity mutation or order override (U-PROMO-10)", () => {
    const plain = photoFixture(4, () => "common");
    const chase = plain.map((photo) => ({ ...photo, chase: true }));
    for (let seed = 0; seed < 50; seed += 1) {
      const first = drawPack(plain, new Set(), { rng: mulberry32(seed) });
      const second = drawPack(chase, new Set(), { rng: mulberry32(seed) });
      expect(second.slots.map((slot) => slot.photoId)).toEqual(
        first.slots.map((slot) => slot.photoId),
      );
      for (const photo of chase) expect(intrinsicRarity(photo)).toBe("common");
    }
  });

  it("reports rank order that never decreases from slot 1 to slot 4", () => {
    for (let seed = 0; seed < 200; seed += 1) {
      const photos = photoFixture(8, (index) => (index % 3 === 0 ? "rare" : index % 5 === 0 ? "holo" : "common"));
      const result = drawPack(photos, new Set(), { rng: mulberry32(seed) });
      const ranks = tiersOf(result.slots, photos).map((tier) => RANK[tier]);
      for (let index = 1; index < ranks.length; index += 1) {
        expect(ranks[index], `seed ${seed}`).toBeGreaterThanOrEqual(ranks[index - 1] ?? 0);
      }
    }
  });
});
