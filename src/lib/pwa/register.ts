/**
 * Update policy (ADR-0009 §6): a waiting build is offered once, dismissal is
 * per build, and a reload is impossible without a recorded gesture.
 *
 * Two session markers make that structural: `confirmKey(hash)` is written by
 * `markConfirmed` **before** the page posts `SKIP_WAITING`, and
 * `reloadGuardKey(hash)` is written only when `shouldReloadNow` returns true.
 * The browser wiring lives in `boot.ts`.
 */
import { readEnvelope, writeEnvelope, type KeyValueStore } from "./storage";

export const SKIP_WAITING = "SKIP_WAITING";

const DISMISS_KEY = "lucky-elsa.update.v1";
const CONFIRM_PREFIX = "lucky-elsa.confirm.";
const RELOAD_PREFIX = "lucky-elsa.reload.";
const CHECK_WINDOW_MS = 60 * 60 * 1000;

export interface WaitingState {
  readonly waiting: boolean;
  readonly dismissedBuild: string | null;
}

export type CheckKind = "boot" | "visible";

export function shouldOfferUpdate(state: WaitingState, buildHash: string): boolean {
  return state.waiting && state.dismissedBuild !== buildHash;
}

/** One dismissal record, whose value is the build hash it applies to. */
export function dismissKeyFor(_buildHash: string): string {
  return DISMISS_KEY;
}

export function dismissedBuild(storage: KeyValueStore): string | null {
  return readEnvelope(storage, DISMISS_KEY, (raw) => (typeof raw === "string" ? raw : null));
}

export function dismissBuild(storage: KeyValueStore, buildHash: string): void {
  writeEnvelope(storage, DISMISS_KEY, buildHash);
}

export function confirmKey(buildHash: string): string {
  return `${CONFIRM_PREFIX}${buildHash}.v1`;
}

export function reloadGuardKey(buildHash: string): string {
  return `${RELOAD_PREFIX}${buildHash}.v1`;
}

export function markConfirmed(buildHash: string, session: KeyValueStore): void {
  session.setItem(confirmKey(buildHash), "1");
}

export function isConfirmed(buildHash: string, session: KeyValueStore): boolean {
  return session.getItem(confirmKey(buildHash)) !== null;
}

/**
 * True only for a build the visitor confirmed, and only the first time. A
 * `false` return writes nothing: writing the guard on an unconfirmed call would
 * consume the one reload the later gesture earns.
 */
export function shouldReloadNow(buildHash: string, session: KeyValueStore): boolean {
  if (!isConfirmed(buildHash, session)) return false;
  if (session.getItem(reloadGuardKey(buildHash)) !== null) return false;
  session.setItem(reloadGuardKey(buildHash), "1");
  return true;
}

export function updateCheckDue(kind: CheckKind, now: number, lastCheckAt: number): boolean {
  if (kind === "boot") return true;
  return now - lastCheckAt >= CHECK_WINDOW_MS;
}
