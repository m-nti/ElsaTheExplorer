# B3 Entrance Hall Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver #14 — the entrance hall paints its full shell before the catalogue resolves, then enables "Pack öffnen" only when the catalogue is ready, shows the collected count and Zuwachs line, and keeps Empty and Error visibly and semantically distinct.

**Architecture:** A pure catalogue domain (`normalizeCatalogue`, `newArrivalCount`, display derivations) feeds a fetch-chain loader (`photos.php?list=1` → `photos.json` → Error) and a runes store (`loading | ready | empty | error`). `App.svelte` renders the shell synchronously and starts the loader in `onMount`, so no data await stands between first paint and the hall. Presentation lives in `Masthead`, `EntranceHall`, `CatalogueLine` and `PackSeal`; all strings come from the typed dictionary and the merged B2 photo helpers (`focusToObjectPosition`, `renderMode`) keep the seal preview consistent with the card face. The B1 fixture binder and card dialog stay in place until B5/B6 replace them, so existing focus-return and binder coverage is not regressed.

**Tech Stack:** Svelte 5.59.1 runes, Vite 8.3.8, TypeScript 7.0.2 (strict) + 6.0.3 for `svelte-check`, Panda CSS 2.6.0 tokens, Vitest 5.1.1, Playwright 1.65.1, Node 26.

**Spec:** `design/ux/stage-landing.md` §5–§14; `design/ux/interaction-patterns.md` (Pack-Open Button, Progress Bar, Zuwachs Accession Line, Language Toggle, Sound Toggle, Empty State, Loading State, Error State, Live Region Announcement); `design/copy/copy-deck.md` §1–§3, §7–§8, §10; `design/accessibility-requirements.md` (Standard tier); `docs/test-plan.md` §5.4/§5.6/§6.1/§6.5/§6.7/§6.10; `docs/adr/ADR-0003-state-persistence.md` (read half), `ADR-0004-manifest-contract.md`, `ADR-0010-accessibility-runtime.md`.

## Global Constraints

- **Stack:** Svelte 5 runes only; no new runtime dependency; plain Vite, no SSR/SvelteKit. TypeScript strict; `check:ts` is native tsc 7, `check` is `svelte-check --tsgo`.
- **Tokens only:** component CSS may declare colour/gradient/font/spacing/size values only through `var(--elsa-*)` or `var(--tier-*)`; `color-no-hex`, `function-disallowed-list` and `scale-unlimited/declaration-strict-value` are build gates. Selectors are unique across every Svelte file (selector-diff gate).
- **Copy:** `design/copy/copy-deck.md` is the string of record. Every visible string, `aria-label`, `title` and live-region message comes from `src/lib/stores/dictionary.ts`; no display literal in markup. DE default, EN peer. `du` register.
- **Canon:** **Die Sammlung / gesammelt / Der Abfahrtsaal**; the retired catalogue-book synonyms and all water vocabulary are out. At most **one `!` per surface**, and **no `!`** in an error, destructive confirmation, alt text, aria label or announcement.
- **Static shell:** the hall's hero, CTA, progress line, hint and seal render at first paint in the `loading` state. The manifest fetch starts in `onMount` and must not block mount; loading resolves through the fallback chain or gives up in ≤ 7 s (3 s PHP + 4 s JSON).
- **CTA:** a real `<button type="button">`; genuinely `disabled` until the catalogue is `ready` with ≥ 1 photo; Empty changes its label; Error and Loading keep the normal label but stay disabled.
- **Empty ≠ Error:** different dictionary keys, different seal state, different announcements; the owner instruction (`npm run photos`) appears only in the true-empty collection state, never on the stage and never in Error.
- **A11y (Standard):** visible focus, skip link first in tab order, 44 px minimum targets, `role="progressbar"` only in `ready`, live-region announcements through `announcer`, `prefers-reduced-motion` final frame (no seal movement, instant fill), no colour-only state.
- **Bundle:** art-bible first-load total ≤ 250 KB, JS first load ≤ 60 KB, CSS total ≤ 45 KB, LCP seal tile ≤ 36 KB WebP / 55 KB JPEG. No new font, no image asset.
- **Data:** only `photos.php?list=1`, `photos.json`; `photos.php` failure falls through silently. Read-only for `seen.v2` / `flags.v1`; `lang.v2` / `sound.v2` may be written by their preference stores. No analytics, no third-party request.
- **Process:** every task begins with a failing test, is committed with `#14` in the message, and leaves `npm run verify` green.

## Review Focus

- **Shell while the manifest is slow** — delay both endpoints 1.5 s: the H1, CTA and seal must already be visible and the CTA/seal disabled; no layout shift when the data lands. Test: `E-B3-01`, `E-B3-02`.
- **Error vs Empty collapse** — both endpoints 500 vs `photos: []`: distinct visible line, distinct seal state, distinct announced text, and no `npm run photos` anywhere in Error. Test: `E-B3-05`, `E-B3-06`, unit `U-B3-11`.
- **DE at 320 px** — the two-line H1, the 36-character progress label and the CTA/collection link must not cause horizontal scroll at 320, 390, 414, 768, 1024, 1280, 1920. Test: `E-B3-08`.
- **Announcement discipline** — one polite write per event (ready count, empty, error, Zuwachs, language switch), in the page language, `!` neutralised on the announcement path, never duplicated by a visible live region. Test: `E-B3-03/04/07/09`.
- **Returning visitor** — a stored `seen.v2` ∩ manifest and a different `flags.v1.lastManifestStamp` produce the right count and the singular/plural Zuwachs line; the line clears when a new card is collected. Test: `E-B3-10`, `U-B3-08`.

---

### Task 1: Copy deck → dictionary (DE/EN)

**Files:**
- Modify: `src/lib/stores/dictionary.ts`
- Test: `tests/unit/entrance-copy.test.ts` (create)
- Modify: `tests/unit/tagline-i18n.test.ts` (retarget to `Masthead.svelte`, pin the deck's `brand.tagline`)

**Interfaces:**
- Produces new `MessageKey`s: `meta.title`, `stage.eyebrow`, `stage.h1`, `stage.h1.line1`, `stage.h1.line2`, `stage.lede`, `stage.cta`, `stage.cta.empty`, `stage.seal.aria`, `stage.seal.edition`, `stage.hint`, `progress.overall`, `progress.note`, `zuwachs.line`, `zuwachs.line.one`, `state.loading.stage`, `state.empty.count`, `nav.wordmark.aria`, `nav.skip`, `nav.lang.group`, `nav.lang.de`, `nav.lang.de.aria`, `nav.lang.en`, `nav.lang.en.aria`, `nav.sound.on`, `nav.sound.off`, `nav.sound.aria`, `live.lang.switch`, `live.pack.open`.
- Re-voices `app.tagline` to the deck's `brand.tagline` value.

- [ ] **Step 1: Write the failing test.** Parse the deck's §1–§3, §7 and §8 rows; assert each key above exists in both locales, is byte-identical to the deck, sits inside the deck's max, contains at most one `!` (only `zuwachs.line*` may carry one), and carries none of the retired catalogue-book or water vocabulary.
- [ ] **Step 2: Run** `npx vitest run tests/unit/entrance-copy.test.ts` → FAIL (keys absent).
- [ ] **Step 3: Implement** the dictionary values verbatim from `design/copy/copy-deck.md`; keep DE as the master and EN key-aligned.
- [ ] **Step 4: Run** the test → PASS; `npm run canon` → PASS.
- [ ] **Step 5: Commit** `feat(entrance): copy deck keys for the entrance hall (#14)`.

---

### Task 2: Catalogue normalizer

**Files:**
- Create: `src/lib/domain/catalogue.ts`
- Test: `tests/unit/catalogue-manifest.test.ts` (create)

**Interfaces:**
- Produces `Localized`, `CataloguePhoto`, `Catalogue`, `ManifestError`, `normalizeCatalogue(raw: unknown): Catalogue`, `localized(value: Localized | undefined, locale: Locale): string`, `coverPhoto(photos: readonly CataloguePhoto[]): CataloguePhoto | null`, `newArrivalCount(photos, seen: ReadonlySet<string>, lastStamp: string | null, currentStamp: string): number`.
- `CataloguePhoto` = `{ id, name, alt, width, height, tile: string | null, focus: {x,y} | null, renderable: boolean, demo: boolean }`.
- `Catalogue` = `{ generated, source, photos, dropped }`.

- [ ] **Step 1: Failing test.** Valid manifest keeps 8 photos; a missing/duplicate id, non-positive width, wrong `focus` type and a `photos/<file>` tile are dropped and counted; `generated`/`photos` absence throws `ManifestError`; `focus` clamps; `coverPhoto` skips `renderable:false` and photos without a tile; `localized` falls back `en → de`; `newArrivalCount` is 0 with equal/missing stamps and counts unseen ids only on a mismatch.
- [ ] **Step 2: Run** `npx vitest run tests/unit/catalogue-manifest.test.ts` → FAIL.
- [ ] **Step 3: Implement** the guards (ADR-0004 §2–§3): arrays/objects only, finite positive dimensions, unique non-empty ids, same-origin relative tile URL not starting `photos/`, `renderable` default true, `demo` default false, clamp `focus` 0..1.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(entrance): catalogue normalizer (#14)`.

---

### Task 3: Manifest fetch chain

**Files:**
- Create: `src/lib/io/catalogue.ts`
- Test: `tests/unit/catalogue-load.test.ts` (create)

**Interfaces:**
- Produces `CatalogueFetch`, `LoadOptions { fetchImpl?, phpTimeoutMs?, jsonTimeoutMs? }`, `CatalogueLoad = { ok: true; catalogue } | { ok: false; reason: "network" | "invalid" }`, `loadCatalogue(options?): Promise<CatalogueLoad>`.
- Defaults: `phpTimeoutMs = 3000`, `jsonTimeoutMs = 4000`; `${base}photos.php?list=1` then `${base}photos.json` where `base` is `import.meta.env.BASE_URL` (default `/`).

- [ ] **Step 1: Failing test.** PHP JSON OK → `ok`, no `photos.json` request; PHP 500/non-JSON/throw → JSON used; both fail → `{ok:false,reason:"network"}`; both invalid shapes → `invalid`; empty `photos: []` → `ok` with 0 photos; a never-resolving fetch with `phpTimeoutMs: 5` aborts and falls through; no unhandled rejection.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** `fetchOnce` with `AbortController` + cleared timer; never throw; try PHP then JSON; normalize only after a successful JSON parse.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(entrance): photos.php → photos.json fetch chain (#14)`.

---

### Task 4: Catalogue state store

**Files:**
- Create: `src/lib/stores/catalogue.svelte.ts`
- Test: `tests/unit/catalogue-store.test.ts` (create)

**Interfaces:**
- Produces `CataloguePhase = "loading" | "ready" | "empty" | "error"`, `CatalogueStore` with `phase: CataloguePhase` (starts `loading`), `photos`, `generated`, `dropped`, `newCount`, `total`, `ready`, `cover`, `ctaDisabled`, `load(options?): Promise<void>`, `setArrivals(n: number): void`, `clearZuwachs(): void`.
- `ctaDisabled = phase !== "ready" || photos.length === 0`.
- `load` maps `{ok, catalogue}`: photos > 0 → `ready`; photos = 0 → `empty`; failure → `error`.

- [ ] **Step 1: Failing test.** Initial phase is `loading` with CTA disabled; a ready load sets total/cover and enables the CTA; empty and error are distinct phases with the CTA disabled; `setArrivals(1)` then `clearZuwachs()` returns to 0.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(entrance): catalogue loading state machine (#14)`.

---

### Task 5: Preference/collection reads and the language URL

**Files:**
- Modify: `src/lib/io/persistence.svelte.ts`
- Modify: `src/lib/a11y/deep-link.ts`
- Test: `tests/unit/persistence.test.ts` (extend), `tests/unit/deep-link.test.ts` (extend)

**Interfaces:**
- Produces `PersistenceStore.read<T>(key: string, parse: (value: unknown) => T | null): T | null` and `write(key: string, value: unknown, version?: number): boolean`; `read` accepts `{v:n,data}` envelopes whose `n` matches the key suffix, accepts bare payloads for `.v1` keys, returns `null` for bad JSON/wrong version/parse throw/storage throw. `write` wraps with `{v,data}` and returns false, never throws.
- Produces `readDeepLinkLocale(search: string): Locale | null` and `withLangParam(search: string, locale: Locale): string` in `deep-link.ts` (preserve `photo` and any other param).

- [ ] **Step 1: Failing test.** Envelope/bare/wrong-version/malformed/parse-throw/unavailable cases; `withLangParam("?photo=x", "en")` → `?photo=x&lang=en`; reading `?lang=en` returns `en`, unknown returns `null`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** No resize of the wipe contract; `write` uses the storage backend only through this module.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(entrance): read preferences and language URL (#14)`.

---

### Task 6: Display derivations

**Files:**
- Create: `src/lib/domain/entrance.ts`
- Test: `tests/unit/entrance-display.test.ts` (create)

**Interfaces:**
- Produces `progressKey(phase): MessageKey` (`loading → state.loading.stage`, `empty → state.empty.count`, `error → state.error.catalogue`, `ready → progress.overall`); `ctaKey(phase)` (`empty → stage.cta.empty`, else `stage.cta`); `noteKey(phase)` (`ready → progress.note`, else `null`); `fillPercent(seen, total): string` (integer, clamped 0–100, `"0%"` when total 0); `zuwachsKey(n): "zuwachs.line" | "zuwachs.line.one"`; `hintParts(text): { before: string; key: string; after: string }` splitting on the single backticked token.

- [ ] **Step 1: Failing test.** All four phases map to the right keys; empty CTA is `stage.cta.empty`; ready note only; `fillPercent(3,24) = "12.5%"` → decide integer contract (`"13%"`) and pin it; `zuwachsKey(1)` singular; `hintParts` on both DE and EN deck strings yields `before/key/after` with no backticks left.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(entrance): hall display derivations (#14)`.

---

### Task 7: CatalogueLine, PackSeal, EntranceHall, Masthead

**Files:**
- Create: `src/lib/components/CatalogueLine.svelte`
- Create: `src/lib/components/PackSeal.svelte`
- Create: `src/lib/components/EntranceHall.svelte`
- Create: `src/lib/components/Masthead.svelte`
- Create: `src/lib/stores/locale.ts` (`applyLocale`, `switchLocale`)
- Test: `tests/e2e/entrance.spec.ts` (create; happy path, empty and error first)

**Interfaces:**
- `CatalogueLine` props `{ phase, seen, total, newCount }`; renders the Zuwachs line, the label, an `aria-hidden` track in non-ready states and a `role="progressbar"` (`aria-labelledby`, `aria-valuemin=0`, `aria-valuemax=total`, `aria-valuenow=seen`) only in `ready`, plus the note in `ready`.
- `PackSeal` props `{ phase, cover: CataloguePhoto | null, disabled, onopen }`; a real `<button type="button" aria-label={i18n.t("stage.seal.aria")} disabled>`; eager cover with `fetchpriority="high"` only in `ready`; loading placeholder; empty/error crest fallback; `onerror` clears the image.
- `EntranceHall` props `{ phase, seen, total, newCount, cover, onopen }`; eyebrow, two-line H1 (`aria-label` full question), lede, CTA (`#open-pack`, `data-focus-id="open-pack"`), "Zur Sammlung" link, catalogue line, `<kbd>P</kbd>` hint, seal.
- `Masthead` props `{ seen, total }`; wordmark link, mirrored count (same `progress.overall` string, `title` full), nav link, DE/EN group with per-button `aria-pressed`/`lang`, sound toggle (`aria-pressed`, visible state word), tagline.
- `applyLocale(locale, { persist?: boolean })` updates `i18n`, `<html lang>`, `<title>` (`meta.title`), `og:locale`; `switchLocale()` toggles, writes `lang.v2`, updates `?lang=`, and announces `live.lang.switch` in the new language.

- [ ] **Step 1: Failing e2e.** Intercept `**/photos.php**`/`**/photos.json**` with a valid 8-photo fixture; assert the H1, lede, CTA, progress label "Du hast 0 von 8 gesammelt.", the seal's accessible name, and the enabled CTA. Add empty (`photos: []` → "Noch keine Karten" CTA disabled, "Leer, aber bereit" line) and error (both 500 → "Die Sammlung kommt gleich wieder.", CTA disabled, no `npm run photos`). Run against the current App → FAIL.
- [ ] **Step 2: Implement the four components + locale store.** Every class is component-prefixed (`.line__*`, `.seal__*`, `.hall__*`, `.masthead__*`); every CSS value is a token; no literal display copy.
- [ ] **Step 3: Run** the three e2e cases → PASS in Chromium; capture `qa-shots/entrance/{ready,empty,error}-390.png`.
- [ ] **Step 4: Commit** `feat(entrance): static hall shell + pack CTA (#14)`.

---

### Task 8: App wiring — static shell, loader, announcements, input

**Files:**
- Modify: `src/App.svelte`
- Modify: `src/lib/components/ResetConfirmDialog.svelte` (locale reset also applies title/`html lang`)
- Test: `tests/e2e/entrance.spec.ts` (extend) and `tests/unit/entrance-app.test.ts` (create; source-level assertions)

**Interfaces:**
- `App` renders `<a class="skip-link" href="#open-pack">` → CTA or `#stage` when disabled; `<Masthead>`; `<EntranceHall>`; the B1 binder (`#katalog`) and `CardDialog` remain.
- `onMount` starts `catalogue.load()` (not `await` before render); on success hydrates `<Masthead>`/`<EntranceHall>` counts from `seen ∩ manifest` and `catalogue.total`; on empty/error announces the matching line once; on ready announces the count once; Zuwachs announces once.
- `?lang=` beats stored `lang.v2`; the switch writes `lang.v2` and replaces the URL param.
- `P`/`p` opens when `!ctaDisabled`, no modifier, not typing, and no open `<dialog>`; dispatch `window` `CustomEvent("pack:open-request", { detail: { source } })` and announce `live.pack.open` once.
- `activateCard` clears the Zuwachs line when `collection.markSeen(id)` returns true.

- [ ] **Step 1: Failing tests.** Source test asserts `App.svelte` imports `catalogue`, calls `catalogue.load()` inside `onMount`, and contains the skip link/`#stage` fallback. E2E: delayed endpoints show the shell with CTA+seal disabled and then enable without reload; `P` emits one `pack:open-request` when ready and none when empty/error; `?lang=en` renders EN before any click; the DE/EN buttons swap title/`html lang`/labels and write one announcement.
- [ ] **Step 2: Implement** the wiring; keep `?slice=1` and the fixture binder intact.
- [ ] **Step 3: Run** the e2e spec → PASS.
- [ ] **Step 4: Commit** `feat(entrance): wire shell, loader and announcements (#14)`.

---

### Task 9: States, FCP, Zuwachs and a11y evidence

**Files:**
- Modify: `tests/e2e/entrance.spec.ts`
- Modify: `tests/e2e/lcp.spec.ts` (seal cover may be eager/high; every other image lazy)
- Create: `tests/e2e/support/catalogue.ts` (route fixtures)

- [ ] **Step 1: Failing tests.** Add the overflow matrix (`320, 390, 414, 640, 768, 1024, 1280, 1920`; DE+EN), reduced-motion (seal has no transition/transform, fill has no transition), Zuwachs plural/singular from seeded `flags.v1` + `seen.v2`, return-visit progress, FCP < 200 ms on the local preview, and screenshots for ready/loading/empty/error at 390 and 1280.
- [ ] **Step 2: Run** → FAIL on missing states/FCP.
- [ ] **Step 3: Implement only the fixes the failures name** (CSS/token layout, announcement order, FCP measurement seam); no new copy.
- [ ] **Step 4: Run** the full entrance spec + `lcp.spec.ts` → PASS; attach the FCP value and screenshots to the PR.
- [ ] **Step 5: Commit** `test(entrance): state, FCP and a11y evidence (#14)`.

---

### Task 10: Gates and delivery

- [ ] **Step 1:** `npm run lint`, `npm run check:ts`, `npm run check`, `npm run verify` (16 gates), `npx playwright test tests/e2e/entrance.spec.ts tests/e2e/lcp.spec.ts tests/e2e/focus-return.spec.ts tests/e2e/binder-alt.spec.ts tests/e2e/reset.spec.ts` on Chromium; paste the counts.
- [ ] **Step 2:** Build and record the first-load sizes against the art-bible budget.
- [ ] **Step 3:** Push `feat/b3-entrance-hall`; open the PR with `Closes #14`, the AC mapping, the FCP trace and the four state screenshots.
- [ ] **Step 4:** Request `cs-accessibility-engineer` cross-check; do not merge.
