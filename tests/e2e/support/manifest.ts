import type { Page } from "@playwright/test";

/**
 * Deterministic catalogue routes for the entrance-hall spec. The real preview
 * serves `dist/` without a manifest; the stage tests replace both sources so a
 * run never depends on the owner's `photos/` folder or the PHP runtime.
 */
export interface FixturePhoto {
  readonly id: string;
  readonly name: { readonly de: string; readonly en: string };
  readonly alt: { readonly de: string; readonly en: string };
  readonly mood: { readonly de: string; readonly en: string };
  readonly description: { readonly de: string; readonly en: string };
  readonly width: number;
  readonly height: number;
  readonly images: { readonly tile: { readonly webp: string } };
  readonly set?: string;
}

export const READY_MANIFEST = {
  generated: "2026-12-01T00:00:00.000Z",
  source: "photos",
  photos: Array.from({ length: 8 }, (_, index): FixturePhoto => {
    const id = `fx-0${index + 1}`;
    return {
      id,
      name: { de: `Karte ${index + 1}`, en: `Card ${index + 1}` },
      alt: { de: `Elsa, Motiv ${index + 1}`, en: `Elsa, picture ${index + 1}` },
      mood: { de: `aufmerksam ${index + 1}`, en: `attentive ${index + 1}` },
      description: {
        de: `Elsa wartet auf Hinweis ${index + 1}.`,
        en: `Elsa waits for clue ${index + 1}.`,
      },
      width: 540,
      height: 720,
      images: { tile: { webp: `/img/photo-unavailable.webp?v=${id}` } },
      ...(index === 0 ? { set: "portrait-room" } : {}),
    };
  }),
} as const;

export const EMPTY_MANIFEST = { ...READY_MANIFEST, photos: [] } as const;

/**
 * Eight catalogue cards with Elsa ids, so a test can seed a real seen id and
 * prove the hall and Die Sammlung read the same catalogue.
 */
export const EIGHT_CARD_MANIFEST = {
  ...READY_MANIFEST,
  photos: READY_MANIFEST.photos.map((photo, index) => ({
    ...photo,
    id: `cat-0${index + 1}`,
  })),
} as const;

export async function mockCatalogue(page: Page, body: unknown = READY_MANIFEST): Promise<void> {
  await page.route("**/photos.php**", (route) => route.fulfill({ json: body }));
  await page.route("**/photos.json**", (route) => route.fulfill({ json: body }));
}

export async function mockCatalogueHold(
  page: Page,
  body: unknown = READY_MANIFEST,
): Promise<() => void> {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  for (const pattern of ["**/photos.php**", "**/photos.json**"]) {
    await page.route(pattern, async (route) => {
      await gate;
      await route.fulfill({ json: body });
    });
  }
  return release;
}

export async function mockCatalogueError(page: Page): Promise<void> {
  await page.route("**/photos.php**", (route) => route.fulfill({ status: 500, body: "down" }));
  await page.route("**/photos.json**", (route) => route.fulfill({ status: 500, body: "down" }));
}

export async function seedReturnVisit(page: Page, seen: readonly string[]): Promise<void> {
  await page.addInitScript(
    ({ ids }) => {
      localStorage.setItem(
        "lucky-elsa.flags.v1",
        JSON.stringify({ lastManifestStamp: "2026-11-01T00:00:00.000Z" }),
      );
      localStorage.setItem("lucky-elsa.seen.v2", JSON.stringify({ v: 2, data: ids }));
    },
    { ids: [...seen] },
  );
}
