# Reading Room Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship #17 — one card under the spotlight at the `detail` rung (1200 px), with flip, catalogue-wide stepping, share and save actions, the deep-link fallback, the one keyboard map and focus return to the invoker, all proven by tests.

**Architecture:** A pure domain layer decides the rendition, the gesture, the share fallback, the announcement strings and the shortcut table; one rune store (`detail.svelte.ts`) owns the session (index, face, tilt steps, status) and calls injected ports; `CardDialog.svelte` is the shell and `CardFace.svelte` gains the flip/back faces and the pointer ladder. Nothing in the dialog reads storage or writes the URL by hand — the store ports do both.

**Tech Stack:** Svelte 5.59.1 runes, Vite 8.3.8, TypeScript 7.0.2 (+ 6.0.3 for `svelte-check --tsgo`), Panda CSS 2.6.0 typed tokens, Vitest 5.1.1, Playwright 1.65.1, Node 26.

**Spec:** `design/ux/card-detail.md` §3–§14 (binding), `design/ux/interaction-patterns.md` Card Flip / Card Browsing / Share Button / Save / Download Link / Dialog Open / Close / Focus Trap / Keyboard Shortcut / Live Region Announcement / Error State, `design/copy/copy-deck.md` §5, `docs/test-plan.md` §6.2/§6.4/§6.8/§7.2–§7.3 and E-ORG/E-FOC/E-KBD/E-DLV, `docs/adr/ADR-0004-manifest-contract.md` §2–§3, `ADR-0008-image-derivatives.md`, `ADR-0010-accessibility-runtime.md` §1–§5, and the merged B2 plan `docs/superpowers/plans/2026-11-22-b2-cardface.md`.

**Crew and skills:** Studio owner `ui-programmer`; cross-check `cs-accessibility-engineer` (keyboard map, focus return, announcements, reduced motion) with `cs-code-auditor` on the PR. Skills applied: `writing-plans` (task shape), `ux-design` (spec reading), `design-system` (tokens and CSS discipline), `a11y-audit` (focus, names, contrast, reduced motion), `test-driven-development` (every task starts with a failing test), `consistency-check` (copy-deck keys and entity names), `verification-before-completion` (final gates). Rejected for this ticket: the pack theatre (#15), the manifest loader and collection persistence (#14/#16), the PWA (#19), the second-lap stamp, the capstone plaque and the photo-zoom affordance (§15 open). None is in #17's acceptance criteria.

## Global Constraints

- **Canon:** Die Sammlung / the Collection; the progress verb is `gesammelt` / `collected`; no water content in copy; at most one `!` per surface and **zero** in aria, live-region, error and destructive copy (`copy-deck` §0.4.4, D26). The retired collection nouns stay out of the plan and the product.
- **Four cards:** the shipped fixture is exactly four cards. `←`/`→`, the chevrons and the swipe browse the **whole** shipped list and wrap at both ends; a one-card list disables all three, and chevrons are hidden.
- **Detail rung:** the dialog renders the `detail` rung — **1200 px** long edge, **≤ 150,000 B WebP / ≤ 210,000 B JPEG**. "Foto speichern" offers the `download` rung — **1600 px**, **≤ 350,000 B WebP / ≤ 500,000 B JPEG** — and **never** a bare `photos/<original>` path, never `?view=`, and never the face photo as a fallback.
- **No original:** no `<img src>`, CSS `url()` or `fetch()` may address `photos/<file>` outside `derived/`, `thumbs/`, `converted/` or `.cache/` (E-ORG-01/02, E-PRV-04). `?view=` is never rendered; the detail surface uses the fixed ladder only.
- **Card bands (B2, unchanged):** 15.5 / 41.5 / 5.5 / 19.5 / 8.5 / 5 / 4.5 = 100, plate inner 469.71 px at 340 px, photo window 155.94 px. The dialog never reflows a band; the only new surfaces are chrome.
- **Dialog never scrolls:** `overflow: hidden`, all seven bays visible from 320×480 up; the card slot is `min(340px, 38vw, (100svh − measured chrome) × 0.70)` on desktop and `min(340px, 100%, (100svh − measured chrome) × 0.70)` below 1120 px. Chrome is measured, never a magic constant (L1).
- **Accessibility tier Standard:** WCAG 2.2 AA; 4.5:1 text, 3:1 focus ring, 44 px controls, keyboard-complete, visible focus, one polite region (`#live-status`), focus return in a microtask after the native `close`, and `<body>` is never a focus target.
- **Reduced motion:** flip is instant (≤ 100 ms or no transition), no tilt, static foil, navigation swaps without a fade; content and announcements are identical to full motion (E-RM-05/06/08).
- **State:** the dialog never writes `localStorage`; opening and every step call `collection.markSeen(id)` only, and a share/save is intent only. No analytics, ever.
- **Every task ends with `npm run verify` green** (the 19 enforced gates in `.github/gates.json`; the e2e gate is pending #127 and is run explicitly).

## Review Focus

- **The save link silently downloads the wrong rung.** A card without a `download` rendition must render **no** save affordance — not the face photo, not the detail URL and never an original. Test: `tests/unit/card-renditions.test.ts` "no download rendition renders no target and never falls back to the face photo" and `tests/e2e/detail-media.spec.ts` "save requests exactly one download URL, only after the click" (E-ORG-03/05), Tasks 3 and 12.
- **Navigation re-captures the opener.** Open tile 02, step to 04, close: focus must land on tile 02, because that is the visitor's place. Test: `tests/e2e/detail-a11y.spec.ts` "closing after two steps returns focus to the tile that opened the room" (E-FOC-06/14), Task 13.
- **The detail rung is bypassed by the deep link or the flip.** A `?photo=` open, a flip or a step must not request the face rung or an original; on every shipped path the dialog's image is the detail rung. Test: `tests/e2e/detail-media.spec.ts` "detail, deep link and flip request one 1200 px image and no original" (E-DLV-04, E-ORG-01/02), Task 12.
- **A cancelled share is announced, or a failed one is silent.** Abort is not an event; failure must speak once through `#live-status` while the visible line stays plain (no `role`, no `aria-live`). Test: `tests/unit/card-share.test.ts` "an AbortError is cancelled, not failed" + `tests/e2e/detail.spec.ts` "copy failure speaks once and the status line has no live semantics" (E-LIVE-09/13), Tasks 5 and 11.
- **Enter, Space and the arrows scroll the dialog instead of acting.** A `role="button"` card has no native activation, and an unprevented arrow scrolls the modal. Test: `tests/unit/keys.test.ts` "Enter and Space flip only on the exhibit" and `tests/e2e/keyboard.spec.ts` "E-KBD-06: arrows act without card focus and scroll nothing", Tasks 6 and 13.

## File structure

| File | Responsibility | Change |
| --- | --- | --- |
| `src/lib/domain/card-announce.ts` | Composed labels and announcement lines from the copy keys, per locale | Create |
| `src/lib/domain/card-renditions.ts` | `detail`/`download` selection, the safe-media guard, the byte ceilings | Create |
| `src/lib/domain/card-gesture.ts` | Flip side and the 8/40 px pointer ladder | Create |
| `src/lib/domain/card-share.ts` | Share payload/URL, the three-layer fallback, the outcome→key map | Create |
| `src/lib/a11y/keys.ts` | One pure shortcut table for the reading-room scope | Create |
| `src/lib/stores/detail.svelte.ts` | The session: index, face, tilt steps, status, ports | Create |
| `src/lib/components/CardBack.svelte` | The card's reverse face (decorative, no state) | Create |
| `src/lib/components/CardFace.svelte` | Flip wrapper, faces, pointer ladder, image-error frame, `tiltStep` prop | Modify |
| `src/lib/components/CardDialog.svelte` | Shell: title, chrome, card slot, chevrons, actions, status, hint, focus, store wiring | Rewrite |
| `src/App.svelte` | Entry point: `detail.open`, deep link, `?solo=1` QA route, `popstate`; no `selectedId` | Modify |
| `src/lib/domain/card.ts` | `CardFaceSide` and `CardFaceModel.renditions` (both additive) | Modify |
| `src/lib/stores/dictionary.ts` | The 16 copy keys in DE and EN | Modify |
| `src/app.css` | One global `.sr-only` utility (moved from `App.svelte`) | Modify |
| `src/lib/a11y/announcer.svelte.ts` | `follow` / `release` for a modal dialog | Modify |
| `public/img/photo-unavailable-detail.webp` | 1200 px fixture placeholders, no EXIF | Create |
| `public/img/photo-unavailable-download.webp` | 1600 px fixture placeholder, no EXIF | Create |
| `tests/unit/card-announce.test.ts` | Label/line composition, both locales | Create |
| `tests/unit/support/card-model.ts` | One shared `elsa-01` model (and, from Task 3, its renditions) | Create |
| `tests/unit/card-renditions.test.ts` | Rung selection, guard, ceilings, placeholder dimensions | Create |
| `tests/unit/card-gesture.test.ts` | Flip and the gesture thresholds | Create |
| `tests/unit/card-share.test.ts` | URL, payload, fallback ladder, outcome messages | Create |
| `tests/unit/keys.test.ts` | U-KEYS-01…03 and the guard table | Create |
| `tests/unit/detail-store.test.ts` | Open/step/flip/close/share with fake ports | Create |
| `tests/unit/detail-sources.test.ts` | Mechanical no-original and no-storage gates over `src/` | Create |
| `tests/e2e/detail.spec.ts` | Shell, actions, share states, focus order | Create |
| `tests/e2e/detail-media.spec.ts` | Detail bytes/long edge, no original, download derivative | Create |
| `tests/e2e/detail-a11y.spec.ts` | Focus return after navigation, reduced motion, image error, live-region relocation | Create |
| `tests/e2e/support/images.ts` | Synthetic JPEG buffers and request logs (no committed photo) | Create |
| `tests/e2e/keyboard.spec.ts` | E-KBD-06/09 rows | Modify |
| `tests/e2e/focus-return.spec.ts` | E-FOC-14 row | Modify |
| `tests/e2e/reduced-motion.spec.ts` | E-RM-06 row | Modify |
| `tests/e2e/a11y.axe.spec.ts` | Scan the flipped state too | Modify |
| `tests/e2e/README.md` | Move #17 rows from blocked to covered | Modify |
| `docs/build/b6-reading-room-verification.md` | The pasted evidence (network + focus) | Create |

---

### Task 0: Confirm the ground and record the five decisions

**Files:** none. Append to `.superpowers/sdd/b6-reading-room/progress.md` (git-ignored).

- [ ] **Step 1: Confirm B2 is the tree under this plan**

Run: `git log -1 --oneline 38e8f6f; Select-String -Path src/lib/components/CardFace.svelte -Pattern "--elsa-card-" | Measure-Object | Select-Object -ExpandProperty Count`
Expected: the B2 merge commit and a non-zero count of `--elsa-card-*` lengths. If the count is zero, **stop** — this plan consumes the merged card.

- [ ] **Step 2: Record the B3/B4 state and keep the seam fixed**

Run: `gh issue view 14 --json state --jq .state; gh issue view 15 --json state --jq .state; git ls-remote --heads origin | Select-String -Pattern "b3|entrance|b4|pack"`
Expected: `OPEN`/`OPEN` until those tickets merge. Decision, recorded either way: B6 does **not** wait. It ships `detail.open(cards, id, opener, opts)`; #14/#16 call it with the real ordered list, #15 calls it from a dealt card. App wiring follows whatever is in the tree (fixtures on main, the catalogue when #14 merges) without changing the signature.

- [ ] **Step 3: Check the announcer seam**

Run: `Select-String -Path src/lib/a11y/announcer.svelte.ts -Pattern "follow|release"`
Expected: no output on main. If #15 has merged and both exist, Task 1 becomes "verify with the same failing test, do not re-implement" and the ledger records it.

- [ ] **Step 4: Record the five decisions**

Record: (a) the detail rung is selected by `CardFaceModel.renditions`, never by rewriting `photo` in a store; (b) `Enter`/`Space` on the `role="button"` exhibit are a row in the one shortcut resolver, because a real `<button>` cannot contain the card's heading and paragraph content — this is the recorded ADR-0010 §5 extension; (c) navigation swaps the model **in place** (no `{#key}`), so focus cannot fall to `<body>`; (d) "Noch ein Pack" waits for #15's `pack.request` and is not rendered as a dead control; (e) fixtures use `/img` placeholders while the production shape (`photos/derived/<rung>/`, `photos.php?image=…&size=…`) is pinned by the guard and the media suite.

---

### Task 1: Relocate the live regions into the open dialog

**Files:**
- Modify: `src/lib/a11y/announcer.svelte.ts`
- Modify: `src/lib/components/CardDialog.svelte`
- Test: `tests/e2e/detail-a11y.spec.ts`

**Interfaces:**
- Consumes: the two regions mounted in `src/App.svelte` (`#live-status`, `#live-alert`) and `announcer.say`.
- Produces: `follow(dialog: HTMLDialogElement): void` — appends both regions into the dialog, remembering the original parent and next sibling once; `release(): void` — inserts them back and is idempotent. Node identity never changes.

- [ ] **Step 1: Write the failing test**

```ts
test("E-LIVE-02/11/12: the regions follow the open dialog and come home unchanged", async ({ page }) => {
  await page.goto("/");
  await page.locator('[data-focus-id="elsa-02"]').click();
  const dialog = page.locator("dialog.card-dialog[open]");
  await expect(dialog).toBeVisible();
  await expect(page.locator("#live-status")).toHaveCount(1);
  expect(await page.evaluate(() => document.querySelector("#live-status")!.closest("dialog[open]") !== null)).toBe(true);
  await page.evaluate(() => ((document.querySelector("#live-status") as HTMLElement & { __probe?: number }).__probe = 1));
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => (document.querySelector("#live-status") as HTMLElement & { __probe?: number }).__probe)).toBe(1);
  expect(await page.evaluate(() => document.querySelector("#live-status")!.closest("main") !== null)).toBe(true);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm run e2e -- tests/e2e/detail-a11y.spec.ts -g "regions follow" --project=chromium`
Expected: FAIL — `#live-status` is a sibling of `<main>`, not a descendant of `dialog[open]`.

- [ ] **Step 3: Implement `follow` / `release` and call them from the dialog**

In `announcer.svelte.ts`, keep one `Map<Element, { parent: Node; next: Node | null }>`; `follow` records home on first move and `dialog.append(region)` for both region ids; `release` re-inserts each region before its recorded next sibling when the parent is connected, then clears the map. In `CardDialog.svelte` call `announcer.follow(node)` after `showModal()` and `announcer.release()` in the `close` handler, before the store's restore.

- [ ] **Step 4: Run it to verify it passes**

Run: `npm run e2e -- tests/e2e/detail-a11y.spec.ts -g "regions follow" --project=chromium`
Expected: PASS. Run the shipped a11y and reduced-motion specs too: `npm run e2e -- tests/e2e/reduced-motion.spec.ts tests/e2e/a11y.axe.spec.ts --project=chromium`.

- [ ] **Step 5: Commit**

```bash
git add src/lib/a11y/announcer.svelte.ts src/lib/components/CardDialog.svelte tests/e2e/detail-a11y.spec.ts
git commit -m "feat(a11y): relocate live regions into the open dialog (#17)"
```

---

### Task 2: Copy keys and composed labels

**Files:**
- Create: `src/lib/domain/card-announce.ts`
- Modify: `src/lib/domain/card.ts` (`CardFaceSide` type only)
- Modify: `src/lib/stores/dictionary.ts`
- Create: `tests/unit/support/card-model.ts` (the `elsa-01` fixture)
- Test: `tests/unit/card-announce.test.ts`

**Interfaces:**
- Produces: `type CardFaceSide = "front" | "back"` in `src/lib/domain/card.ts`; `interface CardPosition { number: number; total: number }`, `positionOf(cards, id): CardPosition | null`, `openLine(model, position, locale): string`, `positionLine(position, locale): string`, `navigationLine(model, position, locale): string`, `flipLine(face, locale): string`, `cardAriaLabel(model, locale): string`.
- Copy keys added DE/EN, verbatim from `copy-deck` §5: `card.aria.open`, `card.aria.position`, `card.mood`, `card.stats.label`, `card.flip.hint`, `card.flip.back`, `card.flip.front`, `card.btn.save`, `card.btn.share`, `card.share.title`, `card.share.text`, `card.share.shared`, `card.share.copied`, `card.share.error`, `nav.card.prev`, `nav.card.next`.
- `openLine` uses `formatMessage` on `card.aria.open` with `{ n: tileNumberLabel(model.number), name, rarity: model.rarityLabel }`. `navigationLine` is `${positionLine} ${openLine}` (one write, two complete sentences — E-BRW-09). `cardAriaLabel` is the open line, then `card.mood`, the story, then `card.stats.label` immediately **before** the values, then the serial; whitespace collapsed, never a `!`.

- [ ] **Step 1: Write the failing test**

```ts
import { cardAriaLabel, flipLine, navigationLine, openLine, positionLine } from "$lib/domain/card-announce";
import { elsaOne as model } from "./support/card-model";

it("composes the DE and EN open lines from the key", () => {
  expect(openLine(model, { number: 1, total: 4 }, "de")).toBe("01. Blickkontakt-Expertin. Holo-Pracht.");
  expect(openLine(model, { number: 1, total: 4 }, "en")).toBe("No. 01. Blickkontakt-Expertin. Holo glory.");
});
it("announces position and name in one navigation line", () => {
  expect(navigationLine(model, { number: 2, total: 4 }, "de")).toBe(
    "2 von 4. 01. Blickkontakt-Expertin. Holo-Pracht.",
  );
});
it("puts the Fantasiewerte label before the values", () => {
  const label = cardAriaLabel(model, "de");
  expect(label.indexOf("Fantasiewerte")).toBeGreaterThan(-1);
  expect(label.indexOf("Fantasiewerte")).toBeLessThan(label.indexOf("Blick 98"));
  expect(label).not.toContain("!");
});
it("names each face", () => {
  expect(flipLine("back", "de")).toBe("Rückseite der Karte.");
  expect(flipLine("front", "en")).toBe("Card front.");
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/unit/card-announce.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Add the keys and implement the formatters**

Add each key to both dictionaries with the deck's exact strings (including `card.share.error`'s em dash and no `!`). Implement the functions over `DICTIONARIES` + `formatMessage`; do not import the i18n store.

- [ ] **Step 4: Run it to verify it passes**

Run: `npx vitest run tests/unit/card-announce.test.ts tests/unit/i18n.test.ts`
Expected: PASS, including the canon, placeholder-parity and exclamation rows.

- [ ] **Step 5: Commit**

```bash
git add src/lib/domain/card-announce.ts src/lib/domain/card.ts src/lib/stores/dictionary.ts tests/unit/support/card-model.ts tests/unit/card-announce.test.ts
git commit -m "feat(detail): copy keys and composed card labels (#17)"
```

---

### Task 3: Renditions, the safe-media guard and the fixture derivatives

**Files:**
- Modify: `src/lib/domain/card.ts`
- Create: `src/lib/domain/card-renditions.ts`
- Create: `public/img/photo-unavailable-detail.webp`
- Create: `public/img/photo-unavailable-download.webp`
- Modify: `src/App.svelte` (fixture `renditions`)
- Modify: `tests/unit/support/card-model.ts` (`RENDITIONS`, `withRenditions`)
- Test: `tests/unit/card-renditions.test.ts`

**Interfaces:**
- Produces: `interface DetailRendition { src: string; width: number; height: number }`, `interface DownloadTarget { url: string; filename: string }`, `interface CardRenditions { detail: DetailRendition; download: DownloadTarget | null }`; `CardFaceModel.renditions?: CardRenditions`; `DETAIL_MAX_BYTES = { jpeg: 210_000, webp: 150_000 }`, `DOWNLOAD_MAX_BYTES = { jpeg: 500_000, webp: 350_000 }`; `isSafeMediaUrl(url): boolean`; `detailPhoto(model): CardPhoto`; `downloadTarget(model): DownloadTarget | null`; test-side `RENDITIONS: CardRenditions` and `withRenditions = { ...elsaOne, renditions: RENDITIONS }`.
- `isSafeMediaUrl` rejects a cross-origin URL, any `?view=` URL, and any `photos/<file>` (or `/photos/<file>`) not under `derived/`, `thumbs/`, `converted/` or `.cache/`; it accepts same-origin `/img/…`, `photos/derived/<rung>/…` and `photos.php?image=…&size=…`.
- `detailPhoto` returns the rendition's `src`/`width`/`height` with the face's `alt` and `focus` when the URL is safe, and the face photo otherwise. `downloadTarget` is `null` when `renderable === false`, no rendition exists, or the URL is unsafe — **never** a fallback to `photo.src`.

- [ ] **Step 1: Write the failing test**

Imports for the snippet: `sharp` and `statSync` from `node:fs` (the async test awaits `sharp(...).metadata()`).

```ts
it("selects the detail rung and keeps the face's alt and focus", () => {
  expect(detailPhoto(withRenditions)).toEqual({
    src: "/img/photo-unavailable-detail.webp",
    alt: withRenditions.photo.alt,
    width: 1200,
    height: 1500,
    focus: withRenditions.photo.focus,
  });
});
it("falls back to the face only when no rendition exists", () => {
  expect(detailPhoto({ ...model, renditions: undefined })).toEqual(model.photo);
});
it("no download rendition renders no target and never falls back to the face photo", () => {
  expect(downloadTarget(model)).toBeNull();
  expect(downloadTarget({ ...withRenditions, renditions: { ...renditions, download: null } })).toBeNull();
  expect(
    downloadTarget({ ...withRenditions, renditions: { ...renditions, download: { url: "/photos/elsa-01.jpg", filename: "elsa-01.jpg" } } }),
  ).toBeNull();
});
it("rejects the original forms and accepts the ladder", () => {
  for (const url of ["/photos/elsa-01.jpg", "photos/elsa-01.jpg", "/photos.php?view=elsa-01.jpg", "https://cdn.example/x.jpg"]) {
    expect(isSafeMediaUrl(url), url).toBe(false);
  }
  for (const url of ["/img/x.webp", "/photos/derived/detail/x.jpg", "photos.php?image=x.jpg&size=detail"]) {
    expect(isSafeMediaUrl(url), url).toBe(true);
  }
});
it("ships placeholders inside their own rung", async () => {
  const meta = await sharp("public/img/photo-unavailable-detail.webp").metadata();
  expect(Math.max(meta.width ?? 0, meta.height ?? 0)).toBe(1200);
  expect(statSync("public/img/photo-unavailable-detail.webp").size).toBeLessThanOrEqual(150_000);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/unit/card-renditions.test.ts`
Expected: FAIL — module not found; the placeholder files do not exist.

- [ ] **Step 3: Generate the placeholders and implement the module**

Generate the two synthetic placeholders from the existing committed one (no personal photo, no EXIF; `sharp` strips metadata):

```bash
node -e "const s=require('sharp');Promise.all([s('public/img/photo-unavailable.webp').resize({width:1200,height:1500,fit:'cover'}).webp({quality:72}).toFile('public/img/photo-unavailable-detail.webp'),s('public/img/photo-unavailable.webp').resize({width:1600,height:2000,fit:'cover'}).webp({quality:72}).toFile('public/img/photo-unavailable-download.webp')]).then(()=>console.log('ok'))"
```

Give all four fixtures the same shape: `detail` → the 1200 placeholder, `download` → `{ url: "/img/photo-unavailable-download.webp", filename: "elsa-0N.jpg" }`. Add `RENDITIONS` and `withRenditions` to the test support file.

- [ ] **Step 4: Run it to verify it passes**

Run: `npx vitest run tests/unit/card-renditions.test.ts tests/unit/card-model.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/domain/card.ts src/lib/domain/card-renditions.ts src/App.svelte public/img/photo-unavailable-detail.webp public/img/photo-unavailable-download.webp tests/unit/support/card-model.ts tests/unit/card-renditions.test.ts
git commit -m "feat(detail): detail/download renditions with a no-original guard (#17)"
```

---

### Task 4: Flip state and the pointer ladder

**Files:**
- Create: `src/lib/domain/card-gesture.ts`
- Test: `tests/unit/card-gesture.test.ts`

**Interfaces:**
- Produces: `nextFace(face): CardFaceSide` (imported and re-exported from `src/lib/domain/card.ts`); `type CardGesture = { kind: "tap" } | { kind: "tilt" } | { kind: "navigate"; delta: -1 | 1 }`; `classifyGesture(dx, dy): CardGesture`.
- Thresholds from `card-detail` §5.3 B: `magnitude < 8` is a tap; `8 ≤ magnitude < 40` tilts; `≥ 40` with `|dx| > |dy|` navigates (`dx < 0` → `-1`); any vertical-dominant movement never navigates. Non-finite input is a tap.

- [ ] **Step 1: Write the failing test**

```ts
it.each([
  [0, 0, { kind: "tap" }],
  [7, 7, { kind: "tap" }],
  [8, 0, { kind: "tilt" }],
  [39, 0, { kind: "tilt" }],
  [40, 0, { kind: "navigate", delta: 1 }],
  [-40, 0, { kind: "navigate", delta: -1 }],
  [0, 45, { kind: "tilt" }],
  [44, 45, { kind: "tilt" }],
  [45, 44, { kind: "navigate", delta: 1 }],
])("classifies (%i, %i)", (dx, dy, expected) => {
  expect(classifyGesture(dx, dy)).toEqual(expected);
});
it("toggles the face", () => {
  expect(nextFace("front")).toBe("back");
  expect(nextFace("back")).toBe("front");
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/unit/card-gesture.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the threshold ladder**

Use `Math.hypot(dx, dy)` for the magnitude and the dominant-axis check only at `≥ 40`; return frozen literals.

- [ ] **Step 4: Run it to verify it passes**

Run: `npx vitest run tests/unit/card-gesture.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/domain/card-gesture.ts tests/unit/card-gesture.test.ts
git commit -m "feat(detail): flip state and the gesture ladder (#17)"
```

---

### Task 5: Share payload, URL and the fallback ladder

**Files:**
- Create: `src/lib/domain/card-share.ts`
- Test: `tests/unit/card-share.test.ts`

**Interfaces:**
- Produces: `interface SharePayload { title: string; text: string; url: string }`; `type ShareOutcome = "shared" | "copied" | "cancelled" | "failed"`; `type ShareMessageKey = "card.share.shared" | "card.share.copied" | "card.share.error" | null`; `shareUrl(href, id, locale): string`; `sharePayload(model, href, locale): SharePayload`; `shareWith(payload, deps?): Promise<ShareOutcome>`; `shareMessageKey(outcome): ShareMessageKey`.
- `shareUrl` patches `photo` and `lang` on a `URL` built from `href` and **never** touches the hash. `sharePayload` uses `card.share.title` / `card.share.text` and the URL.
- `shareWith` order: `navigator.share` → `navigator.clipboard.writeText(url)` → injected legacy copy. `AbortError` (name or message) is `cancelled` and stops; any other share failure falls through; clipboard text is the **URL**; all failing is `failed`. `cancelled` maps to `null`.

- [ ] **Step 1: Write the failing test**

`model` is `elsaOne` from the Task 2 support file.

```ts
const payload = sharePayload(model, "https://archive.test/?lang=de#ausstellung/1", "en");
it("carries the photo and the sender's language, and keeps the fragment", () => {
  expect(payload.url).toBe("https://archive.test/?lang=en&photo=elsa-01#ausstellung/1");
  expect(payload.title).toBe("«Blickkontakt-Expertin» — an Elsa card");
  expect(payload.text).toBe("From Elsa's archive: «Blickkontakt-Expertin».");
});
it("an AbortError is cancelled, not failed", async () => {
  const outcome = await shareWith(payload, { share: () => Promise.reject(Object.assign(new Error("x"), { name: "AbortError" })) });
  expect(outcome).toBe("cancelled");
  expect(shareMessageKey(outcome)).toBeNull();
});
it("falls through share → clipboard → legacy, and fails only when all fail", async () => {
  expect(await shareWith(payload, { share: () => Promise.reject(new Error("no")), clipboard: { writeText: async () => {} } })).toBe("copied");
  expect(await shareWith(payload, { share: undefined, clipboard: { writeText: async () => { throw new Error("no"); } }, legacyCopy: () => true })).toBe("copied");
  expect(await shareWith(payload, { share: undefined, clipboard: { writeText: async () => { throw new Error("no"); } }, legacyCopy: () => false })).toBe("failed");
  expect(shareMessageKey("failed")).toBe("card.share.error");
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/unit/card-share.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the module**

Guard every global (`typeof navigator`, `typeof document`) so the node project imports it; `legacyCopy` creates a textarea only when called.

- [ ] **Step 4: Run it to verify it passes**

Run: `npx vitest run tests/unit/card-share.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/domain/card-share.ts tests/unit/card-share.test.ts
git commit -m "feat(detail): share payload, URL and fallback ladder (#17)"
```

---

### Task 6: One keyboard table for the reading room

**Files:**
- Create: `src/lib/a11y/keys.ts`
- Test: `tests/unit/keys.test.ts`

**Interfaces:**
- Produces: `type ShortcutScope = "page" | "card"`; `interface ShortcutInput { key: string; modifiers: boolean; scope: ShortcutScope; typing: boolean; hasCards: boolean; reduce: boolean; onExhibit: boolean }`; `type ShortcutAction = { type: "flip" } | { type: "navigate"; delta: -1 | 1 } | { type: "tilt"; delta: -1 | 1 } | null`; `resolveShortcut(input): ShortcutAction`.
- Table: `card` scope — `f`/`F` → flip; `ArrowLeft`/`ArrowRight` → navigate ±1 when `hasCards`; `ArrowUp`/`ArrowDown` → tilt ∓1 when `!reduce`; `Enter`/`Space` → flip only when `onExhibit`; `Escape` → `null` (the platform closes). `page` scope implements no row yet; the file documents the `P` row reserved for #15 so the second listener is never written. Any modifier or `typing` returns `null`.

- [ ] **Step 1: Write the failing test**

```ts
it("binds the reading-room keys without a focused card (U-KEYS-01)", () => {
  const base = { modifiers: false, scope: "card" as const, typing: false, hasCards: true, reduce: false, onExhibit: false };
  expect(resolveShortcut({ ...base, key: "F" })).toEqual({ type: "flip" });
  expect(resolveShortcut({ ...base, key: "ArrowLeft" })).toEqual({ type: "navigate", delta: -1 });
  expect(resolveShortcut({ ...base, key: "ArrowRight" })).toEqual({ type: "navigate", delta: 1 });
  expect(resolveShortcut({ ...base, key: "ArrowDown" })).toEqual({ type: "tilt", delta: 1 });
  expect(resolveShortcut({ ...base, key: "ArrowUp" })).toEqual({ type: "tilt", delta: -1 });
});
it("does not tilt under reduced motion (U-KEYS-02)", () => {
  expect(resolveShortcut({ key: "ArrowDown", modifiers: false, scope: "card", typing: false, hasCards: true, reduce: true, onExhibit: false })).toBeNull();
});
it("flips on Enter and Space only on the exhibit", () => {
  const base = { modifiers: false, scope: "card" as const, typing: false, hasCards: true, reduce: false };
  expect(resolveShortcut({ ...base, key: "Enter", onExhibit: true })).toEqual({ type: "flip" });
  expect(resolveShortcut({ ...base, key: " ", onExhibit: true })).toEqual({ type: "flip" });
  expect(resolveShortcut({ ...base, key: "Enter", onExhibit: false })).toBeNull();
});
it("never intercepts Escape, typing or modifiers", () => {
  const base = { key: "F", modifiers: false, scope: "card" as const, typing: false, hasCards: true, reduce: false, onExhibit: true };
  expect(resolveShortcut({ ...base, key: "Escape" })).toBeNull();
  expect(resolveShortcut({ ...base, typing: true })).toBeNull();
  expect(resolveShortcut({ ...base, modifiers: true })).toBeNull();
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/unit/keys.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the resolver**

One `switch` on `scope`, then `key`; normalise `" "`/`"Spacebar"` to Space. No DOM, no imports.

- [ ] **Step 4: Run it to verify it passes**

Run: `npx vitest run tests/unit/keys.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/a11y/keys.ts tests/unit/keys.test.ts
git commit -m "feat(a11y): one keyboard table for the reading room (#17)"
```

---

### Task 7: The reading-room session store

**Files:**
- Create: `src/lib/stores/detail.svelte.ts`
- Test: `tests/unit/detail-store.test.ts`

**Interfaces:**
- Consumes: `detailPhoto`, `downloadTarget` (Task 3); `openLine`, `positionLine`, `navigationLine`, `flipLine`, `cardAriaLabel` (Task 2); `nextFace` (Task 4); `sharePayload`, `shareWith`, `shareMessageKey` (Task 5); `TILT_STEP`, `TILT_MAX_PITCH`; `i18n`; `collection`; `announcer`; `focusReturn`; `withPhotoParam`.
- Produces: `interface DetailPorts { announce(message: string): void; markSeen(id: string): void; capture(opener: Element | null): void; restore(): void; patchUrl(id: string | null, mode: "push" | "replace"): void; share(payload: SharePayload): Promise<ShareOutcome>; after(ms: number, fn: () => void): () => void }`; `class DetailStore { cards; index; face; tiltSteps; status; sharing; model; open; download; view; open(cards, id, opener, opts?: { url?: "push" | "none" }): boolean; closed(): void; step(delta): void; flip(): void; tilt(delta): void; share(): Promise<void> }`; `detail` singleton.
- `open` returns false for an unknown id with **no** ports called; otherwise it captures the opener, marks seen, pushes the URL (unless `opts.url === "none"`), and announces the open line. `step` is a no-op below two cards; otherwise it wraps, resets face/tilt, marks seen, **replaces** the URL, and announces `navigationLine`. `closed` guards against a second call, clears status/timer, replaces the URL without `photo`, and calls `restore` exactly once. `tilt` clamps to `±ceil(18/7)`. `share` ignores a second call while sharing; `cancelled` writes nothing; every other outcome sets the visible status, announces it, and schedules a 3.4 s clear of the **visible** text only.

- [ ] **Step 1: Write the failing test**

`cards` is the four-model fixture with ids `elsa-01`…`elsa-04` (build it from `elsaOne`); `vi` is imported from `vitest`.

```ts
const ports = () => ({
  announce: vi.fn(), markSeen: vi.fn(), capture: vi.fn(), restore: vi.fn(),
  patchUrl: vi.fn(), share: vi.fn(async () => "copied" as const), after: vi.fn(() => vi.fn()),
});
it("opens the known card, captures the opener and pushes the URL", () => {
  const p = ports(); const store = new DetailStore(p);
  expect(store.open(cards, "elsa-02", null)).toBe(true);
  expect(p.capture).toHaveBeenCalledWith(null);
  expect(p.markSeen).toHaveBeenCalledWith("elsa-02");
  expect(p.patchUrl).toHaveBeenCalledWith("elsa-02", "push");
  expect(store.index).toBe(1);
});
it("an unknown id opens nothing and touches no port", () => {
  const p = ports(); const store = new DetailStore(p);
  expect(store.open(cards, "missing", null)).toBe(false);
  expect(p.capture).not.toHaveBeenCalled();
  expect(p.patchUrl).not.toHaveBeenCalled();
});
it("steps and wraps with replaceState, marking the arrived card", () => {
  const p = ports(); const store = new DetailStore(p);
  store.open(cards, "elsa-04", null); store.step(1);
  expect(store.index).toBe(0);
  expect(p.patchUrl).toHaveBeenLastCalledWith("elsa-01", "replace");
  expect(p.markSeen).toHaveBeenLastCalledWith("elsa-01");
});
it("restores focus once and only once", () => {
  const p = ports(); const store = new DetailStore(p);
  store.open(cards, "elsa-01", null); store.closed(); store.closed();
  expect(p.restore).toHaveBeenCalledTimes(1);
});
it("a cancelled share writes nothing", async () => {
  const p = { ...ports(), share: vi.fn(async () => "cancelled" as const) }; const store = new DetailStore(p);
  store.open(cards, "elsa-01", null); await store.share();
  expect(store.status).toBe("");
  expect(p.announce).not.toHaveBeenCalledWith(expect.stringContaining("kopiert"));
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/unit/detail-store.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the store over the ports**

Use `$state` for the fields; derive `model` from `cards[index] ?? null`, `open` from `index >= 0`, `view` from `model ? { ...model, photo: detailPhoto(model) } : null`, `download` from `downloadTarget(model)`. `browserDetailPorts` implements `patchUrl` as `location.pathname + withPhotoParam(location.search, id) + location.hash` with `history.pushState`/`replaceState`, and `restore` as `queueMicrotask(() => focusReturn.restore("card"))`.

- [ ] **Step 4: Run it to verify it passes**

Run: `npx vitest run tests/unit/detail-store.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/stores/detail.svelte.ts tests/unit/detail-store.test.ts
git commit -m "feat(detail): the reading-room session store (#17)"
```

---

### Task 8: Open the room from every entry point

**Files:**
- Modify: `src/App.svelte`
- Modify: `src/lib/components/CardDialog.svelte` (read the store; the shell rewrite is Task 11)
- Test: `tests/e2e/detail.spec.ts`
- Test: `tests/e2e/focus-return.spec.ts`

**Interfaces:**
- Consumes: `detail.open(cards, id, opener, opts?)`, `detail.closed()`, `resolveDeepLink`, `readPhotoParam`.
- Behaviour: tile activation calls `detail.open(cards, id, event.currentTarget)`; the deep link calls `detail.open(cards, linked.id, null, { url: "none" })`; an unknown id calls nothing and leaves the URL untouched; `popstate` with no `photo` closes an open dialog. The dialog's `close` event calls `announcer.release()` and then `detail.closed()`. `selectedId`, `selected`, `activateCard` and `handleClosed` are deleted.
- The dialog renders `model={detail.view}` and `open={detail.open}` and carries `data-card-id={detail.model?.id}` so every later spec can identify the exhibit. A `?solo=1` QA route narrows the list to the first card (the same technique as `?slice=1` and #15's `?pack=1`), so E-BRW-02's hidden-chevron branch is provable; it is not a product surface.
- Keep Task 1's `announcer.follow(node)` after `showModal()` and `announcer.release()` on close.

- [ ] **Step 1: Write the failing test**

```ts
test("E-FOC-08/E-JRN-13: a deep link opens, and closing returns to the CTA", async ({ page }) => {
  await page.goto("/?photo=elsa-03");
  await expect(page.locator("dialog.card-dialog[open]")).toHaveAttribute("data-card-id", "elsa-03");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.card-dialog[open]")).toHaveCount(0);
  await expect(page.locator("#open-pack")).toBeFocused();
  expect(new URL(page.url()).searchParams.get("photo")).toBeNull();
});
test("an unknown id opens nothing, writes nothing, and leaves the URL alone", async ({ page }) => {
  await page.goto("/?photo=missing&lang=de");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  expect(new URL(page.url()).searchParams.get("photo")).toBe("missing");
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npm run e2e -- tests/e2e/detail.spec.ts -g "deep link|unknown id" --project=chromium`
Expected: FAIL — `App.svelte` still owns `selectedId`, and the dialog has no `data-card-id`.

- [ ] **Step 3: Replace the App state with the store**

Delete the old state and callbacks; keep `collection.setTotal`; wire the four fixtures (or the list when #14 is in the tree) and `popstate`; add the `?solo=1` narrowing before `collection.setTotal` and the deep-link resolution; pass the store's model/open into the existing dialog markup and remove its `onclosed` prop.

- [ ] **Step 4: Run them to verify they pass**

Run: `npm run e2e -- tests/e2e/detail.spec.ts tests/e2e/focus-return.spec.ts --project=chromium`
Expected: PASS, including every shipped focus-return row.

- [ ] **Step 5: Commit**

```bash
git add src/App.svelte src/lib/components/CardDialog.svelte tests/e2e/detail.spec.ts
git commit -m "feat(detail): open the reading room from every entry point (#17)"
```

---

### Task 9: The flip, the back face and the tilt prop on `CardFace`

**Files:**
- Modify: `src/lib/components/CardFace.svelte`
- Create: `src/lib/components/CardBack.svelte`
- Modify: `src/lib/components/CardDialog.svelte` (pass the face props)
- Test: `tests/e2e/detail.spec.ts`

**Interfaces:**
- Consumes: `CardFaceSide`, `nextFace`; `cardAriaLabel`, `flipLine`; `motion`; `i18n`.
- Produces `CardFace` props `{ model; face?: CardFaceSide = "front"; flippable?: boolean = false; tiltStep?: number; keyboardTilt?: boolean = false; onflip?: () => void; onnavigate?: (delta: -1 | 1) => void }`.
- Structure: `.card-shell` (container) → `.card-face` (the tilt surface and the existing `--elsa-tilt-x/y`, foil layers and bands **unchanged**) → `.card-flip` (`transform-style: preserve-3d`) → `.side--front` + `.side--back`. `CardBack.svelte` renders the brand mark, the edition line and the rosette as decoration; the inactive side is `aria-hidden="true"`. The flip uses `transition: transform var(--elsa-dur-flip) var(--elsa-ease-flip)`; under `prefers-reduced-motion: reduce` the wrapper loses its transform/transition and the inactive side is `display: none`.
- When `flippable`, the `.card-face` carries `role="button"`, `tabindex="0"`, `aria-pressed={face === "back"}`, `aria-label={face === "front" ? cardAriaLabel(model, locale) : flipLine("back", locale)}`, `data-card-exhibit`, `data-face={face}`, `touch-action: none`, and `cursor: grab`. A click flips; the quiet `keyboardTilt` slice path keeps its local ArrowUp/Down handler, and the product path has **no** local key handler (the one resolver arrives in Task 11).
- `tiltStep` (when supplied) replaces the local keyboard steps: `tilt = motion.reduce ? ZERO : (pointerTilt ?? tiltFor(0, tiltStep ?? keyTiltSteps, false))`. A change to `model.id` or `tiltStep` clears the pointer tilt.

- [ ] **Step 1: Write the failing test**

```ts
test("the card is one toggle button with a composed name, and a tap flips it", async ({ page }) => {
  await page.goto("/?photo=elsa-01");
  const exhibit = page.locator(".card-dialog .card-face");
  await expect(exhibit).toHaveAttribute("role", "button");
  await expect(exhibit).toHaveAttribute("aria-pressed", "false");
  await expect(exhibit).toHaveAttribute("aria-label", /Holo-Pracht/);
  await exhibit.click();
  await expect(exhibit).toHaveAttribute("aria-pressed", "true");
  await expect(exhibit).toHaveAttribute("data-face", "back");
  await expect(page.locator(".card-dialog .card-back__brand")).toHaveText("Elsa the Explorer");
  await expect(page.locator("#live-status")).toHaveText("Rückseite der Karte.");
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm run e2e -- tests/e2e/detail.spec.ts -g "one toggle button" --project=chromium`
Expected: FAIL — no `role="button"`, no back face, no announcement.

- [ ] **Step 3: Implement the faces and wire the dialog**

Add `CardBack.svelte`; wrap the current plate markup in `.side--front`; add `.side--back`; move the tilt transform to `.card-face` and the flip transform to `.card-flip`; add the props and the interaction attributes. In `CardDialog.svelte` render `<CardFace model={detail.view} face={detail.face} flippable tiltStep={detail.tiltSteps} onflip={detail.flip} />`. The click handler calls `onflip` directly; Task 10 adds the gesture guard.

- [ ] **Step 4: Run it to verify it passes**

Run: `npm run e2e -- tests/e2e/detail.spec.ts -g "one toggle button" --project=chromium`
Expected: PASS. Then the slice suite: `npm run e2e -- tests/e2e/cardface.slice.spec.ts --project=chromium` (E-RM-03/08, tilt).

- [ ] **Step 5: Commit**

```bash
git add src/lib/components/CardFace.svelte src/lib/components/CardBack.svelte src/lib/components/CardDialog.svelte tests/e2e/detail.spec.ts
git commit -m "feat(detail): flip, back face and tilt input on the card (#17)"
```

---

### Task 10: Pointer gestures and the image-error frame

**Files:**
- Modify: `src/lib/components/CardFace.svelte`
- Modify: `src/lib/components/CardDialog.svelte` (pass `onnavigate`)
- Test: `tests/e2e/detail.spec.ts`
- Test: `tests/e2e/detail-a11y.spec.ts`

**Interfaces:**
- Consumes: `classifyGesture` (Task 4).
- Behaviour: `pointerdown` records the start and captures the pointer; `pointermove` tilts (unless reduced); `pointerup` classifies — `navigate` calls `onnavigate(delta)`, `tilt` suppresses the synthetic click, `tap` lets the click flip. `pointercancel`/`pointerleave` reset. The dialog passes `onnavigate={detail.step}`.
- Image error: an `onerror` on the photo records the failed `model.id`; that card renders the existing printed frame (crest panel + alt caption) instead of the `<img>`, with all bands intact and **no** modal. `mode === "printed"` keeps E-IMG-09 (no request at all).

- [ ] **Step 1: Write the failing tests**

```ts
test("E-BRW-05/06: a 40 px drag navigates, an 8 px drag only tilts, a tap flips", async ({ page }) => {
  await page.goto("/?photo=elsa-01");
  const box = await page.locator(".card-dialog .card-face").boundingBox();
  await page.mouse.move(box!.x + 60, box!.y + 60);
  await page.mouse.down();
  await page.mouse.move(box!.x + 105, box!.y + 60, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator("dialog.card-dialog")).toHaveAttribute("data-card-id", "elsa-02");
  await expect(page.locator(".card-dialog .card-face")).toHaveAttribute("aria-pressed", "false");
});
test("E-IMG-02/06/08: a failed detail image leaves a readable frame and no modal", async ({ page }) => {
  await page.route("**/photo-unavailable-detail.webp", (route) => route.abort());
  await page.goto("/?photo=elsa-01");
  await expect(page.locator(".card-dialog .printed-plate")).toBeVisible();
  await expect(page.locator(".card-dialog .name")).toHaveText("Blickkontakt-Expertin");
  await expect(page.locator("dialog[role=alert]")).toHaveCount(0);
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npm run e2e -- tests/e2e/detail.spec.ts -g "40 px drag" --project=chromium; npm run e2e -- tests/e2e/detail-a11y.spec.ts -g "failed detail image" --project=chromium`
Expected: FAIL — no pointer ladder; the failed image leaves a broken `<img>`.

- [ ] **Step 3: Implement the ladder and the fallback**

Keep the click-suppression flag in a local `$state`, reset on the next `pointerdown`; render `{#if mode === "printed" || failed}` around the existing printed markup. Pass `onnavigate={detail.step}` from the dialog.

- [ ] **Step 4: Run them to verify they pass**

Run: `npm run e2e -- tests/e2e/detail.spec.ts tests/e2e/detail-a11y.spec.ts --project=chromium`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/components/CardFace.svelte src/lib/components/CardDialog.svelte tests/e2e/detail.spec.ts tests/e2e/detail-a11y.spec.ts
git commit -m "feat(detail): pointer gestures and the image-error frame (#17)"
```

---

### Task 11: The reading-room shell

**Files:**
- Rewrite: `src/lib/components/CardDialog.svelte`
- Modify: `src/app.css`, `src/App.svelte` (shared `.sr-only`)
- Test: `tests/e2e/detail.spec.ts`

**Interfaces:**
- Consumes: `detail` (Task 7), `resolveShortcut` (Task 6), `announcer.follow/release` (Task 1), `cardAriaLabel` (Task 2).
- Markup order (also the tab order): `dialog` → sr-only title → bar (✕) → card slot (prev chevron, `CardFace`, next chevron) → chrome (save link, share button, status, hint).
- Produces: `.card-dialog__chrome` measured with `bind:clientHeight` (plus the bar) into `--dialog-chrome`; the card slot uses the L1 formula; `#share-status` is a plain `<p>` with **no** `role` and **no** `aria-live`; save is `<a download>` only when `detail.download` is non-null; share is a `<button>` disabled while `detail.sharing`; chevrons are hidden below two cards; the hint is `card.flip.hint`. A model change swaps the card **in place** and restarts a 150 ms opacity fade-in on the slot (skipped entirely under `motion.reduce`), so no node is destroyed and focus cannot fall to `<body>`.
- The dialog is `aria-labelledby` the sr-only title, `max-height: 100svh`, `overflow: hidden`; chevrons are 44×44; actions are ≥44 px. `App.svelte` holds the single `svelte:window onkeydown` (ADR-0010 §5): `resolveShortcut` with `scope: detail.open ? "card" : "page"`, `typing`, `hasCards: detail.cards.length > 1`, `reduce: motion.reduce`, `onExhibit`, and `preventDefault()` for every non-null action.

- [ ] **Step 1: Write the failing tests**

```ts
test("E-BRW-01/02: chevrons are 44 px and named, and absent on a one-card list", async ({ page }) => {
  await page.goto("/?photo=elsa-01");
  for (const name of ["Vorherige Karte", "Nächste Karte"]) {
    await expect(page.getByRole("button", { name })).toBeVisible();
    const box = await page.getByRole("button", { name }).boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
  await page.goto("/?solo=1&photo=elsa-01");
  await expect(page.getByRole("button", { name: "Vorherige Karte" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Nächste Karte" })).toHaveCount(0);
});
test("E-OVF: the dialog fits 320×480 without scrolling and every action is reachable", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await page.goto("/?photo=elsa-01");
  const dialog = page.locator("dialog.card-dialog[open]");
  expect(await dialog.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  await expect(page.getByRole("link", { name: "Foto speichern" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Teilen" })).toBeVisible();
});
test("E-LIVE-09: a share succeeds once and the visible line is plain", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: async () => {} });
  });
  await page.goto("/?photo=elsa-01");
  await page.getByRole("button", { name: "Teilen" }).click();
  await expect(page.locator("#share-status")).toHaveText("Unterwegs.");
  expect(await page.locator("#share-status").evaluate((el) => el.getAttribute("role") === null && el.getAttribute("aria-live") === null)).toBe(true);
  await expect(page.locator("#live-status")).toHaveText("Unterwegs.");
});
test("E-LIVE-13: a failed copy speaks once and the visible line is plain", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: undefined });
    Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("no")) } });
    Object.defineProperty(document, "execCommand", { value: () => false });
  });
  await page.goto("/?photo=elsa-01");
  await page.getByRole("button", { name: "Teilen" }).click();
  const failure = "Kopieren ging nicht. Der Link steht oben in der Adresszeile — dort bekommst du ihn.";
  await expect(page.locator("#share-status")).toHaveText(failure);
  expect(await page.locator("#share-status").evaluate((el) => el.getAttribute("role") === null && el.getAttribute("aria-live") === null)).toBe(true);
  await expect(page.locator("#live-status")).toHaveText(failure);
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npm run e2e -- tests/e2e/detail.spec.ts -g "chevrons|fits 320|E-LIVE" --project=chromium`
Expected: FAIL — no chevrons, no actions, no status line.

- [ ] **Step 3: Implement the shell**

Write the structure above; add the global `.sr-only` to `src/app.css` and delete the scoped copy from `App.svelte`. Measure chrome with two `bind:clientHeight` bindings and derive `--dialog-chrome`. Add the one `svelte:window onkeydown` in `App.svelte` using the resolver, and call `detail.flip/step/tilt` for its actions. The open line is already the store's job; the dialog only calls `follow`/`release` and renders the status/hint.

- [ ] **Step 4: Run them to verify they pass**

Run: `npm run e2e -- tests/e2e/detail.spec.ts --project=chromium`
Expected: PASS. Then the shipped overflow, keyboard and axe specs.

- [ ] **Step 5: Commit**

```bash
git add src/lib/components/CardDialog.svelte src/app.css src/App.svelte tests/e2e/detail.spec.ts
git commit -m "feat(detail): the reading-room shell — chrome, actions, chevrons (#17)"
```

---

### Task 12: Prove the detail rung, the no-original rule and the save derivative

**Files:**
- Create: `tests/e2e/detail-media.spec.ts`
- Create: `tests/e2e/support/images.ts`
- Test: `tests/unit/detail-sources.test.ts`

**Interfaces:**
- Produces: `watchRequests(page): { urls: string[]; detailResponses(): { bytes: number }[]; downloadUrls(): string[] }`, `isOriginalPhotoUrl(url): boolean`, `mockDetail(page, { detail, download })`. `detailJpeg()` is 1200×1500 and `downloadJpeg()` is 1600×2000, both synthetic.
- The spec routes the fixture detail URL to `detailJpeg()` with `content-type: image/jpeg` and asserts: exactly one detail response, `bytes ≤ 210_000`, decoded `naturalWidth === 1200`; no request matches `^https?://[^/]+/photos/(?!derived/|thumbs/|converted/|\.cache/)`; no `?view=` request; zero download requests before the click, exactly one after, and it is neither the detail URL nor an original.

- [ ] **Step 1: Write the failing test**

```ts
test("E-DLV-04/E-ORG-01/02: the room renders one 1200 px JPEG and requests no original", async ({ page }) => {
  const log = watchRequests(page);
  await mockDetail(page, { detail: await detailJpeg(), download: await downloadJpeg() });
  await page.goto("/?photo=elsa-01");
  await expect(page.locator(".card-dialog img.photo")).toBeVisible();
  const natural = await page.locator(".card-dialog img.photo").evaluate((img: HTMLImageElement) => ({ w: img.naturalWidth, h: img.naturalHeight }));
  expect(natural.w).toBe(1200);
  expect(log.urls.some((url) => isOriginalPhotoUrl(url)), log.urls.join("\n")).toBe(false);
  expect(log.urls.some((url) => url.includes("view="))).toBe(false);
  const detailResponses = log.detailResponses();
  expect(detailResponses).toHaveLength(1);
  expect(detailResponses[0]!.bytes).toBeLessThanOrEqual(210_000);
});
test("E-ORG-03/04: save is a 1600 derivative, requested only after the click", async ({ page }) => {
  const log = watchRequests(page);
  await mockDetail(page, { detail: await detailJpeg(), download: await downloadJpeg() });
  await page.goto("/?photo=elsa-01");
  expect(log.downloadUrls()).toHaveLength(0);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Foto speichern" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("elsa-01.jpg");
  expect(log.downloadUrls()).toHaveLength(1);
  expect(log.downloadUrls()[0]).not.toContain("detail");
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npm run e2e -- tests/e2e/detail-media.spec.ts --project=chromium`
Expected: FAIL — no media harness, and the fixture's detail URL is a static WebP served without the rung assertions.

- [ ] **Step 3: Implement the harness and the source gate**

`detailJpeg`/`downloadJpeg` use `sharp` in the Node test context and cache the buffer per worker. `watchRequests` records `request.url()` and every image response with its body length. `tests/unit/detail-sources.test.ts` walks the shipped surfaces (`src/App.svelte`, `src/lib/components/Card*.svelte`, `src/lib/stores/detail.svelte.ts`) and fails on a URL-shaped string literal matching `(^|["'\`])\/photos\/[^/"'\`]+\.(jpe?g|png|webp|heic)` outside the allowed subdirectories, on `?view=`, and on `localStorage` / `sessionStorage` / `persistence` references. `src/lib/domain/card-renditions.ts` is excluded because it declares the rule.

- [ ] **Step 4: Run them to verify they pass**

Run: `npx vitest run tests/unit/detail-sources.test.ts; npm run e2e -- tests/e2e/detail-media.spec.ts --project=chromium`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add tests/e2e/detail-media.spec.ts tests/e2e/support/images.ts tests/unit/detail-sources.test.ts
git commit -m "test(detail): prove the 1200 rung, no original and the download derivative (#17)"
```

---

### Task 13: Prove the keyboard map, focus return and reduced motion

**Files:**
- Modify: `tests/e2e/keyboard.spec.ts`
- Modify: `tests/e2e/focus-return.spec.ts`
- Modify: `tests/e2e/reduced-motion.spec.ts`
- Modify: `tests/e2e/a11y.axe.spec.ts`
- Modify: `tests/e2e/detail-a11y.spec.ts`

**Interfaces:** consumes the shipped UI only; no new production code. If a row fails, the fix belongs to the owning task, not to the test.

- [ ] **Step 1: Write the failing rows**

```ts
// keyboard.spec.ts — no pointer helpers in this file
test("E-KBD-06/09: arrows, F, ↑/↓ and Escape work without card focus; chevrons Tab and Enter", async ({ page }) => {
  await page.goto("/?photo=elsa-01");
  await expect(page.locator("dialog.card-dialog")).toHaveAttribute("data-card-id", "elsa-01");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("dialog.card-dialog")).toHaveAttribute("data-card-id", "elsa-02");
  await page.keyboard.press("f");
  await expect(page.locator(".card-dialog .card-face")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("ArrowDown");
  expect(await page.locator(".card-dialog .card-face").evaluate((el) => getComputedStyle(el).getPropertyValue("--elsa-tilt-x").trim())).toBe("-7deg");
  expect(await page.locator("dialog.card-dialog").evaluate((el) => el.scrollTop)).toBe(0);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Vorherige Karte" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("dialog.card-dialog")).toHaveAttribute("data-card-id", "elsa-01");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.card-dialog")).toHaveCount(0);
});
// focus-return.spec.ts
test("E-FOC-14: closing after navigation returns focus to the original tile", async ({ page }) => {
  await page.goto("/");
  await page.locator('[data-focus-id="elsa-02"]').click();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Escape");
  await expect.poll(() => activeFocusId(page)).toBe("elsa-02");
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false);
});
// reduced-motion.spec.ts (file-level reduce)
test("E-RM-06: the flip is an instant swap and no face blends", async ({ page }) => {
  await page.goto("/?photo=elsa-01");
  await page.keyboard.press("f");
  await expect(page.locator(".card-dialog .card-face")).toHaveAttribute("aria-pressed", "true");
  expect(await page.locator(".card-dialog .card-face").evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
});
```

- [ ] **Step 2: Run them to verify they fail on the untouched branch**

Run on a checkout of Task 11's parent (record the SHA in the ledger), or temporarily revert the key handler, then:
`npm run e2e -- tests/e2e/keyboard.spec.ts tests/e2e/focus-return.spec.ts tests/e2e/reduced-motion.spec.ts --project=chromium`
Expected: FAIL on the new rows. Do not weaken the assertions to make them pass.

- [ ] **Step 3: Add the remaining browse rows**

In `detail-a11y.spec.ts`:

```ts
test("E-BRW-03/04/08/09/10/14: keys and chevrons agree, wrap, replace the URL, announce once, keep focus and the fragment", async ({ page }) => {
  await page.goto("/?photo=elsa-04#ausstellung/1");
  const hash = await page.evaluate(() => location.hash);
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("dialog.card-dialog")).toHaveAttribute("data-card-id", "elsa-01");
  expect(new URL(page.url()).searchParams.get("photo")).toBe("elsa-01");
  await expect(page.locator("#live-status")).toHaveText(/1 von 4/);
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe("DIALOG");
  await page.getByRole("button", { name: "Nächste Karte" }).click();
  await expect(page.locator("dialog.card-dialog")).toHaveAttribute("data-card-id", "elsa-02");
  await expect.poll(() => new URL(page.url()).searchParams.get("photo")).toBe("elsa-02");
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => location.hash)).toBe(hash);
});
test("E-BRW-07: a vertical drag tilts, never navigates, and does not scroll the room", async ({ page }) => {
  await page.goto("/?photo=elsa-02");
  const dialog = page.locator("dialog.card-dialog[open]");
  const box = await page.locator(".card-dialog .card-face").boundingBox();
  await page.mouse.move(box!.x + 60, box!.y + 40);
  await page.mouse.down();
  await page.mouse.move(box!.x + 60, box!.y + 110, { steps: 4 });
  await page.mouse.up();
  await expect(dialog).toHaveAttribute("data-card-id", "elsa-02");
  expect(await dialog.evaluate((el) => el.scrollTop)).toBe(0);
});
test("E-BRW-14: the hint names exactly the implemented inputs", async ({ page }) => {
  await page.goto("/?photo=elsa-01");
  await expect(page.getByText("Karte antippen zum Umdrehen · ← → zur nächsten")).toBeVisible();
});
```

Add the axe flipped-state scan (`E-AXE-03`).

- [ ] **Step 4: Run them to verify they pass**

Run: `npm run e2e -- tests/e2e/detail-a11y.spec.ts tests/e2e/keyboard.spec.ts tests/e2e/focus-return.spec.ts tests/e2e/reduced-motion.spec.ts tests/e2e/a11y.axe.spec.ts --project=chromium`
Expected: PASS. Then all four projects for the non-axe files: `npm run e2e -- tests/e2e/detail-a11y.spec.ts tests/e2e/keyboard.spec.ts tests/e2e/focus-return.spec.ts tests/e2e/reduced-motion.spec.ts`.

- [ ] **Step 5: Commit**

```bash
git add tests/e2e/keyboard.spec.ts tests/e2e/focus-return.spec.ts tests/e2e/reduced-motion.spec.ts tests/e2e/a11y.axe.spec.ts tests/e2e/detail-a11y.spec.ts
git commit -m "test(detail): prove the keyboard map, focus return and reduced motion (#17)"
```

---

### Task 14: Evidence and close

**Files:**
- Modify: `tests/e2e/README.md`
- Create: `docs/build/b6-reading-room-verification.md`

**Interfaces:** none; this is the gate and evidence task.

- [ ] **Step 1: Reconcile the blocked-row table**

Move E-BRW-01…14, E-FOC-14, E-KBD-06/09, E-RM-06, the JPEG half of E-DLV-04 and E-ORG-01/02/03/05/06 plus the derivative half of E-ORG-04 (URL and filename, not the PHP header or source hash) from "Not implementable" to "Covered here", naming the spec that proves each. Record E-BRW-07's superseded clause: the room never scrolls, so a vertical drag tilts and changes nothing. Leave #14/#16/#18/#19 rows in place.

- [ ] **Step 2: Run the full gate and the detail suites**

```bash
npm run verify
npm run e2e -- tests/e2e/detail.spec.ts tests/e2e/detail-media.spec.ts tests/e2e/detail-a11y.spec.ts --project=chromium
```

Record the exact output, the final SHA and the gate count in `docs/build/b6-reading-room-verification.md`; include the network evidence (the media spec's request log) and the focus evidence (the focus-return spec's pass line). A check that could not run is named unverified, not claimed.

- [ ] **Step 3: Commit**

```bash
git add tests/e2e/README.md docs/build/b6-reading-room-verification.md
git commit -m "docs(detail): record the evidence and close the reading room (#17)"
```

---

## Plan self-review

- **Spec coverage:** §3 entry/exit → Tasks 8–11; §5.1–§5.3 layout and bands → Task 11 (chrome only; bands are B2); §6 states (front, flipped, navigating, image error, share states, reduced motion, deep link) → Tasks 8–13; §7 inputs → Tasks 6, 10, 13; §8/§9 data and events → Tasks 3, 7, 8; §10 transitions → Tasks 9, 10, 13; §12 accessibility → Tasks 1, 2, 6, 11; §14 acceptance → Tasks 12–14.
- **Type consistency:** `CardFaceSide` is defined in `src/lib/domain/card.ts` and re-used by `card-announce.ts`, `card-gesture.ts`, `CardFace.svelte` and the store; `CardRenditions` is the only new model field; `DetailPorts` is the only injection surface.
- **Review Focus:** every line names the task that adds its test, and the five are the first five failures a visitor would meet.
- **Proportion:** the plan carries signatures, thresholds and exact strings; component bodies and CSS are decisions for the implementer within those constraints.
