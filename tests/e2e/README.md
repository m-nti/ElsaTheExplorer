# End-to-end suite (Playwright 1.65)

The suite runs against the **built** app (`vite preview`), never the Vite dev
server. `npm run e2e` builds first (`pree2e`); CI runs the same script in its own
job (gates 7–8, `docs/test-plan.md` §8.1).

## Run

```bash
npm run e2e                     # four projects, port 4173
ELSA_E2E_PORT=4199 npm run e2e  # per-worktree port
npm run axe                     # Chromium only, a11y.axe.spec.ts
```

- **CI status:** both browser gates are **enforced**. `axe` (Chromium) and `e2e`
  (all four projects) run in CI on `ubuntu-latest`; #127 measured the Linux platform
  rather than arguing about it (see `docs/audits/m1-lcp-fetch.md` §127) and fixed the
  two defects it found: the Ultra fallback was dead there (`local("Georgia")` does not
  resolve through fontconfig aliases) and FreeType hinting, not the face, produced the
  11 px Chivo residual. Chromium runs unhinted so the metric assertion measures
  advances rather than the pixel grid; the CLS rows are unchanged.
- **Port**: `ELSA_E2E_PORT` overrides 4173.
- **Server reuse is off** unless `PLAYWRIGHT_REUSE_SERVER=1`. A foreign listener
  therefore fails the run instead of answering with another worktree's `dist/` —
  the false green recorded on #24 (two worktrees shared 4173 on #26).
- **Repeat runs on Windows**: `npm run preview` starts `vite preview` as a
  grandchild, and a run that is killed can leave it listening. Playwright then fails
  loudly with "Port … is already in use" (never a false green). Kill the listener
  (`Get-NetTCPConnection -LocalPort 4199` → `Stop-Process`) or set a fresh
  `ELSA_E2E_PORT` before running again.
- Browsers: `npx playwright install --with-deps chromium webkit` (CI does this).
- `retries: 1` under CI only. A retried pass still shows as "flaky" in the report;
  local runs never retry, so a flake is visible here first.

## Determinism rules

- No `page.waitForTimeout`; ESLint rejects it in `tests/e2e/**`.
- `keyboard.spec.ts` may not call pointer helpers; ESLint rejects `.click()`,
  `.tap()`, `.hover()`, `.dragTo()` and `.dblclick()` in that file.
- Fixed `de-DE`, `Europe/Berlin`, `dark`; fresh context per test.
- Geometry assertions wait on `settleFiniteAnimations` (infinite foil glint
  excluded), not on a clock.
- Route/URL assertions use `expect.poll`; the browser commits navigation
  asynchronously, and a one-shot read is a flake.

## Covered here

| Spec | Plan rows (shipped subset) |
| --- | --- |
| `journey.spec.ts` | E-JRN-01, 06, 08, 10, 13, 14; E-DLV-02 tile byte ceiling (**placeholder image only** — real-photo rungs need #14) |
| `keyboard.spec.ts` | E-KBD-04, 05, 06, 07, 08, 09, 10 (shipped journey; 06/09 = arrows/F/↑↓/Escape without card focus, chevrons Tab+Enter) |
| `reduced-motion.spec.ts` | E-RM-02, 03, 05 (reset announcement), 06 (flip is an instant swap), 08, 09 |
| `focus-return.spec.ts` | E-FOC-01/02/03/06/07/08 in `focus-return.spec.ts` and `reset.spec.ts`; E-FOC-10/11 in `reset.spec.ts`; E-FOC-14 (step then close returns to the opening tile) and E-FOC-15 here |
| `detail.spec.ts` | E-BRW-01/02 (chevrons 44 px, hidden on one card), 06 (gesture ladder), 07 (superseded: vertical drag tilts, never navigates, never scrolls), E-FOC-08/E-JRN-13 (deep link + close), E-OVF (320×480), E-LIVE-09/13 (share success/failure) |
| `detail-media.spec.ts` | E-DLV-04 (**JPEG half**), E-ORG-01/02 (no original request), E-ORG-03/04 (1600 save derivative, one request after click), E-ORG-05 (**client half**) |
| `detail-a11y.spec.ts` | E-LIVE-02/07/11/12 (region relocation + node identity), E-IMG-02/06/08 (failed image → printed frame), E-BRW-03 (**keyboard↔chevron half**)/04/09/10/14 |
| `overflow.spec.ts` | E-OVF-01, 02, 03, 04, 05 (200 % = 640 CSS px at DPR 2), 07, 08, 09, 12 |
| `a11y.axe.spec.ts` | E-AXE-01 (**DE only**; EN needs the language switch, #16), 03, 04, 06, 07, 08, 14 (binder, **DE only**) |
| `binder.spec.ts` | B5 collection: flat default, rooms in canonical order, derived counts, tile states, frame/chase/chip, toggle announcement, roving grid, milestone journey, reduced motion, overflow, structure |
| `lcp.spec.ts` | E-DLV-02, 09, 10, 16 (pre-existing) |
| `reset.spec.ts` | E-RST-01…10 (pre-existing) |
| `binder-alt.spec.ts` | tile alt text and state name (pre-existing) |

## Not implementable in this build

These are **not** skipped or `fixme`'d: a skipped case would let the gate report a
pass it never earned. They are recorded here and tracked in **#124**. Blocking
surfaces: #14 entrance/manifest, #15 pack theatre, #16 collection/persistence, #17
detail, #18 meta, #19 PWA.

| Plan section | Missing rows | Blocked by |
| --- | --- | --- |
| §6.1 journey | E-JRN-02 (pack open: opening state, disabled trigger, re-entry lock), 03–05 (reveal), 09 (progress after reveal), 11 (language switch UI), 12 (reload persistence) | #15, #16 |
| §6.2 keyboard | E-KBD-01 (skip link "Direkt zum Pack" — none exists; the CTA is the first stop today), E-KBD-02 (`P`), 03 (full sequence: stage trigger → pack row → tiles → toggles → reset; the shipped order is CTA → reset → tiles with DOM = visual order) | #14, #15, #16 |
| §6.3 reduced motion | E-RM-01 (reveal timing), 05 (pack/summary/restart announcements), 07 (progress fill), 10 (sound state) | #15, #16 |
| §6.4 focus matrix | E-FOC-04/05 (mid-reveal), 09 (another pack), 12 (Diplom), 13 (language/view toggle re-anchor) | #15, #18, #16 |
| §6.5 manifest errors | E-ERR-01…13 | #14 |
| §6.6 image errors | E-IMG-01, 03, 04, 05, 07 (02/06/08 ship in `detail-a11y.spec.ts`) | #14 |
| §6.7 overflow | E-OVF-06 (card zones at max strings; the `max-strings.json` fixture belongs to the manifest layer, so the suite measures the shipped strings) | #14 |
| §6.8 browse | E-BRW-05 (vertical-dominant page scroll — superseded: the room never scrolls), 08 (Back does not close — contradicted by the shipped `focus-return.spec.ts` and this build's `popstate` close), 11 (all three inputs under reduced motion), 12 (`page.touchscreen`), 13 (progress UI); the swipe half of 03 | superseded rows; see #17 |
| §6.10 axe | E-AXE-01 EN half (no language switch), E-AXE-02 (pack surface), E-AXE-05 (empty/error states), E-AXE-09 (best-practice rules, outside the WCAG tag set) | #15, #14, #16 |
| §6.12 PWA | E-PWA-01…12 | #19 |
| §7 delivery | E-DLV-02 real-photo rungs (the suite measures the placeholder), E-DLV-03 (pack rung), E-DLV-04 **WebP half**, E-ORG-05 **302 half**, E-ORG-06 run-wide heuristic | #14, #15, #21 |

## Evidence

`reports/playwright-html` (HTML) and `reports/playwright.xml` (JUnit) are
produced by every run; CI uploads them as `playwright-report`.
