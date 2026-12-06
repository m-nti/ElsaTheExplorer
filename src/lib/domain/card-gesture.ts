/**
 * The card's pointer gesture ladder (card-detail §5.3 B, #17).
 *
 * One release decides three things: a movement under 8 px is a tap (flip), an
 * 8–39 px drag tilts the foil, and ≥ 40 px with a dominant horizontal axis
 * navigates. A vertical-dominant movement never navigates — the reading room
 * does not scroll, so a vertical drag may only tilt. Non-finite input is a tap
 * rather than a navigation.
 */
import type { CardFaceSide } from "./card";

export type { CardFaceSide };

export type CardGesture =
  | { readonly kind: "tap" }
  | { readonly kind: "tilt" }
  | { readonly kind: "navigate"; readonly delta: -1 | 1 };

const TAP_MAX = 8;
const NAVIGATE_MIN = 40;

/** Classify one pointer release by its dominant-axis movement in CSS pixels. */
export function classifyGesture(dx: number, dy: number): CardGesture {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return { kind: "tap" };

  // The ladder is measured on the dominant axis, not the diagonal: a 7 px
  // diagonal wobble is a tap (§5.3 B's shipped behaviour), while hypot would
  // read it as 9.9 px and tilt.
  const magnitude = Math.max(Math.abs(dx), Math.abs(dy));
  if (magnitude < TAP_MAX) return { kind: "tap" };
  if (magnitude < NAVIGATE_MIN) return { kind: "tilt" };
  if (Math.abs(dx) > Math.abs(dy)) {
    return { kind: "navigate", delta: dx < 0 ? -1 : 1 };
  }
  return { kind: "tilt" };
}

export { nextFace } from "./card";
