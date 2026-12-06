/**
 * U-PWA update policy: offer a waiting build once, reload only after a gesture,
 * and reload exactly one build once (ADR-0009 §6).
 */
import { describe, expect, it } from "vitest";
import {
  SKIP_WAITING,
  confirmKey,
  dismissedBuild,
  dismissBuild,
  dismissKeyFor,
  isConfirmed,
  markConfirmed,
  reloadGuardKey,
  shouldOfferUpdate,
  shouldReloadNow,
  updateCheckDue,
} from "$lib/pwa/register";

function memoryStore() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    snapshot: () => Object.fromEntries(map),
  };
}

describe("update offer", () => {
  it("offers a waiting build once and never again after dismissal", () => {
    expect(shouldOfferUpdate({ waiting: true, dismissedBuild: null }, "b8b8")).toBe(true);
    expect(shouldOfferUpdate({ waiting: true, dismissedBuild: "b8b8" }, "b8b8")).toBe(false);
    expect(shouldOfferUpdate({ waiting: true, dismissedBuild: "b8b8" }, "c9c9")).toBe(true);
    expect(shouldOfferUpdate({ waiting: false, dismissedBuild: null }, "b8b8")).toBe(false);
  });

  it("never reloads an unconfirmed build — the first-visit claim() fires no reload", () => {
    const session = memoryStore();
    expect(shouldReloadNow("b8b8", session)).toBe(false);
    expect(shouldReloadNow("b8b8", session)).toBe(false);
  });

  it("does not poison the guard when an unconfirmed change arrives first", () => {
    const session = memoryStore();
    expect(shouldReloadNow("b8b8", session)).toBe(false); // clients.claim() before any gesture
    markConfirmed("b8b8", session);
    expect(shouldReloadNow("b8b8", session)).toBe(true); // the confirmed build still reloads once
    expect(shouldReloadNow("b8b8", session)).toBe(false);
  });

  it("reloads exactly once after a gesture confirms that build", () => {
    const session = memoryStore();
    markConfirmed("b8b8", session);
    expect(shouldReloadNow("b8b8", session)).toBe(true);
    expect(shouldReloadNow("b8b8", session)).toBe(false);
    markConfirmed("c9c9", session);
    expect(shouldReloadNow("c9c9", session)).toBe(true);
  });

  it("checks at boot and at most once per hour on visibility", () => {
    const hour = 60 * 60 * 1000;
    expect(updateCheckDue("boot", 0, 999)).toBe(true);
    expect(updateCheckDue("visible", 10 * hour, 9.5 * hour)).toBe(false);
    expect(updateCheckDue("visible", 10 * hour, 8 * hour)).toBe(true);
  });

  it("names the dismissal key under the app prefix", () => {
    expect(dismissKeyFor("b8b8")).toBe("lucky-elsa.update.v1");
    expect(SKIP_WAITING).toBe("SKIP_WAITING");
  });

  it("records a dismissal for one build and reads it back", () => {
    const storage = memoryStore();
    expect(dismissedBuild(storage)).toBeNull();
    dismissBuild(storage, "b8b8");
    expect(dismissedBuild(storage)).toBe("b8b8");
  });

  it("keeps the two session markers keyed by the build hash", () => {
    expect(confirmKey("b8b8")).not.toBe(confirmKey("c9c9"));
    expect(reloadGuardKey("b8b8")).not.toBe(reloadGuardKey("c9c9"));
    expect(confirmKey("b8b8")).toContain("b8b8");
    expect(reloadGuardKey("b8b8")).toContain("b8b8");
    expect(isConfirmed("b8b8", memoryStore())).toBe(false);
    expect(isConfirmed("b8b8", memoryStore())).toBe(false);
  });
});
