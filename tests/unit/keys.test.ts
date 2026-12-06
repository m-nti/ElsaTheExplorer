import { describe, expect, it } from "vitest";
import { resolveShortcut } from "$lib/a11y/keys";

const base = {
  modifiers: false,
  scope: "card" as const,
  typing: false,
  hasCards: true,
  reduce: false,
  onExhibit: false,
};

describe("reading-room shortcut table (ADR-0010 §5, A-1)", () => {
  it("binds the reading-room keys without a focused card (U-KEYS-01)", () => {
    expect(resolveShortcut({ ...base, key: "F" })).toEqual({ type: "flip" });
    expect(resolveShortcut({ ...base, key: "ArrowLeft" })).toEqual({ type: "navigate", delta: -1 });
    expect(resolveShortcut({ ...base, key: "ArrowRight" })).toEqual({ type: "navigate", delta: 1 });
    expect(resolveShortcut({ ...base, key: "ArrowDown" })).toEqual({ type: "tilt", delta: 1 });
    expect(resolveShortcut({ ...base, key: "ArrowUp" })).toEqual({ type: "tilt", delta: -1 });
  });

  it("does not tilt under reduced motion (U-KEYS-02)", () => {
    expect(
      resolveShortcut({
        key: "ArrowDown",
        modifiers: false,
        scope: "card",
        typing: false,
        hasCards: true,
        reduce: true,
        onExhibit: false,
      }),
    ).toBeNull();
  });

  it("does not navigate a one-card list", () => {
    expect(resolveShortcut({ ...base, key: "ArrowRight", hasCards: false })).toBeNull();
  });

  it("flips on Enter and Space only on the exhibit (U-KEYS-04, ADR-0010 A-1)", () => {
    expect(resolveShortcut({ ...base, key: "Enter", onExhibit: true })).toEqual({ type: "flip" });
    expect(resolveShortcut({ ...base, key: " ", onExhibit: true })).toEqual({ type: "flip" });
    expect(resolveShortcut({ ...base, key: "Spacebar", onExhibit: true })).toEqual({
      type: "flip",
    });
    expect(resolveShortcut({ ...base, key: "Enter", onExhibit: false })).toBeNull();
    expect(resolveShortcut({ ...base, key: " ", onExhibit: false })).toBeNull();
  });

  it("never intercepts Escape, typing or modifiers", () => {
    const withExhibit = { ...base, onExhibit: true };
    expect(resolveShortcut({ ...withExhibit, key: "Escape" })).toBeNull();
    expect(resolveShortcut({ ...withExhibit, typing: true, key: "F" })).toBeNull();
    expect(resolveShortcut({ ...withExhibit, modifiers: true, key: "F" })).toBeNull();
  });

  it("keeps the grid scope working for B5", () => {
    const grid = {
      key: "ArrowRight",
      modifiers: false,
      scope: "grid" as const,
      inGrid: true,
      typing: false,
      hasPhotos: true,
      opening: false,
      reduce: false,
    };
    expect(resolveShortcut(grid)).toEqual({ kind: "grid", key: "ArrowRight", reduce: false });
  });

  it("has no page row yet (P stays with the shipped pack flow)", () => {
    expect(
      resolveShortcut({
        key: "p",
        modifiers: false,
        scope: "page",
        typing: false,
        hasCards: true,
        reduce: false,
      }),
    ).toBeNull();
  });
});
