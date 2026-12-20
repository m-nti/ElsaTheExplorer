import type { Page } from "@playwright/test";

/**
 * The four-card Elsa catalogue for the B6 reading-room specs.
 *
 * The preview serves `dist/` with no manifest, so every detail spec installs
 * this deterministic four-card list. It carries the `detail`/`download` rungs
 * the production manifest adapter reads, so the specs exercise the real
 * `CataloguePhoto -> renditions` path rather than a component-only shortcut.
 */
export const DETAIL_RENDITION = "/img/photo-unavailable-detail.webp";
export const DOWNLOAD_RENDITION = "/img/photo-unavailable-download.webp";

const CARDS = [
  {
    id: "elsa-01",
    number: "No. 01",
    name: { de: "Blickkontakt-Expertin", en: "Blickkontakt-Expertin" },
    alt: { de: "Elsa schläft zusammengerollt auf einer grünen Decke.", en: "Elsa curled up asleep on a green blanket." },
    set: "portrait-room",
    rarity: "holo",
  },
  {
    id: "elsa-02",
    number: "No. 02",
    name: { de: "Deckenhöhlen-Späherin", en: "Deckenhöhlen-Späherin" },
    alt: { de: "Elsa blickt unter einer Decke hervor.", en: "Elsa peeks out from under a blanket." },
    set: "nap-wing",
    rarity: "rare",
  },
  {
    id: "elsa-03",
    number: "No. 03",
    name: { de: "Fensterbank-Strategin", en: "Fensterbank-Strategin" },
    alt: { de: "Elsa sitzt auf der Fensterbank und schaut hinaus.", en: "Elsa sits on the windowsill looking out." },
    rarity: "common",
  },
  {
    id: "elsa-04",
    number: "No. 04",
    name: { de: "Abfahrtsaal-Kundschafterin", en: "Abfahrtsaal-Kundschafterin" },
    alt: { de: "Elsa sitzt im Auto und legt die Nase an die Scheibe.", en: "Elsa sits in the car with her nose to the window." },
    set: "departure-hall",
    rarity: "rare",
  },
] as const;

export const ELSA_CATALOGUE = {
  generated: "2026-12-06T00:00:00.000Z",
  source: "photos",
  photos: CARDS.map((card) => ({
    id: card.id,
    name: card.name,
    alt: card.alt,
    width: 1200,
    height: 900,
    images: {
      tile: { webp: "/img/photo-unavailable.webp" },
      detail: { webp: DETAIL_RENDITION },
      download: { webp: DOWNLOAD_RENDITION },
    },
    focus: { x: 0.5, y: 0.42 },
    ...("set" in card ? { set: card.set } : {}),
    rarity: card.rarity,
    ...(card.id === "elsa-01" ? { chase: true } : {}),
  })),
} as const;

export async function mockElsaCatalogue(
  page: Page,
  body: unknown = ELSA_CATALOGUE,
): Promise<void> {
  await page.route("**/photos.php**", (route) => route.fulfill({ json: body }));
  await page.route("**/photos.json**", (route) => route.fulfill({ json: body }));
}
