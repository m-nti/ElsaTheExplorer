import { describe, expect, it } from "vitest";
import { classifyGesture, nextFace } from "$lib/domain/card-gesture";

describe("card gesture ladder (card-detail §5.3 B)", () => {
  it.each([
    [0, 0, { kind: "tap" }],
    [7, 7, { kind: "tap" }],
    [8, 0, { kind: "tilt" }],
    [39, 0, { kind: "tilt" }],
    [40, 0, { kind: "navigate", delta: 1 }],
    [-40, 0, { kind: "navigate", delta: -1 }],
    [0, 45, { kind: "tilt" }],
    [44, 45, { kind: "tilt" }],
    [45, 44, { kind: "navigate", delta: 1 }],
  ])("classifies (%i, %i)", (dx, dy, expected) => {
    expect(classifyGesture(dx, dy)).toEqual(expected);
  });

  it("treats a non-finite movement as a tap", () => {
    expect(classifyGesture(Number.NaN, 0)).toEqual({ kind: "tap" });
    expect(classifyGesture(0, Number.POSITIVE_INFINITY)).toEqual({ kind: "tap" });
  });

  it("toggles the face", () => {
    expect(nextFace("front")).toBe("back");
    expect(nextFace("back")).toBe("front");
  });
});
