/**
 * Shared harness for the shipped-surface E2E suite (#24).
 *
 * The build under test is the B1/B3 shell: entrance, binder of four fixture
 * cards, card dialog and reset confirmation. Helpers here are the only source of
 * selectors and fixture facts, so a spec never invents a second one.
 *
 * No helper sleeps. Waits are web-first assertions, `expect.poll`, or a
 * condition the page actually reaches.
 */
import { expect, type Page } from "@playwright/test";

export const CTA_ID = "open-pack";
export const CARD_TILES = "#katalog .tile";
export const CARD_DIALOG = "dialog.card-dialog[open]";
export const RESET_DIALOG = "dialog.reset-sheet[open]";

/** Tile rung ceilings from `docs/test-plan.md` §7.2 (E-DLV-02). */
export const TILE_WEBP_CEILING = 36_000;
export const TILE_JPEG_CEILING = 55_000;

export interface CardFixture {
  readonly id: string;
  readonly name: string;
  readonly rarity: "common" | "rare" | "holo";
  readonly alt: string;
}

/** Mirrors the fixture set in `src/App.svelte`; the DOM is authoritative at run time. */
export const CARD_ONE: CardFixture = {
  id: "elsa-01",
  name: "Blickkontakt-Expertin",
  rarity: "holo",
  alt: "Elsa schläft zusammengerollt auf einer grünen Decke.",
};
export const CARD_TWO: CardFixture = {
  id: "elsa-02",
  name: "Deckenhöhlen-Späherin",
  rarity: "rare",
  alt: "Elsa blickt unter einer Decke hervor.",
};
export const CARD_THREE: CardFixture = {
  id: "elsa-03",
  name: "Fensterbank-Strategin",
  rarity: "common",
  alt: "Elsa sitzt auf der Fensterbank und schaut hinaus.",
};
export const CARD_FOUR: CardFixture = {
  id: "elsa-04",
  name: "Abfahrtsaal-Kundschafterin",
  rarity: "rare",
  alt: "Elsa sitzt im Auto und legt die Nase an die Scheibe.",
};

export const CARDS: readonly [CardFixture, CardFixture, CardFixture, CardFixture] = [
  CARD_ONE,
  CARD_TWO,
  CARD_THREE,
  CARD_FOUR,
];

export const tile = (page: Page, id: string) => page.locator(`[data-focus-id="${id}"]`);
export const cardDialog = (page: Page) => page.locator(CARD_DIALOG);
export const resetDialog = (page: Page) => page.locator(RESET_DIALOG);
export const resetTrigger = (page: Page) =>
  page.getByRole("button", { name: "Von vorn", exact: true });

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** `data-focus-id` of the active element, or `null` when it has none. */
export function focusId(page: Page): Promise<string | null> {
  return page.evaluate(() => document.activeElement?.getAttribute("data-focus-id") ?? null);
}

export function activeTag(page: Page): Promise<string> {
  return page.evaluate(() => document.activeElement?.tagName ?? "NONE");
}

export function activeText(page: Page): Promise<string> {
  return page.evaluate(() => document.activeElement?.textContent?.trim() ?? "");
}

export interface PageErrorLog {
  readonly errors: string[];
}

/**
 * Console errors and unhandled rejections are defects in a static app: no
 * expected third-party failure exists to excuse one. Assert the log is empty at
 * the end of a journey.
 */
export function watchPageErrors(page: Page): PageErrorLog {
  const log: PageErrorLog = { errors: [] };
  page.on("console", (message) => {
    if (message.type() === "error") log.errors.push(message.text());
  });
  page.on("pageerror", (error) => log.errors.push(error.message));
  return log;
}

export function expectNoPageErrors(log: PageErrorLog): void {
  expect(log.errors).toEqual([]);
}

export interface ImageResponseFact {
  readonly url: string;
  readonly bytes: number;
  readonly contentType: string;
}

export interface ImageResponseLog {
  readonly facts: ImageResponseFact[];
}

/** Record every image response so byte assertions measure the served body. */
export function watchImageResponses(page: Page): ImageResponseLog {
  const log: ImageResponseLog = { facts: [] };
  page.on("response", (response) => {
    if (response.request().resourceType() !== "image") return;
    void response
      .body()
      .then((body) => {
        log.facts.push({
          url: response.url(),
          bytes: body.length,
          contentType: response.headers()["content-type"] ?? "",
        });
      })
      .catch(() => {
        // An aborted request is not a served byte; the rendered-image check
        // catches the case where a visible image never resolved.
      });
  });
  return log;
}

/** Every rendered picture decoded, then every recorded response inside its rung. */export async function expectImagesWithinTileBudget(
  page: Page,
  log: ImageResponseLog,
): Promise<void> {
  // Lazy tiles below the fold only decode when scrolled near; a frame condition
  // per step keeps this deterministic without a sleep (same technique as lcp).
  await page.evaluate(async () => {
    const step = window.innerHeight;
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForFunction(() => [...document.images].every((image) => image.complete));
  const renderedUrls = await page
    .locator("img")
    .evaluateAll((images) =>
      [
        ...new Set(
          images.map((image) => {
            const element = image as HTMLImageElement;
            return element.currentSrc || element.src;
          }),
        ),
      ].filter((url) => url.length > 0),
    );
  // The browsers coalesce duplicate URLs: four tiles may share one picture and
  // therefore one response. The invariant is per URL, not per element.
  await expect
    .poll(() => new Set(log.facts.map((fact) => fact.url)).size, {
      message: "every rendered image URL must have a recorded response",
      timeout: 10_000,
    })
    .toBeGreaterThanOrEqual(renderedUrls.length);

  for (const url of renderedUrls) {
    expect(log.facts.map((fact) => fact.url), `${url} was never served`).toContain(url);
  }

  for (const fact of log.facts) {
    const ceiling = fact.contentType === "image/webp" ? TILE_WEBP_CEILING : TILE_JPEG_CEILING;
    expect(fact.bytes, `${fact.url} is ${fact.bytes} B`).toBeGreaterThan(0);
    expect(fact.bytes, `${fact.url} is ${fact.bytes} B`).toBeLessThanOrEqual(ceiling);
  }
}

export interface FocusStop {
  readonly tag: string;
  readonly id: string;
  readonly label: string;
  readonly inDialog: boolean;
}

/** Press Tab `count` times from the current position and describe each stop. */
export async function tabStops(page: Page, count: number): Promise<FocusStop[]> {
  const stops: FocusStop[] = [];
  for (let index = 0; index < count; index += 1) {
    await page.keyboard.press("Tab");
    stops.push(
      await page.evaluate(() => {
        const active = document.activeElement;
        if (!(active instanceof HTMLElement)) {
          return { tag: "NONE", id: "", label: "", inDialog: false };
        }
        return {
          tag: active.tagName,
          id: active.getAttribute("data-focus-id") ?? active.id,
          label: (active.getAttribute("aria-label") ?? active.textContent ?? "").trim().slice(0, 80),
          inDialog: active.closest("dialog[open]") !== null,
        };
      }),
    );
  }
  return stops;
}

/** DOM order equals reading order: sorted by top, then left. */
export function tilesReadInDomOrder(page: Page): Promise<boolean> {
  return page
    .locator(CARD_TILES)
    .evaluateAll((tiles) => {
      const sorted = tiles
        .map((element, index) => {
          const rect = element.getBoundingClientRect();
          return { index, top: Math.round(rect.top), left: Math.round(rect.left) };
        })
        .sort((a, b) => a.top - b.top || a.left - b.left);
      return sorted.every((entry, position) => entry.index === position);
    });
}

/**
 * Wait until every *finite* animation has settled. The foil glint animates
 * forever by design; waiting on it would never resolve, and excluding it is what
 * keeps geometry assertions deterministic without a sleep.
 */
export async function settleFiniteAnimations(page: Page): Promise<void> {
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            document.getAnimations().filter((animation) => {
              const timing = animation.effect?.getTiming();
              return (
                animation.playState === "running" &&
                timing !== undefined &&
                timing.iterations !== Infinity
              );
            }).length,
        ),
      { message: "finite animations must settle", timeout: 10_000 },
    )
    .toBe(0);
}

/**
 * Seed collection keys, then reload so boot hydration reads them. The default
 * URL is the binder fixture; the axe scan passes its own `?new=` variant.
 */
export async function seedCollection(
  page: Page,
  entries: Readonly<Record<string, string>>,
  url = "/?binder=fixture",
): Promise<void> {
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.evaluate((values) => {
    for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value);
  }, entries);
  await page.reload({ waitUntil: "domcontentloaded" });
}

