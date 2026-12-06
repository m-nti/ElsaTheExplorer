import { expect, it } from "vitest";
import { rovingTarget } from "$lib/domain/pack-nav";

it("wraps left and right inside the 2 × 2 row", () => {
  expect(rovingTarget(0, "ArrowRight", 4, 2)).toBe(1);
  expect(rovingTarget(1, "ArrowRight", 4, 2)).toBe(0);
  expect(rovingTarget(2, "ArrowLeft", 4, 2)).toBe(3);
});

it("jumps a row in the 2 × 2 and does nothing in the single row", () => {
  expect(rovingTarget(0, "ArrowDown", 4, 2)).toBe(2);
  expect(rovingTarget(2, "ArrowUp", 4, 2)).toBe(0);
  expect(rovingTarget(2, "ArrowUp", 4, 4)).toBe(2);
  expect(rovingTarget(0, "ArrowDown", 4, 4)).toBe(0);
});
