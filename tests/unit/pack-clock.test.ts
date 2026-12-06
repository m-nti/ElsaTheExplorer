import { expect, it } from "vitest";
import { REVEAL_BUDGET_MS, revealClock } from "$lib/domain/pack-clock";

it("composes the §10.1 clock exactly", () => {
  const clock = revealClock(4);
  expect(clock.enter).toEqual([0, 807, 1447, 2087]);
  expect(clock.settle).toEqual([300, 1107, 1747, 2387]);
  expect(clock.dolly).toEqual([560, 1200, 1840]);
  expect(clock.cameraArrival).toEqual([0, 940, 1580, 2220]);
  expect(clock.pullbackStart).toBe(2387);
  expect(clock.pullbackEnd).toBe(3147);
  expect(clock.tileStart).toBe(2478);
  expect(clock.lastTileSettle).toBe(2858);
  expect(clock.fullySettled).toBe(3287);
});

it("keeps the pull-back inside the 3.2 s gate", () => {
  expect(revealClock(4).pullbackEnd).toBeLessThanOrEqual(REVEAL_BUDGET_MS);
  expect(revealClock(3).pullbackEnd).toBeLessThanOrEqual(REVEAL_BUDGET_MS);
  expect(revealClock(1).pullbackEnd).toBe(1060);
});
