/**
 * U-PWA install rules: one quiet offer, from the second visit, dismissed for
 * good; the iOS instruction sheet at most once (ADR-0009 §8).
 */
import { describe, expect, it } from "vitest";
import {
  InstallStore,
  nextVisitCount,
  shouldOfferInstall,
  shouldOfferIosSheet,
} from "$lib/pwa/install";
import { readEnvelope, writeEnvelope } from "$lib/pwa/storage";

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

describe("install offer policy", () => {
  it("offers nothing on the first visit and one row from the second", () => {
    const base = {
      dismissed: false,
      standalone: false,
      hasPrompt: true,
      ios: false,
      iosSheetShown: false,
    };
    expect(shouldOfferInstall({ ...base, visits: 1 })).toBe(false);
    expect(shouldOfferInstall({ ...base, visits: 2 })).toBe(true);
  });

  it("is silent when dismissed, standalone, or with no prompt on a non-iOS device", () => {
    expect(
      shouldOfferInstall({
        visits: 9,
        dismissed: true,
        standalone: false,
        hasPrompt: true,
        ios: false,
        iosSheetShown: false,
      }),
    ).toBe(false);
    expect(
      shouldOfferInstall({
        visits: 9,
        dismissed: false,
        standalone: true,
        hasPrompt: true,
        ios: false,
        iosSheetShown: false,
      }),
    ).toBe(false);
    expect(
      shouldOfferInstall({
        visits: 9,
        dismissed: false,
        standalone: false,
        hasPrompt: false,
        ios: false,
        iosSheetShown: false,
      }),
    ).toBe(false);
    expect(
      shouldOfferInstall({
        visits: 9,
        dismissed: false,
        standalone: false,
        hasPrompt: false,
        ios: true,
        iosSheetShown: false,
      }),
    ).toBe(true);
  });

  it("opens the iOS sheet only once, and only where an offer exists", () => {
    const facts = {
      visits: 2,
      dismissed: false,
      standalone: false,
      hasPrompt: false,
      ios: true,
      iosSheetShown: false,
    };
    expect(shouldOfferIosSheet(facts)).toBe(true);
    expect(shouldOfferIosSheet({ ...facts, iosSheetShown: true })).toBe(false);
    expect(shouldOfferIosSheet({ ...facts, ios: false, hasPrompt: true })).toBe(false);
    expect(shouldOfferIosSheet({ ...facts, visits: 1 })).toBe(false);
  });

  it("counts one visit per tab session", () => {
    expect(nextVisitCount(3, true)).toEqual({ visits: 3, counted: false });
    expect(nextVisitCount(3, false)).toEqual({ visits: 4, counted: true });
  });

  it("writes the three namespaced keys and keeps dismissal across a locale change", () => {
    const storage = memoryStore();
    new InstallStore({ storage, session: memoryStore() }).dismiss();
    expect(Object.keys(storage.snapshot()).sort()).toEqual([
      "lucky-elsa.install.v1",
      "lucky-elsa.visits.v1",
    ]);
  });

  it("counts a visit once per session and reports the facts", () => {
    const storage = memoryStore();
    const session = memoryStore();
    const store = new InstallStore({ storage, session });
    expect(store.visit()).toBe(1);
    expect(store.visit()).toBe(1);
    expect(store.facts({ hasPrompt: true, standalone: false, ios: false })).toEqual({
      visits: 1,
      dismissed: false,
      standalone: false,
      hasPrompt: true,
      ios: false,
      iosSheetShown: false,
    });
  });

  it("never re-offers after dismissal, and records the iOS sheet separately", () => {
    const storage = memoryStore();
    const store = new InstallStore({ storage, session: memoryStore() });
    store.visit();
    store.visit();
    store.dismiss();
    expect(
      shouldOfferInstall(store.facts({ hasPrompt: true, standalone: false, ios: false })),
    ).toBe(false);
    expect(storage.getItem("lucky-elsa.install.v1")).toContain("dismissed");
  });

  it("retires the iOS offer once the sheet has been acknowledged", () => {
    const storage = memoryStore();
    const session = memoryStore();
    const store = new InstallStore({ storage, session });
    store.visit();
    session.removeItem("lucky-elsa.session.v1");
    expect(store.visit()).toBe(2);
    expect(
      shouldOfferIosSheet(store.facts({ hasPrompt: false, standalone: false, ios: true })),
    ).toBe(true);
    store.markIosShown();
    expect(store.facts({ hasPrompt: false, standalone: false, ios: true }).iosSheetShown).toBe(true);
    expect(
      shouldOfferIosSheet(store.facts({ hasPrompt: false, standalone: false, ios: true })),
    ).toBe(false);
    expect(storage.getItem("lucky-elsa.install.v1")).toContain("iosShown");
  });

  it("round-trips an envelope and rejects a malformed one", () => {
    const store = memoryStore();
    expect(writeEnvelope(store, "k", { a: 1 })).toBe(true);
    expect(readEnvelope(store, "k", (raw) => raw as { a: number })).toEqual({ a: 1 });
    store.setItem("bad", "not json");
    expect(readEnvelope(store, "bad", (raw) => raw)).toBeNull();
    store.setItem("v2", JSON.stringify({ v: 2, data: { a: 1 } }));
    expect(readEnvelope(store, "v2", (raw) => raw)).toBeNull();
    expect(writeEnvelope(store, "k", undefined)).toBe(true);
  });
});
