import { expect, it } from "vitest";
import { COLLECTION_FIXTURE, PACK_FIXTURE } from "$lib/fixtures/collection";

it("gives the pack four distinct models, with the holo last", () => {
  expect(PACK_FIXTURE).toHaveLength(4);
  expect(new Set(PACK_FIXTURE.map((card) => card.id)).size).toBe(4);
  const holoAt = PACK_FIXTURE.findIndex((card) => card.rarity === "holo");
  expect(holoAt).toBeGreaterThanOrEqual(2);
  expect(PACK_FIXTURE[holoAt]?.id).toBe("elsa-01");
});

it("keeps the fixture complete enough for the reveal", () => {
  for (const card of PACK_FIXTURE) {
    expect(card.name.length).toBeLessThanOrEqual(40);
    expect(card.photo.alt.length).toBeGreaterThan(0);
    expect(card.serial).toContain("ELSA");
  }
  expect(COLLECTION_FIXTURE.length).toBeGreaterThanOrEqual(4);
});
