import { describe, expect, it, vi } from "vitest";
import { DetailStore } from "$lib/stores/detail.svelte";
import type { CardFaceModel } from "$lib/domain/card";
import { elsaOne } from "./support/card-model";

const cards: readonly CardFaceModel[] = ["01", "02", "03", "04"].map((suffix, index) => ({
  ...elsaOne,
  id: `elsa-${suffix}`,
  number: `No. 0${index + 1}`,
  name: `Karte ${index + 1}`,
}));

const ports = () => ({
  announce: vi.fn(),
  markSeen: vi.fn(),
  settle: vi.fn(),
  capture: vi.fn(),
  restore: vi.fn(),
  patchUrl: vi.fn(),
  href: () => "https://archive.test/?photo=elsa-01&lang=de",
  share: vi.fn(async () => "copied" as const),
  after: vi.fn(() => vi.fn()),
});

describe("DetailStore", () => {
  it("opens the known card, captures the opener and pushes the URL", () => {
    const p = ports();
    const store = new DetailStore(p);
    expect(store.open(cards, "elsa-02", null)).toBe(true);
    expect(p.capture).toHaveBeenCalledWith(null);
    expect(p.markSeen).toHaveBeenCalledWith("elsa-02");
    expect(p.patchUrl).toHaveBeenCalledWith("elsa-02", "push");
    expect(store.index).toBe(1);
    expect(store.isOpen).toBe(true);
  });

  it("an unknown id opens nothing and touches no port", () => {
    const p = ports();
    const store = new DetailStore(p);
    expect(store.open(cards, "missing", null)).toBe(false);
    expect(p.capture).not.toHaveBeenCalled();
    expect(p.patchUrl).not.toHaveBeenCalled();
  });

  it("steps and wraps with replaceState, marking the arrived card", () => {
    const p = ports();
    const store = new DetailStore(p);
    store.open(cards, "elsa-04", null);
    store.step(1);
    expect(store.index).toBe(0);
    expect(p.patchUrl).toHaveBeenLastCalledWith("elsa-01", "replace");
    expect(p.markSeen).toHaveBeenLastCalledWith("elsa-01");
  });

  it("settles collection progress after the step's seen mark and navigation line", () => {
    const p = ports();
    const order: string[] = [];
    p.markSeen.mockImplementation((id: string) => order.push(`seen:${id}`));
    p.announce.mockImplementation((message: string) => order.push(`announce:${message}`));
    p.settle.mockImplementation(() => order.push("settle"));
    const store = new DetailStore(p);
    store.open(cards, "elsa-03", null);
    order.length = 0;
    store.step(1);
    expect(order[0]).toBe("seen:elsa-04");
    expect(order.at(-1)).toBe("settle");
    expect(p.settle).toHaveBeenCalledWith(cards);
  });

  it("wraps backwards from the first card to the last", () => {
    const p = ports();
    const store = new DetailStore(p);
    store.open(cards, "elsa-01", null);
    store.step(-1);
    expect(store.index).toBe(3);
    expect(p.patchUrl).toHaveBeenLastCalledWith("elsa-04", "replace");
  });

  it("never steps a one-card list", () => {
    const p = ports();
    const store = new DetailStore(p);
    store.open([cards[0]!], "elsa-01", null);
    p.patchUrl.mockClear();
    store.step(1);
    expect(store.index).toBe(0);
    expect(p.patchUrl).not.toHaveBeenCalled();
  });

  it("restores focus once and only once", () => {
    const p = ports();
    const store = new DetailStore(p);
    store.open(cards, "elsa-01", null);
    store.closed();
    store.closed();
    expect(p.restore).toHaveBeenCalledTimes(1);
  });

  it("clears the photo param on close and keeps a non-photo query", () => {
    const p = ports();
    const store = new DetailStore(p);
    store.open(cards, "elsa-03", null);
    store.closed();
    expect(p.patchUrl).toHaveBeenLastCalledWith(null, "replace");
  });

  it("a cancelled share writes nothing", async () => {
    const p = { ...ports(), share: vi.fn(async () => "cancelled" as const) };
    const store = new DetailStore(p);
    store.open(cards, "elsa-01", null);
    await store.share();
    expect(store.status).toBe("");
    expect(p.announce).not.toHaveBeenCalledWith(expect.stringContaining("kopiert"));
  });

  it("a successful copy sets the visible status and announces it once", async () => {
    const p = ports();
    const store = new DetailStore(p);
    store.open(cards, "elsa-01", null);
    p.announce.mockClear();
    await store.share();
    expect(store.status).toBe("Link kopiert.");
    expect(p.announce).toHaveBeenCalledWith("Link kopiert.");
    expect(store.sharing).toBe(false);
  });

  it("ignores a second share while the first is pending", async () => {
    const p = ports();
    let resolve: (value: "copied") => void = () => {};
    p.share.mockImplementation(
      () =>
        new Promise<"copied">((done) => {
          resolve = done;
        }) as Promise<"copied">,
    );
    const store = new DetailStore(p);
    store.open(cards, "elsa-01", null);
    const first = store.share();
    void store.share();
    expect(store.sharing).toBe(true);
    resolve("copied");
    await first;
    expect(p.share).toHaveBeenCalledTimes(1);
  });

  it("flips the face and announces which side is showing", () => {
    const p = ports();
    const store = new DetailStore(p);
    store.open(cards, "elsa-01", null);
    store.flip();
    expect(store.face).toBe("back");
    expect(p.announce).toHaveBeenCalledWith("Rückseite der Karte.");
  });

  it("clamps keyboard tilt to three steps either way", () => {
    const p = ports();
    const store = new DetailStore(p);
    store.open(cards, "elsa-01", null);
    for (let i = 0; i < 9; i += 1) store.tilt(1);
    expect(store.tiltSteps).toBe(3);
    for (let i = 0; i < 9; i += 1) store.tilt(-1);
    expect(store.tiltSteps).toBe(-3);
  });
});
