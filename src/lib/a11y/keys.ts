/**
 * The keyboard table (#16, ADR-0010 §5).
 *
 * One pure resolver answers "what does this key do". B5 implements the grid
 * scope only; page, card and dialog return `null` until #15/#17 add their
 * bindings, so a later ticket extends this table instead of reworking its
 * signature.
 */
import type { GridKey } from "$lib/domain/grid-nav";

export type Scope = "page" | "card" | "grid" | "dialog";

export interface ShortcutInput {
  readonly key: string;
  readonly modifiers: boolean;
  readonly scope: Scope;
  readonly inGrid: boolean;
  readonly typing: boolean;
  readonly hasPhotos: boolean;
  readonly opening: boolean;
  readonly reduce: boolean;
}

export type Action = { readonly kind: "grid"; readonly key: GridKey; readonly reduce: boolean };

const GRID_KEYS: readonly GridKey[] = [
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Home",
  "End",
];

function isGridKey(value: string): value is GridKey {
  return (GRID_KEYS as readonly string[]).includes(value);
}

export function resolveShortcut(input: ShortcutInput): Action | null {
  if (input.modifiers) return null;
  if (input.typing) return null;
  if (!input.hasPhotos || input.opening) return null;
  if (input.scope !== "grid" || !input.inGrid) return null;
  if (!isGridKey(input.key)) return null;
  return { kind: "grid", key: input.key, reduce: input.reduce };
}
