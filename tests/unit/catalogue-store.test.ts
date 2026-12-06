/**
 * Catalogue store (#14): the four phases the hall renders.
 *
 * The store starts in `loading`, so the first paint is the shell with a disabled
 * CTA — never a blank await. Empty and Error are separate phases, because the
 * stage's copy, seal and announcement differ.
 */
import { describe, expect, it } from "vitest";
import { CatalogueStore } from "$lib/stores/catalogue.svelte";
import type { CatalogueFetch } from "$lib/io/catalogue";

const MANIFEST = {
  generated: "2026-12-01T00:00:00.000Z",
  source: "photos",
  photos: [
    {
      id: "fx-01",
      name: "Blickkontakt",
      alt: "Elsa schaut",
      width: 540,
      height: 720,
      images: { tile: { webp: "/photos/thumbs/fx-01.webp" } },
    },
  ],
} as const;

function fetchWith(body: unknown): CatalogueFetch {
  return async () => ({ ok: true, json: async () => body });
}

describe("CatalogueStore", () => {
  it("starts in loading with the CTA disabled and no cover", () => {
    const store = new CatalogueStore();

    expect(store.phase).toBe("loading");
    expect(store.ready).toBe(false);
    expect(store.ctaDisabled).toBe(true);
    expect(store.total).toBe(0);
    expect(store.cover).toBeNull();
  });

  it("becomes ready on a populated manifest and enables the CTA", async () => {
    const store = new CatalogueStore();

    await store.load({ fetchImpl: fetchWith(MANIFEST) });

    expect(store.phase).toBe("ready");
    expect(store.ready).toBe(true);
    expect(store.ctaDisabled).toBe(false);
    expect(store.total).toBe(1);
    expect(store.generated).toBe(MANIFEST.generated);
    expect(store.cover?.tile).toBe("/photos/thumbs/fx-01.webp");
  });

  it("keeps empty distinct from error, both with the CTA disabled", async () => {
    const empty = new CatalogueStore();
    await empty.load({ fetchImpl: fetchWith({ ...MANIFEST, photos: [] }) });
    expect(empty.phase).toBe("empty");
    expect(empty.ctaDisabled).toBe(true);
    expect(empty.total).toBe(0);

    const error = new CatalogueStore();
    await error.load({
      fetchImpl: async () => ({ ok: false, json: async () => ({}) }),
    });
    expect(error.phase).toBe("error");
    expect(error.ctaDisabled).toBe(true);
    expect(error.total).toBe(0);
  });

  it("owns the Zuwachs count and clears it when a new card is collected", () => {
    const store = new CatalogueStore();

    store.setArrivals(2);
    expect(store.newCount).toBe(2);
    store.clearZuwachs();
    expect(store.newCount).toBe(0);
  });
});
