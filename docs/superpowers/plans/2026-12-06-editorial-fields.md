# Editorial Fields on Real Cards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Real catalogue cards render their editorial content — mood, story, keyword, three Fantasiewerte and the print line — instead of an empty card face.

**Architecture:** Widen the bounded manifest view with two optional `Localized` editorial fields (`mood`, `description`), carry them through the one adapter that already turns `CataloguePhoto` into `BinderCard`, and derive the non-manifest fields (stats, serial, keyword) deterministically from data already present. `photos.php`, the static generator and the normalizer keep one contract; the card layout is untouched.

**Tech Stack:** Svelte 5, Vite 8, TypeScript 7 (strict, native compiler), Vitest 5, Playwright 1.65, Panda CSS.

**Spec:** GitHub issue #158 · `docs/adr/ADR-0004-manifest-contract.md` · `design/copy/copy-deck.md` (`card.stats.label`, `card.credit`) · `design/gdd/collection-meta.md` R-I.

## Global Constraints

- No per-card editorial table is invented. Every non-manifest value is derived from the id, the catalogue position or the canon copy.
- `Localized = string | { de: string; en?: string }`; a missing `en` falls back to `de`.
- A malformed optional field drops **only that field**, keeps the entry, and increments the existing `dropped` counter once (the ADR-0004 §3.3 `images` precedent). An absent or empty value is not malformed and is not counted.
- `photos.php` remains the runtime manifest source. Its emitted `mood` / `description` are strings or bilingual objects; the normalizer must accept both.
- The card layout, zone bands, rungs, tilt and the tile URL guard do not change. `CardFace.svelte` receives data only.
- DE/EN copy added to `src/lib/stores/dictionary.ts`; no literal DE copy in the adapter.
- No exclamation marks in the new dictionary values (i18n gate), no retired vocabulary (`Sammelheft`, `Katalog`, `Catalogue`, `gesehen`, `binder`).
- The serial follows the existing card model (`ELSA · 0001 / 0004`): four-digit zero padding, position over total.
- Gate order: `npm run lint`, `npm run check:ts`, `npm run check`, `npm run stylelint`, targeted Vitest, targeted Playwright, then `npm run verify`.

## Field → Zone Decisions

| Manifest / canon source | Card field | Zone | Rule |
| --- | --- | --- | --- |
| `mood` | `mood` | plate row 2 | `localized`; absent → `""` |
| `description` | `story` | band 4, `.copy` | `localized`; absent → `""` |
| `caption` | — | not carried | No card-face zone consumes it. The printed frame's caption is `photo.alt` (`CardFace.svelte` comment). The print line is canon copy, not `caption`. |
| `card.stats.label` (canon) | `printLine` | band 4, `.print-line` | DE `Fantasiewerte · mit voller Überzeugung`, EN `Imaginary stats · held with conviction` |
| id + trait salt (FNV-1a) | `stats[3]` | band 5 | `60 + fnv1a(id + "#stat:" + trait) % 40`; labels `Blickkontakt` / `Ruhe` / `Reiselust` |
| mood → description | `keyword` | model only (no band) | First letter-word of the localized mood; else first word of the story; else `""`. Derived, never invented. |
| fixed edition mark | `edition` | strip | `Erste Auflage · Serie I` (no manifest field exists) |
| catalogue position + total | `serial` | foot | `ELSA · 0001 / 0064` (four-digit padding, position over total) |
| `card.credit` (canon) | `credit` | foot | DE `Elsa the Explorer · 1. Auflage`, EN `Elsa the Explorer · 1st edition` |

## Review Focus

- An empty-string `mood`/`description` (what `photos.php` emits for an un-captioned photo) must normalize as absent and must not increase `dropped`; only a wrong type counts.
- A malformed optional field must keep the photo and its other editorial field; one bad `mood` cannot blank a valid `description` or drop the card.
- Every derived stat value stays inside 60–99 for arbitrary ids, including the empty string and ids that hash to the top of the 32-bit range.
- A manifest with no `mood`/`description` at all still renders a card (empty optional zones) with non-empty stats and print line; no throw, no placeholder text invented.
- `en` missing on either field falls back to `de` in the adapter, pinned by a unit row.

---

### Task 1: Normalizer carries `mood` and `description`

**Files:**
- Modify: `src/lib/domain/manifest.ts` (`CataloguePhoto`, one optional-field helper, `normalizeCatalogue`)
- Test: `tests/unit/catalogue-manifest.test.ts`

**Interfaces:**
- Produces: `CataloguePhoto.mood?: Localized`, `CataloguePhoto.description?: Localized`.
- Produces: absent/empty → property omitted; malformed → property omitted and `dropped` +1.

- [ ] **Step 1: Write the failing tests**

Add to `tests/unit/catalogue-manifest.test.ts`:

```ts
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
```

- [ ] **Step 2: Run the tests and watch them fail**

Run: `npx vitest run tests/unit/catalogue-manifest.test.ts`
Expected: FAIL — `entry.mood` is `undefined` for a valid mood; malformed tests do not count; the existing deep-equal test also fails once the new own properties appear.

- [ ] **Step 3: Implement the optional field**

In `src/lib/domain/manifest.ts`, add to `CataloguePhoto`:

```ts
  /** Optional editorial mood (ADR-0004); absent when not authored. */
  readonly mood?: Localized;
  /** Optional editorial story, mapped to `story` by the binder adapter. */
  readonly description?: Localized;
```

Add a helper beside `asLocalized`:

```ts
/**
 * Optional editorial field. Absent/empty is silent (the PHP emitter sends `""`
 * for an un-captioned photo); a wrong type drops the field, not the entry, and
 * is counted once like a dropped `images` block (ADR-0004 §3.3).
 */
function optionalLocalized(value: unknown): { readonly value?: Localized; readonly invalid: boolean } {
  if (value === undefined || value === null) return { invalid: false };
  if (typeof value === "string") {
    return value.trim() === "" ? { invalid: false } : { value, invalid: false };
  }
  if (Array.isArray(value) && value.length === 0) return { invalid: false };
  const parsed = asLocalized(value);
  return parsed === null ? { invalid: true } : { value: parsed, invalid: false };
}
```

Inside the per-entry loop, before `photos.push`:

```ts
    const mood = optionalLocalized(entry.mood);
    const description = optionalLocalized(entry.description);
    if (mood.invalid) dropped += 1;
    if (description.invalid) dropped += 1;
```

Push the fields only when present:

```ts
      Object.freeze({
        id,
        name,
        alt,
        width,
        height,
        tile: tileOf(entry, imagesSafe),
        focus,
        renderable,
        demo,
        set,
        chase,
        ...(mood.value === undefined ? {} : { mood: mood.value }),
        ...(description.value === undefined ? {} : { description: description.value }),
      }),
```

Update the first test's `toEqual` expectation to include the new fields only where the fixture authored them (the base `photo()` does not, so the existing expected object stays unchanged).

- [ ] **Step 4: Run the tests and watch them pass**

Run: `npx vitest run tests/unit/catalogue-manifest.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/domain/manifest.ts tests/unit/catalogue-manifest.test.ts
git commit -m "feat(manifest): carry optional mood and description through the normalizer (#158)"
```

---

### Task 2: Deterministic Fantasiewerte and canon copy

**Files:**
- Create: `src/lib/domain/card-stats.ts`
- Modify: `src/lib/stores/dictionary.ts`
- Test: `tests/unit/collection-cards.test.ts` (new describes; task 3 also edits this file)

**Interfaces:**
- Produces: `fantasyStats(id: string, locale: Locale): readonly CardStat[]` — three rows, values `60..99`, labels from the dictionary.
- Produces: dictionary keys `card.stats.label`, `card.stat.eyeContact`, `card.stat.calm`, `card.stat.travel`, `card.credit`.

- [ ] **Step 1: Write the failing tests**

Add to `tests/unit/collection-cards.test.ts`:

```ts
import { fantasyStats } from "$lib/domain/card-stats";

it("derives three Fantasiewerte in 60-99, deterministic per id", () => {
  const first = fantasyStats("fx-01", "de");
  const again = fantasyStats("fx-01", "de");
  expect(first).toEqual(again);
  expect(first.map((stat) => stat.label)).toEqual(["Blickkontakt", "Ruhe", "Reiselust"]);
  for (const stat of first) {
    const value = Number(stat.value);
    expect(Number.isInteger(value)).toBe(true);
    expect(value).toBeGreaterThanOrEqual(60);
    expect(value).toBeLessThanOrEqual(99);
  }
  expect(fantasyStats("fx-02", "de")).not.toEqual(first);
  expect(fantasyStats("fx-01", "en").map((stat) => stat.label)).toEqual([
    "Eye contact",
    "Calm",
    "Wanderlust",
  ]);
});
```

- [ ] **Step 2: Run and watch it fail**

Run: `npx vitest run tests/unit/collection-cards.test.ts`
Expected: FAIL — cannot resolve `$lib/domain/card-stats`.

- [ ] **Step 3: Implement the module and dictionary values**

Create `src/lib/domain/card-stats.ts`:

```ts
/**
 * The three openly imaginary stats (PRD F2a). Values are derived, never
 * authored: the same id always prints the same numbers, and every value lands
 * in 60-99 so a card can never read as a real measurement outside the scale.
 */
import type { CardStat } from "$lib/domain/card";
import { fnv1a } from "$lib/domain/rarity";
import { DICTIONARIES, type Locale, type MessageKey } from "$lib/stores/dictionary";

export const FANTASY_STAT_KEYS = ["eyeContact", "calm", "travel"] as const;

const LABELS = {
  eyeContact: "card.stat.eyeContact",
  calm: "card.stat.calm",
  travel: "card.stat.travel",
} as const satisfies Record<(typeof FANTASY_STAT_KEYS)[number], MessageKey>;

export function fantasyStats(id: string, locale: Locale): readonly CardStat[] {
  return FANTASY_STAT_KEYS.map((key) => ({
    label: DICTIONARIES[locale][LABELS[key]],
    value: String(60 + (fnv1a(`${id}#stat:${key}`) % 40)),
  }));
}
```

Add the keys to `MessageKey` and both dictionaries (`src/lib/stores/dictionary.ts`):

```ts
  | "card.stats.label"
  | "card.stat.eyeContact"
  | "card.stat.calm"
  | "card.stat.travel"
  | "card.credit"
```

```ts
  "card.stats.label": "Fantasiewerte · mit voller Überzeugung",
  "card.stat.eyeContact": "Blickkontakt",
  "card.stat.calm": "Ruhe",
  "card.stat.travel": "Reiselust",
  "card.credit": "Elsa the Explorer · 1. Auflage",
```

```ts
  "card.stats.label": "Imaginary stats · held with conviction",
  "card.stat.eyeContact": "Eye contact",
  "card.stat.calm": "Calm",
  "card.stat.travel": "Wanderlust",
  "card.credit": "Elsa the Explorer · 1st edition",
```

- [ ] **Step 4: Run and watch it pass**

Run: `npx vitest run tests/unit/collection-cards.test.ts tests/unit/i18n.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/domain/card-stats.ts src/lib/stores/dictionary.ts tests/unit/collection-cards.test.ts
git commit -m "feat(card): derive Fantasiewerte and add their canon labels (#158)"
```

---

### Task 3: Adapter maps every editorial field

**Files:**
- Modify: `src/lib/domain/collection-cards.ts`
- Modify: `src/App.svelte` (pass the catalogue total)
- Test: `tests/unit/collection-cards.test.ts`

**Interfaces:**
- Consumes: `CataloguePhoto.mood?: Localized`, `.description?: Localized` (Task 1); `fantasyStats` (Task 2).
- Produces: `binderCardFromCatalogue(photo, index, locale, total)`; `total` is the catalogue length and feeds the serial denominator. Existing three-argument calls keep compiling with `total` required at the App call site only.

- [ ] **Step 1: Write the failing tests**

Extend the base fixture in `tests/unit/collection-cards.test.ts`:

```ts
const photo: CataloguePhoto = {
  // ...existing fields,
  mood: { de: "aufmerksam bis zur Nasenspitze", en: "alert to the tip of her nose" },
  description: { de: "Sie wartet auf den nächsten Hinweis.", en: "She waits for the next clue." },
};
```

Replace the first test body's `binderCardFromCatalogue(photo, 0, "de")` with `binderCardFromCatalogue(photo, 0, "de", 64)` and add:

```ts
it("maps mood, story, keyword, stats, print line, serial, credit and edition", () => {
  const card = binderCardFromCatalogue(photo, 0, "de", 64);

  expect(card.mood).toBe("aufmerksam bis zur Nasenspitze");
  expect(card.story).toBe("Sie wartet auf den nächsten Hinweis.");
  expect(card.keyword).toBe("aufmerksam");
  expect(card.printLine).toBe("Fantasiewerte · mit voller Überzeugung");
  expect(card.edition).toBe("Erste Auflage · Serie I");
  expect(card.serial).toBe("ELSA · 0001 / 0064");
  expect(card.credit).toBe("Elsa the Explorer · 1. Auflage");
  expect(card.stats).toHaveLength(3);
  expect(card.stats.every((stat) => Number(stat.value) >= 60 && Number(stat.value) <= 99)).toBe(true);
});

it("localizes the editorial fields and falls back en to de", () => {
  const card = binderCardFromCatalogue(
    { ...photo, mood: { de: "wach" }, description: { de: "Sie wartet." } },
    7,
    "en",
    8,
  );
  expect(card.mood).toBe("wach");
  expect(card.story).toBe("Sie wartet.");
  expect(card.printLine).toBe("Imaginary stats · held with conviction");
  expect(card.serial).toBe("ELSA · 0008 / 0008");
  expect(card.credit).toBe("Elsa the Explorer · 1st edition");
});

it("stays empty-safe when the manifest has no editorial fields", () => {
  const card = binderCardFromCatalogue(
    { ...photo, mood: undefined, description: undefined },
    1,
    "de",
    8,
  );
  expect(card.mood).toBe("");
  expect(card.story).toBe("");
  expect(card.keyword).toBe("");
  expect(card.stats).toHaveLength(3);
  expect(card.printLine).not.toBe("");
});
```

Update the bare-fixture test to pass a fourth argument (`8`) and assert the new empty fields.

- [ ] **Step 2: Run and watch it fail**

Run: `npx vitest run tests/unit/collection-cards.test.ts`
Expected: FAIL — `mood` is `""`, `story` is `""`, `stats` is `[]`, serial is `""`.

- [ ] **Step 3: Implement the adapter**

In `src/lib/domain/collection-cards.ts`:

```ts
import { fantasyStats } from "$lib/domain/card-stats";

/** The fixed edition mark; the manifest carries no edition field. */
export const CARD_EDITION = "Erste Auflage · Serie I";

const SERIAL_WIDTH = 4;

function padded(value: number): string {
  return String(value).padStart(SERIAL_WIDTH, "0");
}

/** `ELSA · 0001 / 0064` — the existing card model's four-digit serial. */
export function cardSerial(index: number, total: number): string {
  const denominator = Math.max(index + 1, total);
  return formatMessage(DICTIONARIES.de["card.serial"], {
    number: `${padded(index + 1)} / ${padded(denominator)}`,
  });
}

/** First letter-word of the mood, else the story; `""` when neither exists. */
export function keywordFrom(mood: string, story: string): string {
  for (const source of [mood, story]) {
    const match = /\p{L}[\p{L}\p{N}-]*/u.exec(source);
    if (match !== null) return match[0];
  }
  return "";
}

export function binderCardFromCatalogue(
  photo: CataloguePhoto,
  index: number,
  locale: Locale,
  total: number,
): BinderCard {
  const rarity = intrinsicRarity(photo);
  const mood = localized(photo.mood, locale);
  const story = localized(photo.description, locale);
  return {
    id: photo.id,
    number: `No. ${String(index + 1).padStart(2, "0")}`,
    name: localized(photo.name, locale),
    mood,
    rarity,
    rarityLabel: DICTIONARIES[locale][RARITY_LABEL_KEYS[rarity]],
    stars: cardStars(rarity),
    edition: CARD_EDITION,
    keyword: keywordFrom(mood, story),
    story,
    printLine: DICTIONARIES[locale]["card.stats.label"],
    stats: fantasyStats(photo.id, locale),
    serial: cardSerial(index, total),
    credit: DICTIONARIES[locale]["card.credit"],
    photo: { /* unchanged */ },
    set: photo.set ?? null,
    chase: photo.chase === true,
  };
}
```

Import `formatMessage` alongside `DICTIONARIES` from the dictionary. `card.serial` is identical in both locales, so reading the DE template is intentional and locale-neutral; note it in one comment.

In `src/App.svelte`:

```ts
      binderCardFromCatalogue(photo, index, i18n.locale, catalogue.photos.length),
```

- [ ] **Step 4: Run and watch it pass**

Run: `npx vitest run tests/unit/collection-cards.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/domain/collection-cards.ts src/App.svelte tests/unit/collection-cards.test.ts
git commit -m "feat(binder): map real collection cards' editorial fields (#158)"
```

---

### Task 4: Parity across the three emitters

**Files:**
- Modify: `tests/unit/photo-derivatives.test.ts`
- (No emitter change needed: `photos.php:2861-2865` and `scripts/photo-derivatives.mjs:618-623` already emit both fields.)

**Interfaces:**
- Consumes: the unchanged `mood`/`description` keys emitted by both generators.
- Produces: a parity assertion that both emitters agree on `mood`/`description`, and that the un-captioned entry normalizes as absent.

- [ ] **Step 1: Write the failing parity assertion**

Add `mood` and `description` to `CAPTIONS_PLAIN` for `rotated.jpg`:

```ts
const CAPTIONS_PLAIN = {
  "rotated.jpg": {
    name: { de: "Gedreht", en: "Rotated" },
    alt: { de: "Ein Testbild.", en: "A test image." },
    mood: { de: "gedreht und gelassen", en: "rotated and composed" },
    description: { de: "Ein Testbild mit Meinung.", en: "A test image with an opinion." },
  },
};
```

Inside the per-entry parity loop, after the aspect assertion:

```ts
        expect(staticEntry.mood, `${label}: ${runtimeEntry.filename} mood`).toEqual(runtimeEntry.mood);
        expect(staticEntry.description, `${label}: ${runtimeEntry.filename} description`).toEqual(
          runtimeEntry.description,
        );
```

Add one test that normalizes both manifests and compares the editorial fields through the one normalizer:

```ts
  it("normalizes mood and description identically from all emitters", () => {
    // reuse the `parity` run directory and harness from the test above
    const { normalizeCatalogue } = await import("$lib/domain/manifest");
    // ...
    expect(normalizedStatic.photos.map((p) => [p.id, p.mood, p.description])).toEqual(
      normalizedRuntime.photos.map((p) => [p.id, p.mood, p.description]),
    );
    // the un-captioned entry stays a valid card with no editorial fields
    expect(normalizedStatic.photos.find((p) => p.id === "landscape")?.mood).toBeUndefined();
  });
```

- [ ] **Step 2: Run and watch it fail (or skip honestly without PHP)**

Run: `npx vitest run tests/unit/photo-derivatives.test.ts -t "parity"`
Expected: FAIL on the new assertions if PHP is available; **skipped honestly** when `php -v` is absent. Record which in the PR. Without PHP, the presence of the assertions is still verified by the TypeScript gate.

- [ ] **Step 3: Fix anything the parity run exposes**

Expected no emitter change. If the static emitter omits an empty `mood` while PHP emits `""`, keep both keys (the normalizer treats `""` as absent). Do not change the field set: ADR-0004 makes the keys part of the contract.

- [ ] **Step 4: Run and watch it pass**

Run: `npx vitest run tests/unit/photo-derivatives.test.ts -t "parity"`
Expected: PASS (or skipped, with the reason recorded).

- [ ] **Step 5: Commit**

```bash
git add tests/unit/photo-derivatives.test.ts
git commit -m "test(parity): pin mood and description across all emitters (#158)"
```

---

### Task 5: The real route renders a filled card (e2e + axe)

**Files:**
- Modify: `tests/e2e/support/manifest.ts` (give the mocked photos mood/description)
- Create: `tests/e2e/editorial-fields.spec.ts`
- Test: `tests/e2e/a11y.axe.spec.ts` (the existing stage scan now covers the filled card)

**Interfaces:**
- Consumes: the real route (`/` with `mockCatalogue`) after Task 3.
- Produces: an assertion that the first card dialog carries non-empty `.mood`, `.story .copy`, three `.stat`s and the canon `.print-line`.

- [ ] **Step 1: Write the failing e2e**

Add to `FixturePhoto` and each generated photo in `tests/e2e/support/manifest.ts`:

```ts
  readonly mood: { readonly de: string; readonly en: string };
  readonly description: { readonly de: string; readonly en: string };
```

```ts
      mood: { de: `aufmerksam ${index + 1}`, en: `attentive ${index + 1}` },
      description: {
        de: `Elsa wartet auf Hinweis ${index + 1}.`,
        en: `Elsa waits for clue ${index + 1}.`,
      },
```

Create `tests/e2e/editorial-fields.spec.ts`:

```ts
import { expect, test } from "@playwright/test";
import { mockCatalogue } from "./support/manifest";

test("the real route's card carries mood, story, stats and the print line", async ({ page }) => {
  await mockCatalogue(page);
  await page.goto("/");

  await page.locator('[data-focus-id="fx-01"]').click();
  const face = page.locator("dialog.card-dialog[open] .card-face");
  await expect(face).toBeVisible();

  await expect(face.locator(".mood")).toHaveText("aufmerksam 1");
  await expect(face.locator(".story .copy")).toHaveText("Elsa wartet auf Hinweis 1.");
  await expect(face.locator(".story .print-line")).toHaveText(
    "Fantasiewerte · mit voller Überzeugung",
  );
  await expect(face.locator(".stats .stat")).toHaveCount(3);
  for (const stat of await face.locator(".stats .stat").all()) {
    const value = Number((await stat.locator(".stat-value").textContent())?.trim());
    expect(value).toBeGreaterThanOrEqual(60);
    expect(value).toBeLessThanOrEqual(99);
  }
  await expect(face.locator(".serial")).toHaveText("ELSA · 0001 / 0008");
});
```

- [ ] **Step 2: Run and watch it fail**

Run (PowerShell): `$env:ELSA_E2E_PORT="4344"; npx playwright test tests/e2e/editorial-fields.spec.ts --project=chromium`
Expected: FAIL — `.mood` is empty, `.story .copy` is empty, `.stats .stat` count is 0 (the bug: hardcoded adapter fields).

- [ ] **Step 3: Run after the adapter change and watch it pass**

Run the same command.
Expected: PASS.

- [ ] **Step 4: Keep the axe scan green**

Run: `$env:ELSA_E2E_PORT="4344"; npx playwright test tests/e2e/a11y.axe.spec.ts --project=chromium`
Expected: PASS — the filled card adds text only; no new role, no empty accessible name. The `.stats` labels and values are plain text inside the card; the tile/dialog accessible name already covers the card.

- [ ] **Step 5: Commit**

```bash
git add tests/e2e/support/manifest.ts tests/e2e/editorial-fields.spec.ts
git commit -m "test(e2e): prove a real-route card renders its editorial fields (#158)"
```

---

### Task 6: Whole-branch gates

- [ ] **Step 1: Run the fast gates**

```powershell
npm run lint
npm run check:ts
npm run check
npm run stylelint
npx vitest run tests/unit/catalogue-manifest.test.ts tests/unit/collection-cards.test.ts tests/unit/photo-derivatives.test.ts tests/unit/i18n.test.ts
```

Expected: every command exits 0.

- [ ] **Step 2: Run the full verify**

```powershell
$env:ELSA_E2E_PORT="4344"; npm run verify
```

Expected: `verify: 20 gates green`.

- [ ] **Step 3: Commit any gate fixes, push, open the PR**

```bash
git push -u origin fix/editorial-fields
gh pr create --title "fix(#158): real cards render mood/story/stats" --body-file <(...)
```

PR body carries `Closes #158`, the plan path, before/after of a real card, and the gate table. Request review from `cs-backend-engineer` (the `photos.php` contract) and `cs-code-auditor`.
