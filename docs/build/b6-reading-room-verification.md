# B6 — Reading room: verification evidence (#17)

- **Ticket:** [#17 [B6] Reading room: detail, flip, share](https://github.com/m-nti/Elsa-the-Explorer/issues/17)
- **Plan:** `docs/superpowers/plans/2026-12-06-b6-reading-room.md`
- **Branch / base:** `feat/b6-detail` from `08c9b72` (B3 + B5 merged); `origin/main` `e5ce829` (B4 pack theatre) merged into the branch at `3b4f6d4`
- **Evidence head:** `3f9aeb8` (merge of `origin/main` #19 PWA onto the review-closure commit `0f2d25e`; the docs-only commit follows it)
- **Date:** 2026-12-06 / 2026-12-20 (re-verified after the B4 merge)
- **Engines:** Chromium 1.65, WebKit 1.65, Chrome (Pixel 7 profile), Safari (iPhone 13 profile); Playwright port `4340`

## 1. Gates

`npm run verify` (the same 20 enforced gates CI runs, e2e included) on the
pushed head `5789500`, run by the pre-push hook (no bypass):

```
verify: ok gate-manifest, canon, canon-self-test, table-integrity,
           bible-tokens-parity, internal-paths, plan-status, typecheck,
           svelte-check, stylelint, selector-diff, unused-css, eslint, knip,
           jscpd, unit, build, font-budget, axe, e2e
  31 skipped
  561 passed (10.5m)
verify: 20 gates green in 822.6s.
```

CI on the same head (run `50612390526`): `verify` pass, `verify-windows` pass,
`axe` pass, `e2e` pass (8m43s, Linux). The plan said 19 gates; the merged tree
enforces 20 (`.github/gates.json`, e2e included by #127). No gate was skipped.

Earlier in the branch's life, a full local run on the first post-B4 tree
(`c2f222a`) also reported 20 gates green (957.4 s; e2e 557 passed).

### Reading-room proof set (four engines, head `b150616`; re-run inside `verify` on `5789500`)

```
npm run e2e -- tests/e2e/detail.spec.ts tests/e2e/detail-media.spec.ts \
  tests/e2e/detail-a11y.spec.ts tests/e2e/keyboard.spec.ts \
  tests/e2e/focus-return.spec.ts tests/e2e/reduced-motion.spec.ts
  4 skipped
  128 passed (1.5m)
```

On the final head `5789500` the same six specs ran inside the 20-gate verify:
e2e `561 passed / 31 skipped` across Chromium, WebKit, mobile-chrome and
mobile-safari.

`tests/e2e/detail.spec.ts` on WebKit alone, `--repeat-each=10`: `90 passed`.
`tests/e2e/cardface.slice.spec.ts` on WebKit (the pre-existing matrix the B4
merge re-exposed): `18 passed`.

`npm run axe`:

```
6 passed (12.9s)
```

### Row → proving spec

| Row | Spec | Scope claimed |
| --- | --- | --- |
| E-BRW-01 | `detail.spec.ts` | Chevrons visible, 44×44, named |
| E-BRW-02 | `detail.spec.ts` | `?solo=1` hides both chevrons |
| E-BRW-03 | `detail-a11y.spec.ts` | Keyboard↔chevron parity only; the swipe half stays blocked |
| E-BRW-04 | `detail-a11y.spec.ts` | Wraps last → first **and** first → last |
| E-BRW-06 | `detail.spec.ts` | 40 px drag navigates; below threshold does not; tap flips |
| E-BRW-07 | `detail.spec.ts` | Superseded clause recorded: the room never scrolls; a vertical drag tilts and changes nothing |
| E-BRW-09 | `detail-a11y.spec.ts` | One announcement per step |
| E-BRW-10 | `detail-a11y.spec.ts` | Focus stays on the `<dialog>` during a step |
| E-BRW-14 | `detail-a11y.spec.ts` | Hint names exactly the implemented inputs |
| E-KBD-06/09 | `keyboard.spec.ts` | Arrows/F/↑↓/Escape without card focus; chevrons Tab + Enter |
| E-FOC-14 | `focus-return.spec.ts` | After two steps, close returns focus to the opening tile, never `<body>` |
| E-RM-06 | `reduced-motion.spec.ts` | Flip is instant, zero animation frames |
| E-DLV-04 | `detail-media.spec.ts` | **JPEG half only**; the WebP half stays unproven |
| E-ORG-01/02 | `detail-media.spec.ts`, `tests/unit/detail-sources.test.ts` | No original request in the journey; no original literal in `src/` |
| E-ORG-03/04 | `detail-media.spec.ts` | Save is the 1600 derivative, one request after click, 1600 long edge, within `DOWNLOAD_MAX_BYTES.jpeg` |
| E-ORG-05 | `detail-media.spec.ts` | **Client half only**: `?view=` is never requested; the 302 is #21 |
| E-LIVE-02/07/11/12 | `detail-a11y.spec.ts` | Regions follow the topmost dialog and come home with node identity |
| E-IMG-02/06/08 | `detail-a11y.spec.ts` | A failed detail image renders the printed frame; no modal |

## 2. Network evidence (the media suite's assertions)

Observed by `tests/e2e/support/images.ts` (`watchRequests`) against a mocked
1200×900 / 1600×1200 synthetic JPEG pair:

- **Detail:** exactly **one** detail response for the whole open-plus-flip
  session; body `≤ DETAIL_MAX_BYTES.jpeg` (**210,000 B**); decoded long edge
  **1200**; no request matching `^https?://[^/]+/photos/(?!derived/|thumbs/|converted/|\.cache/)`
  and no `?view=` request. The assertion is repeated after `f` flips the card.
- **Download:** **zero** download requests before the click; exactly **one**
  browser download after it, suggested filename `elsa-01.jpg`, body
  `≤ DOWNLOAD_MAX_BYTES.jpeg` (**500,000 B**), decoded long edge **1600**, and the
  URL does not contain `detail`.
- **Source gate:** `tests/unit/detail-sources.test.ts` scans `src/App.svelte`,
  the three `Card*.svelte` surfaces and `src/lib/stores/detail.svelte.ts` for an
  original literal, `?view=`, and storage writes. It also proves the scanner
  fails on a synthetic original, alias and storage reference.

Flags are passed as the constant objects from `src/lib/domain/card-renditions.ts`
(`DETAIL_MAX_BYTES`, `DOWNLOAD_MAX_BYTES`), so the suite and the source cannot
drift.

## 3. Focus evidence

```
ok [chromium] E-FOC-14: closing after navigation returns focus to the original
   tile, never body
```

`tests/e2e/focus-return.spec.ts` opens tile `elsa-02`, steps twice (`→`, `→`),
presses Escape, polls `document.activeElement[data-focus-id] === "elsa-02"`, and
asserts `document.activeElement !== document.body`. The shipped focus rows
(E-FOC-01/02/03/06/07/08/15) still pass in the same run; the deep-link row
(E-FOC-08) is in `detail.spec.ts`.

## 4. Red evidence per row (owning task)

Each row's failing run lives in the task that implemented it; this table is the
pointer, not a re-run.

| Row / gate | Owning task | Red command | Red output |
| --- | --- | --- | --- |
| E-LIVE-02/07/11/12 | 1 | `npm run e2e -- tests/e2e/detail-a11y.spec.ts -g "both regions follow" --project=chromium` | `expect(...).toBe(true)` received `false` (regions outside `dialog[open]`) |
| Announce/label unit rows | 2 | `npx vitest run tests/unit/card-announce.test.ts` | module not found |
| Renditions / no-original unit | 3 | `npx vitest run tests/unit/card-renditions.test.ts` | module not found; placeholders absent |
| Gesture ladder | 4 | `npx vitest run tests/unit/card-gesture.test.ts` | module not found |
| Share ladder | 5 | `npx vitest run tests/unit/card-share.test.ts` | module not found |
| U-KEYS-01…04 | 6 | `npx vitest run tests/unit/keys.test.ts` | 2 failed (card rows absent) |
| Store session | 7 | `npx vitest run tests/unit/detail-store.test.ts` | module not found |
| Deep link + `data-card-id` | 8 | `npm run e2e -- tests/e2e/detail.spec.ts -g "deep link|unknown id" --project=chromium` | no `data-card-id` |
| Flip / back / tilt | 9 | `npm run e2e -- ... -g "one toggle button|E-RM-06|flipped exhibit"` | no `role="button"`, no back face |
| Gestures / image error | 10 | `npm run e2e -- ... -g "E-BRW-06|failed detail image"` | no pointer ladder; broken `<img>` |
| Shell rows | 11 | `npm run e2e -- ... -g "chevrons|fits 320|E-LIVE|E-KBD-06|parity|E-FOC-14"` | no chevrons/actions/status/key map |
| Media proof | 12 | `npm run e2e -- tests/e2e/detail-media.spec.ts --project=chromium` | no harness; static WebP served without rung assertions |

## 5. Unverified / deliberately out of scope

- **E-DLV-04 WebP half** — the suite proves the JPEG fallback; no WebP fixture is
  committed and the production encoder's WebP output is not exercised here.
- **E-ORG-05 302 half** and **E-ORG-06 run-wide delivery heuristic** — the PHP
  runtime, owned by #21. B6 proves the client never renders or requests `?view=`.
- **E-BRW-05** (vertical page scroll) and **E-BRW-07's page-scroll clause** —
  superseded: the dialog is `overflow: hidden` and the room never scrolls, so the
  page-scroll half is not applicable. E-BRW-07 is claimed for the clause that
  still holds (vertical drag tilts, never navigates).
- **E-BRW-08** (Back does not close) — contradicted by the shipped
  `focus-return.spec.ts` and by this plan's `popstate` close; not claimed.
- **E-BRW-11** (all three inputs under reduced motion): the arrow-key
  no-page-scroll clause is covered by `reduced-motion.spec.ts` (B7); the full
  touch/chevron halves are not claimed. **E-BRW-12** (`page.touchscreen`) and
  **E-BRW-13** (progress UI) — not claimed.
- **Screen-reader pass** — `NOT ASSESSED`. Every live-region row above is a DOM
  or text assertion; axe cannot judge whether a message was spoken. No VoiceOver
  or NVDA pass was run in this ticket (ADR-0010 §8's standing reservation).
- **B4 pack theatre (#15)** merged into `main` as `e5ce829` and into this
  branch at `3b4f6d4`. B6 wires the seam at `0f2d25e`: a settled pack card opens
  the reading room for that card over the pack, and the reading room renders
  `#open-another` ("Noch ein Pack") which closes the card and dispatches
  `pack:open-request` (`source: "lightbox"`). Nested layer-stack relocation is
  covered in `tests/e2e/pack-a11y.spec.ts`; B4's pack specs, `verify` and `axe`
  pass on the merged tree.

## 6. Rulings recorded in the ledger

- The keyboard resolver was **extended**, not replaced: B5's grid scope survives
  (`inGrid`/`hasPhotos`), and the card scope adds flip/navigate/tilt plus the
  ADR-0010 A-1 `Enter`/`Space` exhibit row.
- Three rarity keys already shipped; the 16 missing deck keys were added rather
  than duplicated.
- `CataloguePhoto` gained optional `detail`/`download` URLs and a `rarityOverride`
  (ADR-0004's `rarity` field), so the manifest → `renditions` seam is real.
- B6 e2e specs install a four-card Elsa mock catalogue; the preview serves no
  manifest. This changes only test setup, never a product route.
- `?solo=1` narrows the shipped list for E-BRW-02; #16 removes it.
- The dialog's accessible name is the composed open line (`card-detail` §12);
  the exhibit's own name is the card's reading order plus the back-face text, so
  WCAG 2.5.3 "label in name" holds and axe's `label-content-name-mismatch` passes
  on both faces.
- The slot fade uses `--elsa-dur-fade` (140 ms) because the motion sheet has no
  150 ms token; the plan's 150 ms is a ceiling, not a new token.

## 7. Post-push integration and flake hardening

- **B4 merge (`3b4f6d4`).** `announcer.svelte.ts`: B4 had added a simple
  `follow`/`release`; B6's `LayerStack` version is a strict superset (topmost
  dialog, optional `release(dialog)`, idempotent home return) and keeps B4's
  call sites working. `CardFace.svelte`: B4's `nameAs`/`compact`/`id` combined
  with B6's flip wrapper, pointer ladder, image error and the shared plate
  snippet. `App.svelte`: B4's pack route, `pack:open-request` listener,
  `openPack(source, opener)`, `requestPack`, `handlePackClosed`, `anotherPack`,
  `packToCollection` and `<PackTheatre>` sit beside B6's detail store; the old
  `selectedId`/`activateCard`/`handleClosed` remain deleted.
- **Flip wrapper only where flippable (`9e8c373`).** Non-flippable cards render
  the exact pre-B6 plate DOM through `{#snippet plateBody()}`; the flip wrapper
  and its 3D context exist only on the reading-room exhibit. This removed the
  slice-page overflow that CI reported on Linux WebKit.
- **Foil glint clip (`fe2a1dc`).** `.foil-glitter { overflow: hidden }`: a frame
  of the infinite glint sweep could translate outside the card at a viewport
  edge and widen the page's scroll area. Clipping at the foil layer keeps the
  glow pseudo-element and the flip context intact.
- **Gesture decision (`b150616`).** The flip is decided at `pointerup` (tap →
  flip, tilt → nothing more, ≥ 40 px dominant horizontal → navigate); pointer
  `click` events are ignored, and `click` with `detail === 0` (keyboard/AT
  activation) flips. A late synthetic click from a drag can no longer flip the
  next card. `suppressClick` was removed.
- **Test determinism.** `cardface.slice.spec.ts` awaits `document.fonts.ready`
  before measuring (`3639dd8`). `detail-a11y.spec.ts` polls the regions' home
  after close because the native `close` event is queued after `[open]` is
  removed (`c2f222a`). `detail.spec.ts` E-BRW-06 places the tap assertions
  between the two raw mouse gestures: Playwright WebKit can coalesce a drag's
  `pointerup` with the next synthetic `pointerdown` when injected back to back
  (observed at document level as missing events, not a classification error);
  the same assertions in that order passed WebKit `--repeat-each=20` in the
  probe and `--repeat-each=10` for the whole spec.
- **CI history on this PR.** First run (`95b7fd6`): verify, verify-windows and
  axe passed; e2e failed only on the Linux-WebKit `cardface.slice` overflow
  rows that `9e8c373` + `fe2a1dc` fix. Later local full runs surfaced the same
  class plus two WebKit test races, all addressed above. Final run on `5789500`
  (run `50612390526`): all four checks pass.
- **Second main merge (`5789500`, #156 + #158 + plans).** `collection-cards.ts`
  and `manifest.ts` keep B6's `renditionsOf` / `rarityOverride` / `detail` /
  `download` beside #158's editorial fields, serial, keyword and `total`
  parameter; `dictionary.ts`'s auto-merged duplicate `card.stats.label` was
  removed. #158 made real cards carry stats, which exposed one more axe
  `label-content-name-mismatch`: `visibleVirtual` joins adjacent stat spans
  without whitespace (`85Ruhe`). A non-breaking space inside `.stat-key` and
  `.stat-value` makes the visible tokens match the composed exhibit name
  (`{" "}` is rejected by `svelte/no-useless-mustaches`; a literal trailing space
  is trimmed). `npm run axe` on the merged tree: `7 passed`.
- **Docs-only commits** after the verified head (`ece5f13` before the second
  merge) change markdown only; their pushes ran the doc gates (tables, paths,
  canon, plan-status) and the full verify ran on the code head they follow.

## 8. Review B1–B7 closure (`0f2d25e`)

B1 (centred dialog, `margin: auto`) and B2 (translucent scrim token) landed in
`1a23a3a` before this pass. The remaining review blockers on `d5d36ae`:

| Finding | Fix | Proof |
| --- | --- | --- |
| B3 halo + ground shadow | `CardDialog.svelte` `.card-dialog__halo` / `.card-dialog__ground-shadow`, tokens `--elsa-gradients-halo`, `--elsa-gradients-ground-shadow`, `--elsa-blurs-halo`, `--elsa-card-halo-opacity`, `--elsa-card-ground-opacity`; `aria-hidden`, static under reduced motion | `detail.spec.ts` "decorative halo and ground-shadow dressing"; `reduced-motion.spec.ts` E-RM-03 static layers |
| B4 `P` over any dialog | `App.svelte` restores `document.querySelector("dialog[open]")` guard (reset, pack, detail) | `pack-a11y.spec.ts` "E-KBD-02: P is a no-op while any dialog is open" |
| B5 settle on navigation / deep link | `detail.svelte.ts` step port settles after seen mark and navigation line; `App.svelte` deep-link opens before settle; `openCard` uses the store's single `markSeen` | `detail-store.test.ts` order row; `detail.spec.ts` navigation + deep-link completion/sets rows |
| B6 pack seam | `PackTheatre.svelte` passes `onactivate`; `App.svelte` `openPackCard` opens detail over the pack; `CardDialog.svelte` `#open-another` closes then dispatches `pack:open-request`; listener registered on every product route; nested restart closes/reopens the parent pack | `pack-a11y.spec.ts` settled pack card + "Noch ein Pack" over pack; `detail.spec.ts` "Noch ein Pack" |
| B7 reduced-motion arrows | `App.svelte` card scope preventDefaults `ArrowUp`/`ArrowDown` even when solver returns null | `reduced-motion.spec.ts` E-BRW-11 no page scroll |
| Debt | duplicate `card.stats.label` union member removed; failed-photo reset keyed to `model.id` only (tilt step keeps printed frame); duplicate screen-reader bullet removed | `detail-a11y.spec.ts` failed-image tilt request still 1 |
