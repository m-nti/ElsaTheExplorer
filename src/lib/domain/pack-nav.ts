/**
 * Pack roving-arrow math (interaction-patterns "Pack Roving Arrows").
 *
 * Pure index math: left/right wrap within the visual row; up/down jump a row in
 * the 2 × 2 and are a no-op in the single-row layout. The component supplies
 * the column count from the measured card tops; this module never reads layout.
 */
export type RovingKey = "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown";

export function rovingTarget(index: number, key: RovingKey, count: number, columns: number): number {
  const total = Math.max(0, Math.trunc(count));
  const cols = Math.max(1, Math.trunc(columns));
  if (total === 0) return 0;

  const current = Math.min(Math.max(Math.trunc(index), 0), total - 1);
  const rowStart = Math.floor(current / cols) * cols;
  const rowEnd = Math.min(rowStart + cols - 1, total - 1);

  switch (key) {
    case "ArrowRight":
      return current === rowEnd ? rowStart : current + 1;
    case "ArrowLeft":
      return current === rowStart ? rowEnd : current - 1;
    case "ArrowUp": {
      if (cols >= total) return current;
      const target = current - cols;
      return target < 0 ? current : target;
    }
    case "ArrowDown": {
      if (cols >= total) return current;
      const target = current + cols;
      return target >= total ? current : target;
    }
  }
}
