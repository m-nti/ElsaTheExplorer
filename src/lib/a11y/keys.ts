/**
 * The keyboard table (#16, ADR-0010 §5 — extended by #17 with the reading room).
 *
 * One pure resolver answers "what does this key do". B5 implements the grid
 * scope; #17 adds the card-dialog rows (flip, navigate, tilt, and the
 * `role="button"` exhibit's Enter/Space carve-out, A-1). The page scope has no
 * row yet: `P` stays with the shipped pack flow until #15/#16 move it here, and
 * the resolver records that deferral instead of growing a second listener.
 */
import type { GridKey } from "$lib/domain/grid-nav";

export type Scope = "page" | "card" | "grid" | "dialog";

/** Alias used by the plan's interface; `Scope` is the shipped name. */
export type ShortcutScope = Scope;

export interface ShortcutInput {
  readonly key: string;
  readonly modifiers: boolean;
  readonly scope: Scope;
  /** Focus is inside the collection grid (B5). */
  readonly inGrid?: boolean;
  readonly typing: boolean;
  /** At least two cards: arrows wrap the whole shipped list. */
  readonly hasCards?: boolean;
  /** B5's name for the same fact; grid scope reads whichever is present. */
  readonly hasPhotos?: boolean;
  readonly opening?: boolean;
  readonly reduce: boolean;
  /** The event target is the `role="button"` exhibit (A-1). */
  readonly onExhibit?: boolean;
}

export type GridAction = {
  readonly kind: "grid";
  readonly key: GridKey;
  readonly reduce: boolean;
};

export type CardAction =
  | { readonly type: "flip" }
  | { readonly type: "navigate"; readonly delta: -1 | 1 }
  | { readonly type: "tilt"; readonly delta: -1 | 1 };

/** Alias used by the plan's interface. */
export type ShortcutAction = CardAction;

export type Action = GridAction | CardAction;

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

function normaliseSpace(key: string): string {
  return key === "Spacebar" ? " " : key;
}

export function resolveShortcut(input: ShortcutInput): Action | null {
  if (input.modifiers) return null;
  if (input.typing) return null;

  if (input.scope === "grid") {
    const hasPhotos = input.hasPhotos ?? input.hasCards ?? false;
    if (!hasPhotos || input.opening === true) return null;
    if (input.inGrid !== true) return null;
    if (!isGridKey(input.key)) return null;
    return { kind: "grid", key: input.key, reduce: input.reduce };
  }

  if (input.scope !== "card") return null;

  // The platform owns Escape: it closes the dialog and never reaches an action.
  const key = normaliseSpace(input.key);
  switch (key) {
    case "f":
    case "F":
      return { type: "flip" };
    case "ArrowLeft":
      return (input.hasCards ?? false) ? { type: "navigate", delta: -1 } : null;
    case "ArrowRight":
      return (input.hasCards ?? false) ? { type: "navigate", delta: 1 } : null;
    case "ArrowUp":
      return input.reduce ? null : { type: "tilt", delta: -1 };
    case "ArrowDown":
      return input.reduce ? null : { type: "tilt", delta: 1 };
    case "Enter":
    case " ":
      // ADR-0010 A-1: the only non-native activation carve-out.
      return input.onExhibit === true ? { type: "flip" } : null;
    default:
      return null;
  }
}
