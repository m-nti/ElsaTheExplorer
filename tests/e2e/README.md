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

- **CI status:** `axe` is an enforced gate (green). `e2e` is **pending** (#127):
  the #81 metric-matched Chivo fallback measures 11 px wider and CLS 0.044 on
  ubuntu-latest, so the four-project suite is green on Windows but not yet
  red-free in CI. The suite is not skipped or narrowed to hide that; #127 owns
  the platform measurement and the fix.
- **Port**: `ELSA_E2E_PORT` overrides 4173.
- **Server reuse is off** unless `PLAYWRIGHT_REUSE_SERVER=1`. A foreign listener
  therefore fails the run instead of answering with another worktree's `dist/` —
  the false green recorded on #24 (two worktrees shared 4173 on #26).
- Browsers: `npx playwright install --with-deps chromium webkit` (CI does this).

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
| `journey.spec.ts` | E-JRN-01, 02 (CTA enters the binder), 06, 08, 10, 13, 14; E-DLV-02 tile byte ceiling |
| `keyboard.spec.ts` | E-KBD-01, 03, 04, 05, 07, 08, 10 (shipped journey) |
| `reduced-motion.spec.ts` | E-RM-02, 03, 05 (reset announcement), 08, 09 |
| `focus-return.spec.ts` | E-FOC-01/02/03/06/07/08 in `focus-return.spec.ts` and `reset.spec.ts`; E-FOC-10/11 in `reset.spec.ts`; E-FOC-14/15 here |
| `overflow.spec.ts` | E-OVF-01, 02, 03, 04, 05, 06, 07, 08, 09, 12 |
| `a11y.axe.spec.ts` | E-AXE-01, 03, 04, 06, 07, 08 |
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
| §6.1 journey | E-JRN-02 (pack open), 03–05 (reveal), 09 (progress after reveal), 11 (language switch UI), 12 (reload persistence) | #15, #16 |
| §6.2 keyboard | E-KBD-02 (`P`), 06 (flip/tilt keys), 09 (chevrons) | #15, #17 |
| §6.3 reduced motion | E-RM-01 (reveal timing), 05 (pack/summary/restart announcements), 06 (flip), 07 (progress fill), 10 (sound state) | #15, #16, #17 |
| §6.4 focus matrix | E-FOC-04/05 (mid-reveal), 09 (another pack), 12 (Diplom), 13 (language/view toggle re-anchor) | #15, #18, #16 |
| §6.5 manifest errors | E-ERR-01…13 | #14 |
| §6.6 image errors | E-IMG-01…08 | #14, #17 |
| §6.7 overflow | `max-strings.json` fixture (E-OVF-01…06 at longest permitted strings) | #14 |
| §6.8 browse | E-BRW-01…14 (chevrons, arrow keys, pointer swipe) | #17 |
| §6.10 axe | E-AXE-02 (pack surface), E-AXE-05 (empty/error states) | #15, #14 |
| §6.12 PWA | E-PWA-01…12 | #19 |
| §7 delivery | E-DLV-03/04 (pack/detail rungs), E-ORG-01…10 | #17, #21 integration |

## Evidence

`reports/playwright-html` (HTML) and `reports/playwright.xml` (JUnit) are
produced by every run; CI uploads them as `playwright-report`.
