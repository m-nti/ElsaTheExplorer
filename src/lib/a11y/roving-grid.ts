/**
 * Roving grid action (#16, ADR-0010 §5).
 *
 * The grid is a composite widget: one tile carries `tabindex="0"`, every other
 * tile is `-1`, and arrows move focus by geometry. The action registers its
 * `move()` only while focus is inside the grid — arrows pressed on the toggle
 * must not move the grid — and the single window listener in `App.svelte` calls
 * `activeGrid()?.move(key, reduce)`.
 */
import { nextTileIndex, type GridKey, type TileRect } from "$lib/domain/grid-nav";

export interface RovingGridHandle {
  move(key: GridKey, reduce?: boolean): void;
}

let active: RovingGridHandle | null = null;

/** The grid that currently holds focus, or `null` when focus is outside one. */
export function activeGrid(): RovingGridHandle | null {
  return active;
}

function rectOf(element: HTMLElement): TileRect {
  const rect = element.getBoundingClientRect();
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

export function rovingGrid(node: HTMLElement): { destroy(): void } {
  const tiles = (): HTMLElement[] => [
    ...node.querySelectorAll<HTMLElement>("[data-tile]"),
  ];

  let current: HTMLElement | null = null;

  function setRoving(next: HTMLElement | null): void {
    const all = tiles();
    if (all.length === 0) return;

    const target = next ?? all[0] ?? null;
    for (const tile of all) tile.tabIndex = tile === target ? 0 : -1;
    current = target;
  }

  const handle: RovingGridHandle = {
    move(key: GridKey, reduce = false): void {
      const all = tiles();
      if (all.length === 0) return;

      const focused =
        document.activeElement instanceof HTMLElement && all.includes(document.activeElement)
          ? document.activeElement
          : current;
      const index = focused === null ? -1 : all.indexOf(focused);
      const nextIndex = nextTileIndex(all.map(rectOf), index, key);
      if (nextIndex < 0) return;

      const next = all[nextIndex];
      if (next === undefined) return;
      setRoving(next);
      next.focus();
      next.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
    },
  };

  function onFocusIn(event: FocusEvent): void {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;

    const tile = target.closest<HTMLElement>("[data-tile]");
    if (tile === null || !node.contains(tile)) return;

    setRoving(tile);
    active = handle;
  }

  function onFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget;
    if (next instanceof Node && node.contains(next)) return;
    if (active === handle) active = null;
  }

  node.addEventListener("focusin", onFocusIn);
  node.addEventListener("focusout", onFocusOut);
  setRoving(null);

  // The real catalogue arrives after this action mounts, and a view switch
  // replaces every tile. Re-apply the roving index when children change, or the
  // "one Tab stop" property breaks the moment the cards land.
  const observer = new MutationObserver(() => {
    const all = tiles();
    if (all.length === 0) {
      current = null;
      return;
    }
    const focused =
      document.activeElement instanceof HTMLElement && all.includes(document.activeElement)
        ? document.activeElement
        : null;
    const keep = current !== null && all.includes(current) ? current : (focused ?? all[0] ?? null);
    setRoving(keep);
  });
  observer.observe(node, { childList: true, subtree: true });

  return {
    destroy(): void {
      observer.disconnect();
      node.removeEventListener("focusin", onFocusIn);
      node.removeEventListener("focusout", onFocusOut);
      if (active === handle) active = null;
    },
  };
}
