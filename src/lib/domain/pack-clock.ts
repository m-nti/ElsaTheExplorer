/**
 * The reveal clock — `pack-opening.md` §10.1 composed from the motion tokens.
 *
 * Pure arithmetic, no timers and no DOM. Every duration is parsed from
 * `design/tokens/motion.ts`; this module owns the *composition* (holds, the
 * hand-off overlap, the tile offset) but no literal millisecond value.
 */
import { motionDurations, motionIntervals } from "../../../design/tokens/motion";

/** The §10.2 hard ceiling: `pack:pullback-complete` lands on or before it. */
export const REVEAL_BUDGET_MS = 3200;

/** §10.1: the tile settle starts +12 % into the pull-back. */
const TILE_OFFSET = 0.12;

export interface RevealClock {
  /** Each card's entrance start, `enter[0] = 0`. */
  readonly enter: readonly number[];
  /** Each card's settle frame (`pack:card-landed`). */
  readonly settle: readonly number[];
  /** Each camera dolly start, between cards. */
  readonly dolly: readonly number[];
  /** When the camera reaches each focus frame (0 for the cut frame). */
  readonly cameraArrival: readonly number[];
  readonly pullbackStart: number;
  readonly pullbackEnd: number;
  readonly tileStart: number;
  readonly lastTileSettle: number;
  /** Camera at rest plus the hint/footer fade. */
  readonly fullySettled: number;
}

function ms(token: string): number {
  return Number.parseFloat(token);
}

/** `"35%"` is a fraction, never a raw percentage. */
function fraction(token: string): number {
  return Number.parseFloat(token) / 100;
}

export function revealClock(count = 4): RevealClock {
  const total = Math.max(1, Math.trunc(count));
  const cardin = ms(motionDurations.cardin);
  const focus = ms(motionDurations.focus);
  const hold = ms(motionIntervals["hold-beat"]);
  const pullback = ms(motionDurations.pullback);
  const fade = ms(motionDurations.fade);
  const tile = ms(motionDurations.tile);
  const stagger = ms(motionIntervals["stagger-tile"]);
  const overlap = fraction(motionIntervals.overlap);

  const enter: number[] = [0];
  const settle: number[] = [cardin];
  /** `count - 1` camera moves; a one-card pack has no dolly at all. */
  const dolly: number[] = total > 1 ? [settle[0]! + hold] : [];

  for (let index = 1; index < total; index += 1) {
    if (index < total - 1) {
      dolly.push(dolly[index - 1]! + focus + hold);
    }
    const nextEnter = dolly[index - 1]! + (1 - overlap) * focus;
    enter.push(nextEnter);
    settle.push(nextEnter + cardin);
  }

  const pullbackStart = settle[total - 1]!;
  const pullbackEnd = pullbackStart + pullback;
  const tileStart = pullbackStart + TILE_OFFSET * pullback;
  const lastTileSettle = tileStart + (total - 1) * stagger + tile;
  const fullySettled = pullbackEnd + fade;
  const cameraArrival = [
    0,
    ...dolly.map((start) => start + focus),
  ].slice(0, total);

  return {
    enter: enter.map(Math.round),
    settle: settle.map(Math.round),
    dolly: dolly.map(Math.round),
    cameraArrival: cameraArrival.map(Math.round),
    pullbackStart: Math.round(pullbackStart),
    pullbackEnd: Math.round(pullbackEnd),
    tileStart: Math.round(tileStart),
    lastTileSettle: Math.round(lastTileSettle),
    fullySettled: Math.round(fullySettled),
  };
}
