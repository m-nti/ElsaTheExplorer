/**
 * Geometry for the collection grid's roving arrows (#16, ADR-0010 §5).
 *
 * The grid is layout-agnostic: it picks the nearest tile whose centre lies
 * beyond the current centre in the pressed direction, measuring the axis
 * distance first and the cross-axis distance second. Edges return `-1` — the
 * grid never wraps.
 */

export type GridKey = "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown" | "Home" | "End";

export interface TileRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export function nextTileIndex(
  rects: readonly TileRect[],
  current: number,
  key: GridKey,
): number {
  if (rects.length === 0) return -1;
  if (key === "Home") return 0;
  if (key === "End") return rects.length - 1;

  const currentRect = rects[current];
  if (currentRect === undefined) return -1;

  const centreX = currentRect.left + currentRect.width / 2;
  const centreY = currentRect.top + currentRect.height / 2;

  let best = -1;
  let bestPrimary = Number.POSITIVE_INFINITY;
  let bestCross = Number.POSITIVE_INFINITY;

  for (let index = 0; index < rects.length; index += 1) {
    const rect = rects[index];
    if (rect === undefined) continue;

    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;

    let primary: number;
    let cross: number;
    switch (key) {
      case "ArrowRight":
        primary = x - centreX;
        cross = Math.abs(y - centreY);
        break;
      case "ArrowLeft":
        primary = centreX - x;
        cross = Math.abs(y - centreY);
        break;
      case "ArrowDown":
        primary = y - centreY;
        cross = Math.abs(x - centreX);
        break;
      case "ArrowUp":
        primary = centreY - y;
        cross = Math.abs(x - centreX);
        break;
    }

    // "Beyond the centre" is strict: a tile in the same column/row is not a move.
    if (primary <= 0) continue;
    if (primary < bestPrimary || (primary === bestPrimary && cross < bestCross)) {
      best = index;
      bestPrimary = primary;
      bestCross = cross;
    }
  }

  return best;
}
