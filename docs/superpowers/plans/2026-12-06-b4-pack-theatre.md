# Pack Theatre Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship #15 â€” a four-card reveal in which exactly one plate is in the camera at a time, then a solved camera pull-back into the 2 Ã— 2 (â‰¤ 760 px) or 1 Ã— 4 (â‰¥ 761 px) grid, with skip, reduced-motion, focus and announcement contracts proven.

**Architecture:** A pure clock (`pack-clock.ts`) composes the Â§10.1 beats from the motion tokens; a pure reducer (`pack-reveal.ts`) owns `revealing â†’ pulling-back â†’ settled` and the skip count; a pure camera solver (`pack-camera.ts`) turns the measured stage and card rects into one `translate3d() scale()` on the world plane. `PackTheatre.svelte` is the only stateful component: it measures once, writes four camera frames, advances on `animationend`/`transitionend`, and keeps the stage `inert` until the last tile settles. `PackCard.svelte` is a real `<button>` around the merged B2 `CardFace`. `pack.svelte.ts` is the B3 seam: `pack.request(cards, opener)` is the only entry point, and B4 ships a `?pack=1` fixture route so it proves the flow before #14 lands.

**Tech Stack:** Svelte 5.59.1 runes, Vite 8.3.8, TypeScript 7.0.2, Panda CSS 2.6.0 typed tokens, Vitest 5.1.1, Playwright 1.65.1, Node 26.

**Spec:** `design/ux/pack-opening.md` Â§5.1/Â§5.2/Â§6/Â§7/Â§10/Â§10.1/Â§10.3/Â§12/Â§14.1, `design/art/motion-sheet.md` Â§2/Â§3/Â§5/Â§6, `design/ux/interaction-patterns.md` Card Reveal Step / Pack Roving Arrows / Focus Trap / Live Region Announcement, `docs/adr/ADR-0010-accessibility-runtime.md` Â§1â€“Â§5, `docs/test-plan.md` E-KBD/E-RM/E-FOC/E-OVF, and the merged B2 plan `docs/superpowers/plans/2026-11-22-b2-cardface.md`.

**Crew and skills:** Studio owner `ui-programmer`; cross-check `cs-accessibility-engineer` (focus, announcements, reduced motion) with `cs-code-auditor` on the PR. Skills applied: `writing-plans` (task shape), `ux-design` (spec reading), `design-system` (token and CSS discipline), `a11y-audit` (contrast, focus, reduced motion), `test-driven-development` (every task starts with a failing test), `consistency-check` (copy-deck and entity names), `verification-before-completion` (final gates). Rejected for this ticket: the sachet wrapper art and its 900 ms keyframes, the manifest loader, CardDetail, PWA, audio and the second-lap stamp. None of them is in #15's acceptance criteria.

## Global Constraints

- **Canon:** "Die Sammlung / The Collection"; no water content in cards, copy or jokes; at most one `!` per surface and zero in aria, live-region, error and destructive copy (`copy-deck` Â§0.4.4, D26). Retired collection nouns stay out of the plan and the product.
- **Four cards:** a pack is exactly four distinct cards; the holo/rare card lands slot 3 or 4, never first. A collection below four reflows without empty cells through the same state machine.
- **Reveal:** one card in focus after another; cards not yet revealed are `opacity: 0`, already revealed cards stay where the camera left them; no card animates out.
- **Clock:** every duration and curve comes from `design/tokens/motion.ts`. `pack:pullback-complete` is â‰¤ **3,200 ms** after `pack:reveal-start`; the 140 ms hint/footer fade may finish after that gate. No beat animates `width`, `height`, `top`, `left` or `margin`.
- **Reduced motion:** `prefers-reduced-motion: reduce` renders the pull-back's final frame at first paint: all four cards in the grid, no theatre, no camera, no card entrance, no pool, no glint, counter `4 von 4`, hint and footer visible, one soft tick at t = 0, summary announced. The stage is never `inert`.
- **Focus return:** capture the opener at intent; restore in a microtask after the native `close` event; never `<body>`. On the settle frame the stage loses `inert` and focus lands on card 1 in the same frame.
- **Announcements:** `#live-status` only, through `announcer.say`. One complete line per card at its settle, one summary at the pull-back end, one skip line before close. Regions follow the open dialog and return home on close (`ADR-0010` Â§1â€“Â§2).
- **Accessibility tier Standard:** WCAG 2.2 AA, 4.5:1 text, 3:1 focus ring, 44 px targets, keyboard complete, visible focus at all times.
- **Width:** the CardFace contract is 180â€“340 px; the pack's derived cells may reach ~132 px at a 320 px viewport and must still satisfy every band. No horizontal overflow at 320/390/768/1280/1920.
- **B2/B3 seam:** consume `CardFaceModel`, `CardFace.svelte` and the B2 fixture models; do not build a manifest loader. `pack.request(cards, opener)` is the only entry point B3 calls. B4 must not wait for a B3 branch.

## Review Focus

- **A mid-reveal skip collects the wrong set** â€” a skip after two lands must collect exactly two, and a skip during the pull-back must collect all four. Test: `tests/e2e/pack-a11y.spec.ts` "Escape after two lands collects two and returns to the opener" and "a skip during the pull-back collects all four" (E-FOC-05, Ruling 1b), Task 12.
- **Reduced motion is a stripped leftover** â€” the stage must not stay `inert`, the counter must read `4 von 4`, and the summary must still announce. Test: `tests/e2e/pack-a11y.spec.ts` "reduced motion is the composed final frame, not a stripped leftover" (E-RM-01/02/04/05/08), Task 13.
- **Unlock and focus return race** â€” `inert` removed before the last tile settles, or focus restored before the native close, strands the visitor on `<body>`. Test: `tests/e2e/pack-reveal.spec.ts` "pulls back inside the budget and lands focus on card 1" and `tests/e2e/pack-a11y.spec.ts` "Escape after two lands collects two and returns to the opener" (E-FOC-15, E-KBD-05), Tasks 11â€“12.
- **The camera is tuned, not solved** â€” a hand-picked `tx/ty` drifts when the grid changes and the photo-window centre no longer lands on 50 % / 42 %. Test: `tests/unit/pack-camera.test.ts` anchor identity and `tests/e2e/pack-reveal.spec.ts` "keeps exactly one card's centre inside the stage on every beat" (Task 5, Task 10).
- **The 2 Ã— 2 clips or the bands overflow at the smallest cell** â€” at 320 px the card is ~132 px, below the 180â€“340 band, and a button wrapper that adds width forces a horizontal scroll. Test: `tests/e2e/pack-overflow.spec.ts` at 320/390 plus the existing `tests/e2e/cardface.slice.spec.ts` 180/220/280/340 rows (E-OVF-01/06/07/08, Task 14).

---

### Task 0: Confirm the ground and record the four decisions

**Files:** none. Append the decisions to `.superpowers/sdd/b4-pack-theatre/progress.md` (git-ignored).

- [ ] **Step 1: Confirm B2 landed and #89's em scale is in the tree**

Run: `git log -1 --oneline 38e8f6f; Select-String -Path src/lib/components/CardFace.svelte -Pattern "--elsa-card-" | Measure-Object | Select-Object -ExpandProperty Count`
Expected: the B2 merge commit, and a non-zero count of `--elsa-card-*` lengths. #89 may still be open as a tracker row; the code is what this plan consumes.

- [ ] **Step 2: Confirm B3 has no branch and decide the seam**

Run: `git ls-remote --heads origin | Select-String -Pattern "b3|entrance"`
Expected: no output. Decision: B4 ships `?pack=1` and the `pack.request(cards, opener)` seam; B3 later calls it from its CTA. Do not wait and do not build a loader.

- [ ] **Step 3: Record the other three decisions**

Record: (a) the reveal starts at the theatre cut â€” the sachet art and its 900 ms are out of #15; (b) `#open-pack` becomes the pack trigger in this ticket; (c) the tick at a card's settle is a `pack:card-landed` event; audio is out of #15.

---

### Task 1: Copy-deck keys and the four announcement formatters

**Files:**
- Modify: `src/lib/stores/dictionary.ts`
- Create: `src/lib/domain/pack-copy.ts`
- Test: `tests/unit/pack-copy.test.ts`

**Interfaces:**
- Produces: `packCardLabel(index: number, count: number, model: CardFaceModel, locale: Locale): string`
- Produces: `revealAnnouncement(index: number, count: number, model: CardFaceModel, locale: Locale): string`
- Produces: `skipAnnouncement(collected: number, total: number, locale: Locale): string`
- Produces: `summaryAnnouncement(names: readonly string[], locale: Locale): string`
- Adds keys: `nav.close.pack`, `stage.cta`, `pack.dialog.title`, `pack.eyebrow`, `pack.hint`, `pack.btn.another`, `pack.list.aria`, `pack.card.aria`, `pack.count`, `pack.card.revealed`, `pack.skipped`, `pack.summary`, `pack.summary.one`, `live.pack.open`.

- [ ] **Step 1: Write the failing test**

```ts
import { packCardLabel, revealAnnouncement, skipAnnouncement, summaryAnnouncement } from "$lib/domain/pack-copy";
import { DICTIONARIES, type MessageKey } from "$lib/stores/dictionary";

const model = {
  id: "elsa-01", number: "No. 01", name: "Blickkontakt-Expertin", mood: "Aufmerksam",
  rarity: "holo", rarityLabel: "Holo-Pracht", stars: 5, edition: "Erste Auflage Â· Serie I",
  keyword: "Blickkontakt", story: "â€¦", printLine: "Fantasiewerte Â· nur zum SpaÃŸ",
  stats: [{ label: "Blick", value: "98" }], serial: "ELSA Â· 0001 / 0004", credit: "Foto: Hausarchiv",
  photo: { src: "/img/photo-unavailable.webp", alt: "Elsa.", width: 540, height: 720 },
} as const;

/** Keys this ticket adds, one message per row of copy-deck Â§4. */
const PACK_KEYS: readonly MessageKey[] = [
  "nav.close.pack", "stage.cta", "pack.dialog.title", "pack.eyebrow", "pack.hint",
  "pack.btn.another", "pack.list.aria", "pack.card.aria", "pack.count",
  "pack.card.revealed", "pack.skipped", "pack.summary", "pack.summary.one", "live.pack.open",
];

it("formats the card label, reveal line, skip line and summary", () => {
  expect(packCardLabel(0, 4, model, "de")).toBe("Karte 1 Ã¶ffnen: Blickkontakt-Expertin, Holo-Pracht");
  expect(revealAnnouncement(0, 4, model, "de")).toBe("Karte 1 von 4: Blickkontakt-Expertin. Holo-Pracht.");
  expect(skipAnnouncement(2, 4, "de")).toBe("2 von 4 Karten gesammelt.");
  expect(summaryAnnouncement(["A", "B"], "de")).toBe("2 Karten: A, B.");
  expect(summaryAnnouncement(["A"], "de")).toBe("Eine Karte: A.");
});

it("keeps every pack line free of the exclamation mark in both locales", () => {
  for (const locale of ["de", "en"] as const) {
    const lines = [
      DICTIONARIES[locale]["live.pack.open"],
      packCardLabel(0, 4, model, locale),
      revealAnnouncement(0, 4, model, locale),
      skipAnnouncement(2, 4, locale),
      summaryAnnouncement(["A", "B"], locale),
    ];
    for (const line of lines) expect(line).not.toContain("!");
  }
});

it("ships every pack key in both dictionaries", () => {
  for (const key of PACK_KEYS) {
    expect(DICTIONARIES.de[key]).toBeTruthy();
    expect(DICTIONARIES.en[key]).toBeTruthy();
  }
});
```

- [ ] **Step 2: Run it** â€” `npx vitest run tests/unit/pack-copy.test.ts` â†’ FAIL (module and keys absent).

- [ ] **Step 3: Implement** â€” add the keys with the copy-deck values; `pack-copy.ts` formats from `i18n`-independent `DICTIONARIES[locale]` so node tests need no runes. `summaryAnnouncement` uses `pack.summary.one` when `names.length === 1`.

- [ ] **Step 4: Run it** â†’ PASS. Also run `npm run canon`; the new copy must not trip the vocabulary gate.

- [ ] **Step 5: Commit** â€” `feat(pack): copy-deck keys and announcement formatters (#15)`.

---

### Task 2: One fixture of four models, shared by App and PackTheatre

**Files:**
- Create: `src/lib/fixtures/collection.ts`
- Modify: `src/App.svelte`
- Test: `tests/unit/pack-fixture.test.ts`

**Interfaces:**
- Produces: `COLLECTION_FIXTURE: readonly CardFaceModel[]` â€” the four B1/B2 sample models.
- Produces: `PACK_FIXTURE: readonly CardFaceModel[]` â€” the same four models reordered so the holo card (`elsa-01`) is last: `[elsa-02, elsa-03, elsa-04, elsa-01]`. Used by the `?pack=1` route and by `pack.request()` in the QA route.

- [ ] **Step 1: Write the failing test**

```ts
import { COLLECTION_FIXTURE, PACK_FIXTURE } from "$lib/fixtures/collection";

it("gives the pack four distinct models, with the holo last", () => {
  expect(PACK_FIXTURE).toHaveLength(4);
  expect(new Set(PACK_FIXTURE.map((card) => card.id)).size).toBe(4);
  const holoAt = PACK_FIXTURE.findIndex((card) => card.rarity === "holo");
  expect(holoAt).toBeGreaterThanOrEqual(2);
  expect(PACK_FIXTURE[holoAt]?.id).toBe("elsa-01");
});

it("keeps the fixture complete enough for the reveal", () => {
  for (const card of PACK_FIXTURE) {
    expect(card.name.length).toBeLessThanOrEqual(40);
    expect(card.photo.alt.length).toBeGreaterThan(0);
    expect(card.serial).toContain("ELSA");
  }
  expect(COLLECTION_FIXTURE.length).toBeGreaterThanOrEqual(4);
});
```

- [ ] **Step 2: Run it** â€” `npx vitest run tests/unit/pack-fixture.test.ts` â†’ FAIL (module absent).

- [ ] **Step 3: Implement** â€” move the `fixtures` array out of `App.svelte` verbatim; `App.svelte` imports `COLLECTION_FIXTURE as fixtures`. `PACK_FIXTURE` is an explicit reorder of those four models with the holo last, frozen. No loader, no manifest.

- [ ] **Step 4: Run it** â†’ PASS, and `npx vitest run tests/unit/tile-alt.test.ts tests/unit/card-model.test.ts` â†’ PASS (the fixture move did not change the models).

- [ ] **Step 5: Commit** â€” `refactor(pack): one fixture shared by the app and the pack (#15)`.

---

### Task 3: The reveal clock, composed from the motion tokens

**Files:**
- Create: `src/lib/domain/pack-clock.ts`
- Test: `tests/unit/pack-clock.test.ts`

**Interfaces:**
- Produces: `REVEAL_BUDGET_MS = 3200`
- Produces: `revealClock(count?: number): RevealClock` with `enter`, `settle`, `dolly` as `readonly number[]`, and `pullbackStart`, `pullbackEnd`, `tileStart`, `lastTileSettle`, `fullySettled` as numbers.
- Rule: `enter[0] = 0`; `settle[0] = cardin`; `dolly[0] = settle[0] + hold`; for `i >= 1`, `dolly[i] = dolly[i-1] + focus + hold` and `enter[i] = dolly[i-1] + (1 - overlap) * focus`; `settle[i] = enter[i] + cardin`; `pullbackStart = settle[count-1]`; `pullbackEnd = pullbackStart + pullback`; `tileStart = pullbackStart + 0.12 * pullback`; `lastTileSettle = tileStart + (count-1) * staggerTile + tile`; `fullySettled = pullbackEnd + fade`. Round each beat to the nearest millisecond.

- [ ] **Step 1: Write the failing test**

```ts
import { REVEAL_BUDGET_MS, revealClock } from "$lib/domain/pack-clock";

it("composes the Â§10.1 clock exactly", () => {
  const clock = revealClock(4);
  expect(clock.enter).toEqual([0, 807, 1447, 2087]);
  expect(clock.settle).toEqual([300, 1107, 1747, 2387]);
  expect(clock.dolly).toEqual([560, 1200, 1840]);
  expect(clock.pullbackStart).toBe(2387);
  expect(clock.pullbackEnd).toBe(3147);
  expect(clock.tileStart).toBe(2478);
  expect(clock.lastTileSettle).toBe(2858);
  expect(clock.fullySettled).toBe(3287);
});

it("keeps the pull-back inside the 3.2 s gate", () => {
  expect(revealClock(4).pullbackEnd).toBeLessThanOrEqual(REVEAL_BUDGET_MS);
  expect(revealClock(3).pullbackEnd).toBeLessThanOrEqual(REVEAL_BUDGET_MS);
  expect(revealClock(1).pullbackEnd).toBe(1060);
});
```

- [ ] **Step 2: Run it** â€” `npx vitest run tests/unit/pack-clock.test.ts` â†’ FAIL (module absent).

- [ ] **Step 3: Implement** â€” import `motionDurations` and `motionIntervals` from `@tokens/motion`; parse `"300ms"` with `Number.parseFloat`. `TILE_OFFSET = 0.12` carries its Â§10.1 citation. Never copy a duration literal into the module.

- [ ] **Step 4: Run it** â†’ PASS.

- [ ] **Step 5: Commit** â€” `feat(pack): the reveal clock from motion tokens (#15)`.

---

### Task 4: The reveal reducer, including skip and reduced motion

**Files:**
- Create: `src/lib/domain/pack-reveal.ts`
- Test: `tests/unit/pack-reveal.test.ts`

**Interfaces:**
- Produces: `PackPhase = "revealing" | "pulling-back" | "settled"`
- Produces: `PackState { phase: PackPhase; focus: number; revealed: number }`
- Produces: `PackSkipResult { ids: readonly string[]; count: number; skippedMidReveal: boolean }`
- Produces: `initialPackState(count: number, reduce: boolean): PackState`
- Produces: `cardSettled(state: PackState, count: number): PackState`
- Produces: `dollyStarted(state: PackState, count: number): PackState`
- Produces: `pullbackEnded(state: PackState): PackState`
- Produces: `skipPack(state: PackState, ids: readonly string[]): PackSkipResult`

- [ ] **Step 1: Write the failing test**

```ts
import { cardSettled, dollyStarted, initialPackState, pullbackEnded, skipPack } from "$lib/domain/pack-reveal";

it("advances one card per settle and starts the pull-back after the fourth", () => {
  let state = initialPackState(4, false);
  expect(state).toEqual({ phase: "revealing", focus: 0, revealed: 0 });
  state = cardSettled(state, 4); expect(state.revealed).toBe(1);
  state = dollyStarted(state, 4); expect(state.focus).toBe(1);
  state = cardSettled(state, 4); state = dollyStarted(state, 4);
  state = cardSettled(state, 4); state = dollyStarted(state, 4);
  state = cardSettled(state, 4);
  expect(state).toEqual({ phase: "pulling-back", focus: 3, revealed: 4 });
  expect(pullbackEnded(state).phase).toBe("settled");
});

it("reduced motion is the settled frame at first paint", () => {
  expect(initialPackState(4, true)).toEqual({ phase: "settled", focus: 0, revealed: 4 });
});

it("a skip returns exactly the revealed prefix", () => {
  let state = initialPackState(4, false);
  state = cardSettled(state, 4);
  state = dollyStarted(state, 4);
  state = cardSettled(state, 4);
  const skipped = skipPack(state, ["a", "b", "c", "d"]);
  expect(skipped).toEqual({ ids: ["a", "b"], count: 2, skippedMidReveal: true });

  const duringPullback = skipPack({ phase: "pulling-back", focus: 3, revealed: 4 }, ["a", "b", "c", "d"]);
  expect(duringPullback.ids).toEqual(["a", "b", "c", "d"]);
  expect(duringPullback.skippedMidReveal).toBe(true);
});
```

- [ ] **Step 2: Run it** â€” `npx vitest run tests/unit/pack-reveal.test.ts` â†’ FAIL (module absent).

- [ ] **Step 3: Implement** â€” no timers, no DOM, no runes. `cardSettled` increments `revealed` to `focus + 1` and moves to `pulling-back` only on the last card. `skipPack` slices `ids` at `revealed`.

- [ ] **Step 4: Run it** â†’ PASS.

- [ ] **Step 5: Commit** â€” `feat(pack): reveal reducer with skip and reduced motion (#15)`.

---

### Task 5: The solved camera

**Files:**
- Create: `src/lib/domain/pack-camera.ts`
- Test: `tests/unit/pack-camera.test.ts`

**Interfaces:**
- Produces: `CAMERA = { anchorX: 0.5, anchorY: 0.42, fill: 0.74, min: 1.25, max: 2.4 }`
- Produces: `PHOTO_CENTRE_Y = (CARD_ZONES.plate + CARD_ZONES.photo / 2) / 100` (0.3625).
- Produces: `focusScale(stage: StageSize, cardWidth: number): number`
- Produces: `cameraFrame(stage: StageSize, card: CardRect, scale?: number): CameraFrame`
- Produces: `cameraCss(frame: CameraFrame): Record<"--cam-tx" | "--cam-ty" | "--cam-scale", string>`
- Rule: `tx = anchorX * stage.width - scale * (card.x + card.width / 2)`; `ty = anchorY * stage.height - scale * (card.y + card.height * PHOTO_CENTRE_Y)`.

- [ ] **Step 1: Write the failing test**

```ts
import { CAMERA, PHOTO_CENTRE_Y, cameraCss, cameraFrame, focusScale } from "$lib/domain/pack-camera";

it("puts the photo-window centre on 50% / 42% at the mobile focus scale", () => {
  const stage = { width: 390, height: 420 };
  const card = { x: 12, y: 8, width: 144, height: 205.7 };
  const frame = cameraFrame(stage, card);
  expect(frame.scale).toBeCloseTo(2.0, 2);
  const cx = card.x + card.width / 2;
  const cy = card.y + card.height * PHOTO_CENTRE_Y;
  expect(frame.tx + frame.scale * cx).toBeCloseTo(195, 5);
  expect(frame.ty + frame.scale * cy).toBeCloseTo(176.4, 5);
  expect(cameraCss(frame)["--cam-scale"]).toBe(frame.scale.toFixed(4));
});

it("derives the row scale and clamps at both ends", () => {
  expect(focusScale({ width: 1100, height: 420 }, 239)).toBeCloseTo(1.3, 2);
  expect(focusScale({ width: 100, height: 100 }, 10)).toBe(CAMERA.max);
  expect(focusScale({ width: 2000, height: 1000 }, 2000)).toBe(CAMERA.min);
});
```

- [ ] **Step 2: Run it** â€” `npx vitest run tests/unit/pack-camera.test.ts` â†’ FAIL (module absent).

- [ ] **Step 3: Implement** â€” import `CARD_ZONES` from `$lib/domain/card-zones`; clamp with `Math.min`/`Math.max`; no literal 50 or 42 in the component. `cameraCss` formats px and a four-decimal scale.

- [ ] **Step 4: Run it** â†’ PASS.

- [ ] **Step 5: Commit** â€” `feat(pack): solved camera transform from the card rects (#15)`.

---

### Task 6: Roving focus after the settle

**Files:**
- Create: `src/lib/domain/pack-nav.ts`
- Test: `tests/unit/pack-nav.test.ts`

**Interfaces:**
- Produces: `RovingKey = "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown"`
- Produces: `rovingTarget(index: number, key: RovingKey, count: number, columns: number): number`
- Rule: left/right wrap inside the current row; up/down are no-ops when `columns >= count`; up/down stop at the outer rows.

- [ ] **Step 1: Write the failing test**

```ts
import { rovingTarget } from "$lib/domain/pack-nav";

it("wraps left and right inside the 2 Ã— 2 row", () => {
  expect(rovingTarget(0, "ArrowRight", 4, 2)).toBe(1);
  expect(rovingTarget(1, "ArrowRight", 4, 2)).toBe(0);
  expect(rovingTarget(2, "ArrowLeft", 4, 2)).toBe(3);
});

it("jumps a row in the 2 Ã— 2 and does nothing in the single row", () => {
  expect(rovingTarget(0, "ArrowDown", 4, 2)).toBe(2);
  expect(rovingTarget(2, "ArrowUp", 4, 2)).toBe(0);
  expect(rovingTarget(2, "ArrowUp", 4, 4)).toBe(2);
  expect(rovingTarget(0, "ArrowDown", 4, 4)).toBe(0);
});
```

- [ ] **Step 2: Run it** â€” `npx vitest run tests/unit/pack-nav.test.ts` â†’ FAIL (module absent).

- [ ] **Step 3: Implement** â€” pure index math; return `index` for a no-op or an out-of-range key.

- [ ] **Step 4: Run it** â†’ PASS.

- [ ] **Step 5: Commit** â€” `feat(pack): roving focus math for the settled grid (#15)`.

---

### Task 7: `PackCard` â€” a real button around the B2 face

**Files:**
- Modify: `src/lib/components/CardFace.svelte`
- Create: `src/lib/components/PackCard.svelte`
- Test: `tests/unit/pack-card.test.ts`

**Interfaces:**
- `CardFace` gains `nameAs?: "h2" | "span"` (default `"h2"`), so the name stays a heading in the slice and becomes a span inside the button. Render it with `<svelte:element this={nameAs} class="name" id={titleId}>`.
- Produces: `PackCard` props `{ model: CardFaceModel; index: number; count: number; tabindex: 0 | -1; onactivate: (model: CardFaceModel, origin: HTMLElement) => void }`.
- `PackCard` renders `<button type="button" class="pack-card" data-focus-id={model.id} tabindex={tabindex} aria-label={packCardLabel(...)} onclick={...}>` around `<CardFace model nameAs="span" />`.
- The button must not add width, padding or a border: `display: block; width: 100%; padding: 0; border: 0; background: none; color: inherit; text-align: inherit;`.

- [ ] **Step 1: Write the failing test**

```ts
import { readFileSync } from "node:fs";

const face = readFileSync(new URL("../../src/lib/components/CardFace.svelte", import.meta.url), "utf8");
const card = readFileSync(new URL("../../src/lib/components/PackCard.svelte", import.meta.url), "utf8");

it("gives CardFace an element choice and PackCard a real button", () => {
  expect(face).toContain('nameAs?: "h2" | "span"');
  expect(face).toContain("<svelte:element this={nameAs}");
  expect(card).toContain("<button");
  expect(card).toContain('type="button"');
  expect(card).toContain("aria-label={packCardLabel(");
  expect(card).toContain('<CardFace model nameAs="span" />');
});

it("does not let the button box add width around the face", () => {
  for (const declaration of ["width: 100%", "padding: 0", "border: 0", "background: none"]) {
    expect(card).toContain(declaration);
  }
});
```

- [ ] **Step 2: Run it** â€” `npx vitest run tests/unit/pack-card.test.ts` â†’ FAIL (the prop and file are absent).

- [ ] **Step 3: Implement** â€” add `nameAs`; write `PackCard.svelte` with the label from Task 1 and a `:focus-visible` ring that uses `var(--elsa-border-widths-focus)`, `var(--elsa-colors-accent)` and a 2 px offset. The ring is on the button, not the face.

- [ ] **Step 4: Run it** â†’ PASS; `npm run check:ts`, `npm run stylelint`, `npm run gate:selectors`, `npm run gate:unused-css` all green.

- [ ] **Step 5: Commit** â€” `feat(pack): a real button around the B2 card face (#15)`.

---

### Task 8: The pack store and the App shell (`?pack=1`)

**Files:**
- Create: `src/lib/stores/pack.svelte.ts`
- Modify: `src/App.svelte`
- Create: `src/lib/components/PackTheatre.svelte` (shell only: dialog, header, stage, counter, empty footer)
- Test: `tests/unit/pack-store.test.ts`, `tests/e2e/pack-reveal.spec.ts`

**Interfaces:**
- Produces: `PackStore` with `open = $state(false)`, `cards = $state<readonly CardFaceModel[]>([])`, `run = $state(0)`, `request(cards, opener): void`, `restart(): void`, `finish(): void`; `request` calls `focusReturn.capture("pack", opener)`.
- Produces: `PackTheatre` props `{ cards; open; run; onlanded; oncomplete; onselect; onclose; onanother; oncollection }`.
- `?pack=1` opens `PACK_FIXTURE` with a `null` opener; the normal App CTA `#open-pack` calls `pack.request(PACK_FIXTURE, event.currentTarget)`. `?slice=1` still wins.
- The dialog is a native `<dialog>` with `aria-labelledby`, a 44 px `nav.close.pack` button, and `.pack-stage` carrying `inert` while `phase !== "settled"`.

- [ ] **Step 1: Write the failing tests**

```ts
// tests/unit/pack-store.test.ts
import { pack } from "$lib/stores/pack.svelte";
import { focusReturn } from "$lib/a11y/focus.svelte";

it("opens with cards and captures the opener; restart bumps the run; finish closes", () => {
  const opener = { id: "open-pack" } as unknown as HTMLElement;
  pack.request([], opener);
  expect(pack.open).toBe(true);
  expect(focusReturn.peek("pack")).toBe(opener);
  const run = pack.run;
  pack.restart();
  expect(pack.run).toBe(run + 1);
  pack.finish();
  expect(pack.open).toBe(false);
  focusReturn.forget("pack");
});
```

```ts
// tests/e2e/pack-reveal.spec.ts
test("opens the pack shell with four cards and an inert stage", async ({ page }) => {
  await page.goto("/?pack=1");
  await expect(page.locator("dialog[open]")).toBeVisible();
  await expect(page.locator(".pack-card")).toHaveCount(4);
  await expect(page.locator(".pack-stage")).toHaveAttribute("inert", "");
  await expect(page.locator(".pack-stage__count")).toHaveText("1 von 4");
  await expect(page.getByRole("button", { name: "Pack schlieÃŸen" })).toBeVisible();
});
```

- [ ] **Step 2: Run them** â€” `npx vitest run tests/unit/pack-store.test.ts` â†’ FAIL; `npm run build; npx playwright test tests/e2e/pack-reveal.spec.ts --project=chromium` â†’ FAIL (no pack surface).

- [ ] **Step 3: Implement** â€” store, App wiring, and the shell markup. `PackTheatre` shows the title, eyebrow, counter, four `PackCard`s in an `<ol aria-label={pack.list.aria}>`, hint and footer. The close button calls the close path from Task 12; for this task it may close with `{ collected: 0, skippedMidReveal: true }`.

- [ ] **Step 4: Run them** â†’ PASS. `App.svelte`'s existing `#open-pack` label becomes `stage.cta` ("Pack Ã¶ffnen"); remove `enterCollection`.

- [ ] **Step 5: Commit** â€” `feat(pack): store, App seam and dialog shell (#15)`.

---

### Task 9: `announcer.follow()` and `announcer.release()`

**Files:**
- Modify: `src/lib/a11y/announcer.svelte.ts`
- Modify: `src/lib/components/PackTheatre.svelte`
- Test: `tests/e2e/pack-a11y.spec.ts`

**Interfaces:**
- Produces: `AnnouncerStore.follow(dialog: HTMLElement): void` â€” moves `#live-status` and `#live-alert` into the dialog, remembering each node's home parent and next sibling.
- Produces: `AnnouncerStore.release(): void` â€” returns both nodes to their remembered home.
- `PackTheatre` writes `live.pack.open` **before** `showModal()`, then calls `follow(dialog)` after `showModal()`, and `release()` after the dialog's `close`.

- [ ] **Step 1: Write the failing test**

```ts
test("the live region follows the open pack and returns home on close", async ({ page }) => {
  await page.goto("/?pack=1");
  await expect(page.locator("dialog[open]")).toBeVisible();
  expect(await page.evaluate(() =>
    document.getElementById("live-status")?.closest("dialog[open]") !== null,
  )).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  expect(await page.evaluate(() =>
    document.getElementById("live-status")?.closest("dialog[open]") === null,
  )).toBe(true);
});
```

- [ ] **Step 2: Run it** â€” `npm run build; npx playwright test tests/e2e/pack-a11y.spec.ts --project=chromium` â†’ FAIL (the region stays outside the dialog).

- [ ] **Step 3: Implement** â€” `follow` appends both nodes to the dialog; `release` inserts each before its remembered `nextSibling` under the remembered parent, falling back to `document.body`. Keep `say()` resolving by id so no caller changes.

- [ ] **Step 4: Run it** â†’ PASS; `npx vitest run tests/unit/announcer.test.ts` â†’ PASS unchanged.

- [ ] **Step 5: Commit** â€” `feat(a11y): relocate the live regions into the open pack (#15, ADR-0010)`.

---

### Task 10: The focus beats and the camera dolly

**Files:**
- Modify: `src/lib/components/PackTheatre.svelte`
- Modify: `tests/e2e/pack-reveal.spec.ts`

**Interfaces:**
- `PackTheatre` measures once after the dialog opens: stage rect, world rect, all card rects. It computes `focusScale()` and one `cameraFrame()` per card, writes `--cam-tx/--cam-ty/--cam-scale` on `.pack-stage__world`, and never measures inside a beat.
- Advances `focus` through `dollyStarted()` after the `--elsa-hold-beat` pause; advances `revealed` through `cardSettled()` on each card's `animationend`.
- Dispatches `pack:reveal-start` at t = 0 and `pack:card-landed` with `{ index, id, at }` at each settle. Calls `onlanded(id)` at the same frame, announces `revealAnnouncement(...)`, and on the fourth settle dispatches `pack:reveal-complete` and calls `oncomplete()`.
- Each card's entrance is `translateY(6%) scale(.96) opacity 0 â†’ 1` over `--elsa-dur-cardin`; the next card starts at 65 % of the dolly (`--elsa-overlap`).

- [ ] **Step 1: Write the failing test**

```ts
test("keeps exactly one card's centre inside the stage on every beat", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __pack: unknown[] }).__pack = [];
    document.addEventListener("pack:card-landed", (event) => {
      (window as unknown as { __pack: unknown[] }).__pack.push((event as CustomEvent).detail);
    });
  });
  await page.goto("/?pack=1");
  await expect(page.locator("dialog[open]")).toBeVisible();

  for (const focus of [0, 1, 2, 3]) {
    await expect(page.locator(`.pack-stage[data-focus="${focus}"]`)).toHaveCount(1);
    // The camera arrives 380 ms after the dolly starts; sample after arrival,
    // before the next beat can begin.
    await page.waitForTimeout(420);
    const inside = await page.evaluate(() => {
      const stage = document.querySelector(".pack-stage")!.getBoundingClientRect();
      return [...document.querySelectorAll(".pack-card")].filter((card) => {
        const box = card.getBoundingClientRect();
        const cx = box.left + box.width / 2;
        const cy = box.top + box.height / 2;
        return cx >= stage.left && cx <= stage.right && cy >= stage.top && cy <= stage.bottom;
      }).length;
    });
    expect(inside).toBe(1);
  }

  const landed = await page.evaluate(() => (window as unknown as { __pack: { index: number }[] }).__pack);
  expect(landed.map((event) => event.index)).toEqual([0, 1, 2, 3]);
});
```

- [ ] **Step 2: Run it** â€” `npx playwright test tests/e2e/pack-reveal.spec.ts -g "one card's centre" --project=chromium` â†’ FAIL (the stage does not move yet).

- [ ] **Step 3: Implement** â€” the first card enters at t = 0; on its `animationend`, mark settled, announce, then wait `--elsa-hold-beat` and call `dollyStarted()`; on the world plane's `transitionend` (`propertyName === "transform"`), wait the hold and advance again. The only timer is the hold; cancel it on close. Write `focus`/`revealed`/`phase` to `data-*` attributes. The counter reads `focus + 1` during the reveal.

- [ ] **Step 4: Run it** â†’ PASS; the four `pack:card-landed` events carry index 0â€“3 and the stage never shows two full cards.

- [ ] **Step 5: Commit** â€” `feat(pack): one-card focus beats and camera dolly (#15)`.

---

### Task 11: Pull-back, tile settle, unlock and the summary

**Files:**
- Modify: `src/lib/components/PackTheatre.svelte`
- Modify: `tests/e2e/pack-reveal.spec.ts`

**Interfaces:**
- On the fourth settle: `phase = "pulling-back"`, camera returns to scale 1 / translate 0 over `--elsa-dur-pullback`, pool fades over `--elsa-dur-fade`, each card settles 8 px into its cell over `--elsa-dur-tile` with the 40 ms stagger and the 12 % offset from `revealClock().tileStart`.
- On the world plane's pull-back `transitionend`: `phase = "settled"`, remove `inert`, make card 1 the roving tab stop (`tabindex="0"`, others `-1`), focus it, reveal the hint and footer, write `summaryAnnouncement(names, locale)` once, and dispatch `pack:pullback-complete` with `{ at }`.

- [ ] **Step 1: Write the failing test**

```ts
test("pulls back inside the budget and lands focus on card 1", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __clock: { start: number; end: number } }).__clock = { start: 0, end: 0 };
    document.addEventListener("pack:reveal-start", (event) => {
      (window as unknown as { __clock: { start: number } }).__clock.start = (event as CustomEvent).detail.at;
    });
    document.addEventListener("pack:pullback-complete", (event) => {
      (window as unknown as { __clock: { end: number } }).__clock.end = (event as CustomEvent).detail.at;
    });
  });
  await page.goto("/?pack=1");
  await expect(page.locator(".pack-stage[data-phase='settled']")).toHaveCount(1, { timeout: 8_000 });

  const clock = await page.evaluate(() => (window as unknown as { __clock: { start: number; end: number } }).__clock);
  expect(clock.end - clock.start).toBeLessThanOrEqual(3_200);
  await expect(page.locator(".pack-stage")).not.toHaveAttribute("inert", "");
  await expect(page.locator(".pack-card").first()).toBeFocused();
  await expect(page.locator(".pack-card").first()).toHaveAttribute("tabindex", "0");
  await expect(page.locator(".pack-stage__count")).toHaveText("4 von 4");
});
```

- [ ] **Step 2: Run it** â€” `npx playwright test tests/e2e/pack-reveal.spec.ts -g "pulls back inside" --project=chromium` â†’ FAIL (no pull-back).

- [ ] **Step 3: Implement** â€” set `phase` before the transition, so CSS can switch duration/easing; use `cameraFrame(stage, overview)` with `scale: 1, tx: 0, ty: 0` as the overview frame. The tile delays come from `revealClock()` and are written inline, never as a CSS literal. Remove `will-change` when settled.

- [ ] **Step 4: Run it** â†’ PASS; add the roving handler (`rovingTarget`, columns from comparing the measured card tops) and prove `ArrowRight` wraps in the 2 Ã— 2.

- [ ] **Step 5: Commit** â€” `feat(pack): pull-back, tile settle and unlock on the last frame (#15)`.

---

### Task 12: Skip, close and focus return

**Files:**
- Modify: `src/lib/components/PackTheatre.svelte`
- Modify: `src/App.svelte`
- Modify: `tests/e2e/pack-a11y.spec.ts`

**Interfaces:**
- `PackCloseResult { collected: number; skippedMidReveal: boolean }`.
- Close button and `Escape`/`cancel` are live at all times; a backdrop click closes only when `phase === "settled"`.
- Before closing mid-reveal, compute `skipPack(state, cards.map(c => c.id))`, write `skipAnnouncement(count, total, locale)`, then close. `onclose(result)` runs from the native `close` event; App calls `queueMicrotask(() => focusReturn.restore("pack"))`.
- `onlanded` calls `collection.markSeen(id)` at each settle, so a skip naturally keeps exactly the landed prefix.

- [ ] **Step 1: Write the failing tests**

```ts
test("Escape after two lands collects two and returns to the opener", async ({ page }) => {
  await page.goto("/");
  await page.locator("#open-pack").click();
  await expect(page.locator(".pack-stage[data-revealed='2']")).toHaveCount(1, { timeout: 6_000 });
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page.locator("#live-status")).toContainText("2 von 4 Karten gesammelt.");
  await expect(page.locator("#open-pack")).toBeFocused();
  await expect(page.locator('[data-focus-id="elsa-01"]')).toContainText("gesammelt");
  await expect(page.locator('[data-focus-id="elsa-04"]')).toContainText("noch nicht gesammelt");
});

test("a backdrop click is ignored mid-reveal and closes only after the settle", async ({ page }) => {
  await page.goto("/?pack=1");
  await expect(page.locator("dialog[open]")).toBeVisible();
  await page.mouse.click(2, 2);
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await expect(page.locator(".pack-stage[data-phase='settled']")).toHaveCount(1, { timeout: 8_000 });
  await page.mouse.click(2, 2);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("a skip during the pull-back collects all four", async ({ page }) => {
  await page.goto("/?pack=1");
  await expect(page.locator(".pack-stage[data-phase='pulling-back']")).toHaveCount(1, { timeout: 8_000 });
  await page.keyboard.press("Escape");
  await expect(page.locator("#live-status")).toContainText("4 von 4 Karten gesammelt.");
});
```

- [ ] **Step 2: Run them** â€” `npm run build; npx playwright test tests/e2e/pack-a11y.spec.ts -g "Escape after two" --project=chromium` â†’ FAIL (the pack closes without the skip count).

- [ ] **Step 3: Implement** â€” one `closeWithResult()` path used by the âœ• and backdrop; an `oncancel` handler computes the result and writes the line, then lets the platform close. `App.handlePackClosed` restores focus in a microtask. Remove the temporary close result from Task 8.

- [ ] **Step 4: Run them** â†’ PASS; `tests/e2e/focus-return.spec.ts` stays green (the old CardDialog flow is untouched).

- [ ] **Step 5: Commit** â€” `feat(pack): skip semantics, backdrop guard and focus return (#15)`.

---

### Task 13: The reduced-motion final frame

**Files:**
- Modify: `src/lib/components/PackTheatre.svelte`
- Modify: `tests/e2e/pack-a11y.spec.ts`

**Interfaces:**
- At open with `motion.reduce === true`: `phase = "settled"`, `revealed = count`, `focus = 0`, all four cards visible, no `inert`, counter `4 von 4`, hint and footer visible, focus card 1, write `live.pack.open` then `summaryAnnouncement`, no per-card lines, no camera, no pool, no glint.
- CSS mirrors the same state with `@media (prefers-reduced-motion: reduce)`; never a second JS path.

- [ ] **Step 1: Write the failing test**

```ts
test("reduced motion is the composed final frame, not a stripped leftover", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?pack=1");
  await expect(page.locator(".pack-stage[data-phase='settled']")).toHaveCount(1);
  await expect(page.locator(".pack-card")).toHaveCount(4);
  await expect(page.locator(".pack-stage")).not.toHaveAttribute("inert", "");
  await expect(page.locator(".pack-stage__count")).toHaveText("4 von 4");
  await expect(page.locator(".pack-card").first()).toBeFocused();
  await expect(page.locator("#live-status")).toContainText("4 Karten:");

  const moving = await page.evaluate(() =>
    [...document.querySelectorAll(".pack-card, .pack-stage__world")].flatMap((node) =>
      node.getAnimations().filter((animation) => animation.playState === "running"),
    ).length,
  );
  expect(moving).toBe(0);
});
```

- [ ] **Step 2: Run it** â€” `npx playwright test tests/e2e/pack-a11y.spec.ts -g "reduced motion is" --project=chromium` â†’ FAIL (the component still plays the reveal).

- [ ] **Step 3: Implement** â€” branch on the motion store once at open; render the settled state directly. Keep the counter and the summary; do not call the per-card announcer. CSS zeroes the world transform and the card entrance under the same media query.

- [ ] **Step 4: Run it** â†’ PASS; E-RM-03 (static foil) is already covered by `CardFace` and stays green.

- [ ] **Step 5: Commit** â€” `feat(pack): reduced motion renders the final frame (#15)`.

---

### Task 14: Overflow at the smallest cell and the 180â€“340 band

**Files:**
- Create: `tests/e2e/pack-overflow.spec.ts`
- Modify: `src/lib/components/PackTheatre.svelte` (only if the measurement fails)

**Interfaces:**
- The stage is a clipped camera viewport: `overflow: hidden; contain: layout paint; min-width: 0`.
- The world is a 2-column grid at â‰¤ 760 px and a 4-column grid at â‰¥ 761 px; every track is `minmax(0, 1fr)` and every `li` is `min-width: 0`.
- The dialog never scrolls; only the stage scrolls when its height is below 420 px (`overflow-y: auto; overscroll-behavior: contain`).

- [ ] **Step 1: Write the failing test**

```ts
const VIEWPORTS = [
  { width: 320, height: 480 },
  { width: 390, height: 844 },
  { width: 768, height: 900 },
  { width: 1280, height: 900 },
  { width: 1920, height: 1080 },
];

for (const viewport of VIEWPORTS) {
  test(`no horizontal overflow and no card band overflow at ${viewport.width} px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/?pack=1");
    await expect(page.locator(".pack-stage[data-phase='settled']")).toHaveCount(1, { timeout: 8_000 });

    const overflow = await page.evaluate(() => document.scrollingElement!.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);

    const bands = await page.evaluate(() =>
      [...document.querySelectorAll(".pack-card .zone")].map((zone) => ({
        className: zone.className,
        over: zone.scrollHeight - zone.clientHeight,
      })),
    );
    for (const band of bands) expect(band.over, band.className).toBeLessThanOrEqual(1);

  const moving = await page.evaluate(() =>
    [...document.querySelectorAll(".pack-card, .pack-stage__world")].flatMap((node) =>
      node.getAnimations().filter((animation) => animation.playState === "running"),
    ).length,
  );
  expect(moving).toBe(0);

  const writes = await page.evaluate(() => {
    const region = document.getElementById("live-status")!;
    return (window as unknown as { __liveWrites?: string[] }).__liveWrites ?? [region.textContent ?? ""];
  });
  expect(writes.join(" | ")).toContain("Das Pack geht auf.");
  expect(writes.join(" | ")).toContain("4 Karten:");
});
```

Add an init script in the same test to record writes:

```ts
await page.addInitScript(() => {
  (window as unknown as { __liveWrites: string[] }).__liveWrites = [];
  queueMicrotask(() => {
    const region = document.getElementById("live-status");
    if (!region) return;
    new MutationObserver(() => {
      (window as unknown as { __liveWrites: string[] }).__liveWrites.push(region.textContent ?? "");
    }).observe(region, { childList: true, characterData: true, subtree: true });
  });
});
```

That's long; maybe simply assert `#live-status` contains summary; opening line is transient. The spec E-RM-05 says all announcements still fire; Task 9 has opening. Task 13 can skip. Keep as is. No change needed.

Task 14 ring.</think>

<ï½œDSMLï½œ calls>
<ï½œDSMLï½œ invoke name="edit">
<ï½œDSMLï½œ parameter name="newString" string="true">    if (viewport.width === 320) {
      const dialogScroll = await page.evaluate(() => {
        const dialog = document.querySelector("dialog[open]")!;
        return dialog.scrollHeight - dialog.clientHeight;
      });
      expect(dialogScroll).toBeLessThanOrEqual(1);

      // E-OVF-11: the last card's 2 px ring plus its 2 px offset stays inside
      // the clipped stage; the world carries an 8 px inset for exactly this.
      const ringFits = await page.evaluate(() => {
        const stage = document.querySelector(".pack-stage")!.getBoundingClientRect();
        const card = document.querySelectorAll(".pack-card")[3]!.getBoundingClientRect();
        return card.right + 4 <= stage.right + 1 && card.left - 4 >= stage.left - 1;
      });
      expect(ringFits).toBe(true);
    }
  });
}
```

- [ ] **Step 2: Run it** â€” `npm run build; npx playwright test tests/e2e/pack-overflow.spec.ts --project=chromium` â†’ FAIL at 320 px before the grid and stage rules exist.

- [ ] **Step 3: Implement** â€” add the grid and stage CSS above; give `.pack-stage__world` an `8px` inset via `var(--elsa-spacing-2)` so the 2 px focus ring plus its 2 px offset cannot be clipped (E-OVF-11); make the dialog `max-height: calc(100svh - 36px); overflow: hidden`; at a stage height below 420 px the stage is the only scroller. Run the 180/220/280/340 regression too: `npx playwright test tests/e2e/cardface.slice.spec.ts -g "sub-reference|no overflow" --project=chromium`.

- [ ] **Step 4: Run it** â†’ PASS at all five viewports, plus the existing CardFace band matrix.

- [ ] **Step 5: Commit** â€” `fix(pack): no overflow at 320 px and in the smallest cell (#15)`.

---

### Task 15: Close the phase

**Files:** none; this is the gate and evidence task.

- [ ] **Step 1: Run the full gate**

Run: `npm run verify`
Expected: exit 0. Paste the command and the final lines; a gate that cannot run is named, not skipped.

- [ ] **Step 2: Run the browser suite**

Run: `npm run build; npx playwright test tests/e2e/pack-reveal.spec.ts tests/e2e/pack-a11y.spec.ts tests/e2e/pack-overflow.spec.ts tests/e2e/cardface.slice.spec.ts tests/e2e/focus-return.spec.ts --project=chromium`
Expected: all green. Capture the timing trace (the four `pack:card-landed` timestamps and `pack:pullback-complete`) and one reduced-motion screenshot at 390 px. These are #15's evidence rows.

- [ ] **Step 3: Map every #15 acceptance row to its task**

Rows: total â‰¤ 3.2 s â†’ Tasks 3, 11; transform/opacity only â†’ Tasks 5, 10, 11; reduced motion = final grid â†’ Task 13; announcements per card â†’ Tasks 1, 9, 10. Add the overflow and skip evidence to the PR body.

- [ ] **Step 4: Open the implementation PR, do not merge**

Run: `gh pr create --base main --head feat/b4-pack-theatre --title "feat(pack): four-card focus reveal and camera pull-back (#15)" --body "Closes #15. ..."`
This is the implementation PR, so `Closes #15` is correct. Request `cs-accessibility-engineer` as the cross-check reviewer and `cs-code-auditor` as the code reviewer; if a login is not a collaborator, post a comment naming the reviewer and record the request in the body.

- [ ] **Step 5: Post the evidence comment**

Record the `npm run verify` output, the timing trace, the reduced-motion screenshot and the 320/1280 overflow evidence on the PR. Do not merge until the cross-check clears.

---

## Plan delivery (this commit)

This plan is committed on `docs/b4-pack-theatre-plan`; the PR is docs-only and uses `Refs #15`, never `Closes #15`. Request `cs-accessibility-engineer` as the cross-check. No product code, no merge.
