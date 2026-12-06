/**
 * Catalogue → binder adapter (#16, B3 seam). The real route must feed the same
 * card contract as the fixture route, including `set`/`chase` and the placeholder
 * fallback when the archive has no renderable tile.
 */
import { expect, it } from "vitest";
import { binderCardFromCatalogue } from "$lib/domain/collection-cards";
import type { CataloguePhoto } from "$lib/domain/manifest";

const photo: CataloguePhoto = {
  id: "fx-01",
  name: { de: "Karte 1", en: "Card 1" },
  alt: { de: "Elsa, Motiv 1", en: "Elsa, picture 1" },
  width: 540,
  height: 720,
  tile: "/photos/thumbs/fx-01.webp?v=1",
  focus: { x: 0.5, y: 0.42 },
  renderable: true,
  demo: false,
  set: "nap-wing",
  chase: true,
};

it("maps identity, photo, room and chase from the catalogue record", () => {
  const card = binderCardFromCatalogue(photo, 0, "de");

  expect(card).toMatchObject({
    id: "fx-01",
    number: "No. 01",
    name: "Karte 1",
    set: "nap-wing",
    chase: true,
    photo: {
      src: "/photos/thumbs/fx-01.webp?v=1",
      alt: "Elsa, Motiv 1",
      width: 540,
      height: 720,
      focus: { x: 0.5, y: 0.42 },
    },
  });
  expect(card.rarity).toBe("common");
  expect(card.rarityLabel).toBe("Häufig");
});

it("maps the detail and download rungs, and no original ever becomes one", () => {
  const withRungs: CataloguePhoto = {
    ...photo,
    detail: "/photos/derived/detail/fx-01.webp",
    download: "/photos/derived/download/fx-01.webp",
  };
  const card = binderCardFromCatalogue(withRungs, 0, "de");
  expect(card.renditions).toEqual({
    detail: { src: "/photos/derived/detail/fx-01.webp", width: 540, height: 720 },
    download: { url: "/photos/derived/download/fx-01.webp", filename: "fx-01.jpg" },
  });

  const original: CataloguePhoto = {
    ...photo,
    detail: null,
    download: null,
  };
  expect(binderCardFromCatalogue(original, 0, "de").renditions).toBeUndefined();
});

it("uses the locale and the placeholder fallback for a missing tile/focus", () => {
  const bare: CataloguePhoto = {
    id: "fx-02",
    name: { de: "Karte 2", en: "Card 2" },
    alt: { de: "Elsa, Motiv 2", en: "Elsa, picture 2" },
    width: 540,
    height: 720,
    tile: null,
    focus: null,
    renderable: false,
    demo: false,
  };
  const card = binderCardFromCatalogue(bare, 1, "en");

  expect(card.name).toBe("Card 2");
  expect(card.number).toBe("No. 02");
  expect(card.photo.src).toBe("/img/photo-unavailable.webp");
  expect(card.photo.alt).toBe("Elsa, picture 2");
  expect(card.photo.focus).toBeUndefined();
  expect(card.set).toBeNull();
  expect(card.chase).toBe(false);
  expect(card.rarity).toBe("common");
  expect(card.rarityLabel).toBe("Common");
});
