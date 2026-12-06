# B6 — Reading room: verification evidence (#17)

- **Ticket:** [#17 [B6] Reading room: detail, flip, share](https://github.com/m-nti/Elsa-the-Explorer/issues/17)
- **Plan:** `docs/superpowers/plans/2026-12-06-b6-reading-room.md`
- **Branch / base:** `feat/b6-detail` from `origin/main` `08c9b72` (B3 + B5 merged)
- **Evidence head:** `a655c46` (the gate-fix commit; the evidence commit follows it)
- **Date:** 2026-12-06
- **Engines:** Chromium 1.65, WebKit 1.65, Chrome (Pixel 7 profile), Safari (iPhone 13 profile); Playwright port `4340`

## 1. Gates

`npm run verify` (the same 20 enforced gates CI runs, e2e included):

```
verify: ok gate-manifest, canon, canon-self-test, table-integrity,
           bible-tokens-parity, internal-paths, plan-status, typecheck,
           svelte-check, stylelint, selector-diff, unused-css, eslint, knip,
           jscpd, unit, build, font-budget, axe, e2e
verify: 20 gates green in 723.3s.
```

The plan said 19 gates; the merged tree enforces 20 (`.github/gates.json`, e2e
included by #127). No gate was skipped.

### Reading-room proof set (four engines)

```
npm run e2e -- tests/e2e/detail.spec.ts tests/e2e/detail-media.spec.ts \
  tests/e2e/detail-a11y.spec.ts tests/e2e/keyboard.spec.ts \
  tests/e2e/focus-return.spec.ts tests/e2e/reduced-motion.spec.ts
  4 skipped
  128 passed (2.5m)
```

The four skips are the axe suite's own non-Chromium skip (that suite is not part
of this list) and the pre-existing WebKit tab-order skip in `keyboard.spec.ts`.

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
- **E-BRW-11** (all three inputs under reduced motion), **E-BRW-12**
  (`page.touchscreen`), **E-BRW-13** (progress UI) — not claimed.
- **Screen-reader pass** — `NOT ASSESSED`. Every live-region row above is a DOM
  or text assertion; axe cannot judge whether a message was spoken. No VoiceOver
  or NVDA pass was run in this ticket (ADR-0010 §8's standing reservation).
- **B4 `pack:open-request`** — #15 is not merged; B6 renders no "Noch ein Pack"
  control and consumes no pack event. The seam is unchanged.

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
