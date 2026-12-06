/**
 * The pack reveal reducer — one pure state machine for the accession (#15).
 *
 * `revealing → pulling-back → settled`; the skip reads the landed prefix.
 * No timers, no DOM, no runes: `PackTheatre` owns the measure-and-advance loop
 * and calls these transitions on `animationend` / `transitionend`.
 */

export type PackPhase = "revealing" | "pulling-back" | "settled";

export interface PackState {
  readonly phase: PackPhase;
  readonly focus: number;
  readonly revealed: number;
}

export interface PackSkipResult {
  readonly ids: readonly string[];
  readonly count: number;
  readonly skippedMidReveal: boolean;
}

function clampCount(count: number): number {
  return Math.max(0, Math.trunc(count));
}

/** Reduced motion starts at the choreography's final frame (ADR-0010 §4). */
export function initialPackState(count: number, reduce: boolean): PackState {
  const total = clampCount(count);
  if (reduce) return { phase: "settled", focus: 0, revealed: total };
  return { phase: "revealing", focus: 0, revealed: 0 };
}

/** A card's own settle frame: reveal it; the last one starts the pull-back. */
export function cardSettled(state: PackState, count: number): PackState {
  if (state.phase !== "revealing") return state;
  const total = clampCount(count);
  if (state.revealed >= total) return state;
  const revealed = Math.min(state.focus + 1, total);
  return {
    phase: revealed >= total ? "pulling-back" : "revealing",
    focus: state.focus,
    revealed,
  };
}

/** The camera move to the next focus card. */
export function dollyStarted(state: PackState, count: number): PackState {
  if (state.phase !== "revealing") return state;
  const total = clampCount(count);
  if (state.focus >= total - 1) return state;
  return { phase: state.phase, focus: state.focus + 1, revealed: state.revealed };
}

/** The camera is at rest and the last tile has settled. */
export function pullbackEnded(state: PackState): PackState {
  return { phase: "settled", focus: state.focus, revealed: state.revealed };
}

/**
 * Ruling 1b: a mid-reveal close collects only the landed prefix; a close during
 * the pull-back collects all four because the reveal already finished.
 */
export function skipPack(state: PackState, ids: readonly string[]): PackSkipResult {
  const revealed = Math.max(0, Math.min(state.revealed, ids.length));
  return {
    ids: ids.slice(0, revealed),
    count: revealed,
    skippedMidReveal: state.phase === "revealing",
  };
}
