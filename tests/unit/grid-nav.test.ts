/**
 * Roving grid geometry and the keyboard resolver (#16, ADR-0010 §5).
 *
 * The resolver's input is exactly ADR-0010 §5's signature; B5 implements the
 * grid scope only. Geometry stops at the edge (no wrap) and never moves focus
 * while the toggle has it.
 */
import { expect, it } from "vitest";
import { nextTileIndex, type TileRect } from "$lib/domain/grid-nav";
import { resolveShortcut, type ShortcutInput } from "$lib/a11y/keys";

// A 3 × 2 layout of 100 × 100 tiles with a 20 px gutter, built row-major so the
// index order is also the visual order: 0 1 2 / 3 4 5.
const rects: readonly TileRect[] = [0, 1].flatMap((row) =>
  [0, 1, 2].map((column) => ({
    left: column * 120,
    top: row * 120,
    width: 100,
    height: 100,
  })),
);

it("moves by geometry and stops at the edge without wrapping", () => {
  expect(nextTileIndex(rects, 0, "ArrowRight")).toBe(1);
  expect(nextTileIndex(rects, 1, "ArrowLeft")).toBe(0);
  expect(nextTileIndex(rects, 0, "ArrowDown")).toBe(3);
  expect(nextTileIndex(rects, 3, "ArrowUp")).toBe(0);
  expect(nextTileIndex(rects, 2, "ArrowRight")).toBe(-1);
  expect(nextTileIndex(rects, 0, "ArrowLeft")).toBe(-1);
  expect(nextTileIndex(rects, 3, "ArrowLeft")).toBe(-1);
  expect(nextTileIndex(rects, 4, "ArrowDown")).toBe(-1);
  expect(nextTileIndex(rects, 0, "Home")).toBe(0);
  expect(nextTileIndex(rects, 4, "Home")).toBe(0);
  expect(nextTileIndex(rects, 1, "End")).toBe(5);
});

const gridInput: ShortcutInput = {
  key: "ArrowRight",
  modifiers: false,
  scope: "grid",
  inGrid: true,
  typing: false,
  hasPhotos: true,
  opening: false,
  reduce: false,
};

it("resolves grid keys only in the grid scope, with focus inside it, and nothing typed", () => {
  expect(resolveShortcut(gridInput)).toEqual({ kind: "grid", key: "ArrowRight", reduce: false });
  expect(resolveShortcut({ ...gridInput, key: "End" })).toEqual({
    kind: "grid",
    key: "End",
    reduce: false,
  });
  expect(resolveShortcut({ ...gridInput, reduce: true })).toEqual({
    kind: "grid",
    key: "ArrowRight",
    reduce: true,
  });
  expect(resolveShortcut({ ...gridInput, hasPhotos: false })).toBeNull();
  expect(resolveShortcut({ ...gridInput, opening: true })).toBeNull();
  expect(resolveShortcut({ ...gridInput, modifiers: true })).toBeNull();
  expect(resolveShortcut({ ...gridInput, typing: true })).toBeNull();
  expect(resolveShortcut({ ...gridInput, inGrid: false })).toBeNull();
  expect(resolveShortcut({ ...gridInput, scope: "page" })).toBeNull();
  expect(resolveShortcut({ ...gridInput, scope: "card" })).toBeNull();
  expect(resolveShortcut({ ...gridInput, scope: "dialog" })).toBeNull();
  expect(resolveShortcut({ ...gridInput, key: "Escape" })).toBeNull();
  for (const key of ["p", "r", "Enter", " "]) {
    expect(resolveShortcut({ ...gridInput, key })).toBeNull();
  }
});
