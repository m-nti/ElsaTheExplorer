/**
 * Catalogue normalizer (#14, ADR-0004 §2–§3).
 *
 * The entrance hall needs only a bounded view of the manifest: a stable id, a
 * cover tile, a ratio, and the flags that stop a broken entry from becoming a
 * broken stage. The guards here are the contract the loader relies on — every
 * malformed entry is dropped and counted, never half-kept.
 */
import { describe, expect, it } from "vitest";
import {
  ManifestError,
  coverPhoto,
  localized,
  newArrivalCount,
  normalizeCatalogue,
  type CataloguePhoto,
} from "$lib/domain/manifest";

function photo(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "fx-01",
    name: { de: "Blickkontakt", en: "Eye contact" },
    alt: { de: "Elsa schaut", en: "Elsa looks" },
    width: 540,
    height: 720,
    images: {
      tile: { webp: "/photos/thumbs/fx-01.webp", jpeg: "/photos/thumbs/fx-01.jpg" },
    },
    ...overrides,
  };
}

function manifest(photos: unknown[] = [photo()]): Record<string, unknown> {
  return {
    generated: "2026-12-01T00:00:00.000Z",
    source: "photos",
    photos,
  };
}

describe("normalizeCatalogue", () => {
  it("keeps a valid manifest and its eight photos", () => {
    const photos = Array.from({ length: 8 }, (_, index) =>
      photo({ id: `fx-0${index + 1}`, images: { tile: { webp: `/photos/thumbs/fx-0${index + 1}.webp` } } }),
    );
    const catalogue = normalizeCatalogue(manifest(photos));

    expect(catalogue.generated).toBe("2026-12-01T00:00:00.000Z");
    expect(catalogue.source).toBe("photos");
    expect(catalogue.photos).toHaveLength(8);
    expect(catalogue.dropped).toBe(0);
    expect(catalogue.photos[0]).toEqual({
      id: "fx-01",
      name: { de: "Blickkontakt", en: "Eye contact" },
      alt: { de: "Elsa schaut", en: "Elsa looks" },
      width: 540,
      height: 720,
      tile: "/photos/thumbs/fx-01.webp",
      detail: null,
      download: null,
      focus: null,
      renderable: true,
      demo: false,
      set: null,
      chase: false,
      rarityOverride: null,
    });
  });

  it("carries mood and description as Localized and falls back en to de", () => {
    const catalogue = normalizeCatalogue(
      manifest([
        photo({
          id: "editorial",
          mood: { de: "aufmerksam bis zur Nasenspitze" },
          description: { de: "Sie wartet.", en: "She waits." },
        }),
      ]),
    );
    const entry = catalogue.photos[0];

    expect(entry?.mood).toEqual({ de: "aufmerksam bis zur Nasenspitze" });
    expect(entry?.description).toEqual({ de: "Sie wartet.", en: "She waits." });
    expect(localized(entry?.mood, "en")).toBe("aufmerksam bis zur Nasenspitze");
    expect(catalogue.dropped).toBe(0);
  });

  it("keeps an entry when an optional editorial field is malformed", () => {
    const catalogue = normalizeCatalogue(
      manifest([
        photo({ id: "bad-mood", mood: 42, description: { de: "Gültig" } }),
        photo({ id: "bad-story", description: ["nope"] }),
      ]),
    );

    expect(catalogue.photos.map((entry) => entry.id)).toEqual(["bad-mood", "bad-story"]);
    expect(catalogue.photos[0]?.mood).toBeUndefined();
    expect(catalogue.photos[0]?.description).toEqual({ de: "Gültig" });
    expect(catalogue.photos[1]?.description).toBeUndefined();
    expect(catalogue.dropped).toBe(2);
  });

  it("treats empty editorial values as absent, not malformed", () => {
    const catalogue = normalizeCatalogue(
      manifest([photo({ id: "empty", mood: "", description: { de: "", en: "" } })]),
    );

    expect(catalogue.photos[0]?.mood).toBeUndefined();
    expect(catalogue.photos[0]?.description).toBeUndefined();
    expect(catalogue.dropped).toBe(0);
  });

  it("drops missing ids, duplicate ids, bad dimensions and a wrongly typed focus", () => {
    const catalogue = normalizeCatalogue(
      manifest([
        photo({ id: "" }),
        photo({ id: "dup" }),
        photo({ id: "dup" }),
        photo({ id: "wide", width: 0 }),
        photo({ id: "focus", focus: { x: "a", y: 0.5 } }),
        photo({ id: "ok" }),
      ]),
    );

    expect(catalogue.photos.map((entry) => entry.id)).toEqual(["dup", "ok"]);
    expect(catalogue.dropped).toBe(4);
  });

  it("never treats a legacy original as a renderable tile", () => {
    const catalogue = normalizeCatalogue(
      manifest([
        photo({ id: "legacy", images: undefined, src: "photos/elsa-original.jpg" }),
        photo({ id: "thumbs", images: undefined, thumb: "photos/thumbs/elsa-02.jpg" }),
        photo({ id: "cross", images: { tile: { webp: "https://cdn.example/x.webp" } } }),
        photo({ id: "plain-original", images: { tile: { webp: "photos/elsa-original.webp" } } }),
        photo({ id: "scheme-relative", images: { tile: { webp: "//cdn.example/x.webp" } } }),
        photo({ id: "backslash", images: { tile: { webp: "\\\\cdn.example/x.webp" } } }),
        photo({ id: "leading-space", images: { tile: { webp: " //cdn.example/x.webp" } } }),
        photo({ id: "upper-original", images: { tile: { webp: "PHOTOS/elsa-original.jpeg" } } }),
        photo({
          id: "bad-webp-good-jpeg",
          images: { tile: { webp: "https://cdn.example/x.webp", jpeg: "photos/thumbs/fx-01.jpg" } },
        }),
        photo({
          id: "traversal",
          images: { tile: { webp: "../photos/elsa-original.webp" } },
        }),
        photo({
          id: "nested-traversal",
          images: { tile: { webp: "photos/thumbs/../../photos/elsa-original.webp" } },
        }),
      ]),
    );

    expect(catalogue.photos.find((entry) => entry.id === "legacy")?.tile).toBeNull();
    expect(catalogue.photos.find((entry) => entry.id === "thumbs")?.tile).toBe(
      "photos/thumbs/elsa-02.jpg",
    );
    expect(catalogue.photos.find((entry) => entry.id === "cross")?.tile).toBeNull();
    expect(catalogue.photos.find((entry) => entry.id === "plain-original")?.tile).toBeNull();
    expect(catalogue.photos.find((entry) => entry.id === "scheme-relative")?.tile).toBeNull();
    expect(catalogue.photos.find((entry) => entry.id === "backslash")?.tile).toBeNull();
    expect(catalogue.photos.find((entry) => entry.id === "leading-space")?.tile).toBeNull();
    expect(catalogue.photos.find((entry) => entry.id === "upper-original")?.tile).toBeNull();
    expect(catalogue.photos.find((entry) => entry.id === "bad-webp-good-jpeg")?.tile).toBeNull();
    expect(catalogue.photos.find((entry) => entry.id === "traversal")?.tile).toBeNull();
    expect(catalogue.photos.find((entry) => entry.id === "nested-traversal")?.tile).toBeNull();
    // The whole block is dropped and counted once per entry, even when the entry
    // survives on aliases (ADR-0004 §3.3).
    expect(catalogue.dropped).toBe(9);
  });

  it("defaults name/alt to the id and clamps a focus pair", () => {
    const catalogue = normalizeCatalogue(
      manifest([photo({ id: "named", name: undefined, alt: undefined, focus: { x: 2, y: -1 } })]),
    );
    const entry = catalogue.photos[0];

    expect(entry?.name).toBe("named");
    expect(entry?.alt).toBe("named");
    expect(entry?.focus).toEqual({ x: 1, y: 0 });
  });

  it("refuses a manifest without generated or photos", () => {
    expect(() => normalizeCatalogue({ source: "photos", photos: [] })).toThrow(ManifestError);
    expect(() => normalizeCatalogue({ generated: "2026-12-01T00:00:00.000Z" })).toThrow(
      ManifestError,
    );
    expect(() => normalizeCatalogue(null)).toThrow(ManifestError);
  });

  it("keeps a genuinely empty catalogue as an empty list", () => {
    const catalogue = normalizeCatalogue(manifest([]));
    expect(catalogue.photos).toEqual([]);
    expect(catalogue.dropped).toBe(0);
  });
});

describe("localized", () => {
  it("returns a string unchanged and falls back en → de", () => {
    expect(localized("Elsa", "de")).toBe("Elsa");
    expect(localized({ de: "Blick", en: "Look" }, "en")).toBe("Look");
    expect(localized({ de: "Blick" }, "en")).toBe("Blick");
    expect(localized(undefined, "de")).toBe("");
  });
});

describe("coverPhoto", () => {
  const entry = (id: string, tile: string | null, renderable = true): CataloguePhoto => ({
    id,
    name: id,
    alt: id,
    width: 1,
    height: 1,
    tile,
    focus: null,
    renderable,
    demo: false,
  });

  it("takes the first renderable photo with a tile", () => {
    expect(coverPhoto([entry("a", null), entry("b", null, false), entry("c", "/tile.webp")])?.id).toBe(
      "c",
    );
    expect(coverPhoto([entry("a", null)])).toBeNull();
  });
});

describe("newArrivalCount", () => {
  const photos: readonly CataloguePhoto[] = ["a", "b", "c"].map((id) => ({
    id,
    name: id,
    alt: id,
    width: 1,
    height: 1,
    tile: null,
    focus: null,
    renderable: true,
    demo: false,
  }));

  it("is silent without a previous stamp or with the same stamp", () => {
    expect(newArrivalCount(photos, new Set(), null, "stamp-2")).toBe(0);
    expect(newArrivalCount(photos, new Set(), "stamp-2", "stamp-2")).toBe(0);
  });

  it("counts only unseen ids when the stamp moved", () => {
    expect(newArrivalCount(photos, new Set(["a"]), "stamp-1", "stamp-2")).toBe(2);
    expect(newArrivalCount(photos, new Set(["a", "b", "c"]), "stamp-1", "stamp-2")).toBe(0);
  });
});
