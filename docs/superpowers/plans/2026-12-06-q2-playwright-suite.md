# Q2 Playwright Suite Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Land the #24 end-to-end suite for the surface that ships today, deterministically, and wire the `e2e` and `axe` gates only when they are green in CI.

**Architecture:** Playwright specs live in `tests/e2e/`, share helpers from `tests/e2e/support/`, and run against the built app through `vite preview`. The port and server-reuse policy are configurable so a worktree can never test a sibling worktree's `dist/`. Cases whose surfaces are not built yet (pack theatre, detail browsing, manifest error states, PWA) are recorded in `tests/e2e/README.md` with their blocking tickets, not faked as skips.

**Tech Stack:** Playwright 1.65.1, `@axe-core/playwright` 4.14.1, Vite 8.3.8 preview, Node 26, GitHub Actions.

**Spec:** `docs/test-plan.md` §6, §7 (tile byte assertions), §8 gates 7–8; `docs/adr/ADR-0010` (focus), `docs/adr/ADR-0006` (test/CI layout).

## Global Constraints
- No fixed sleeps: `page.waitForTimeout` is banned by ESLint in `tests/e2e/`; waits are web-first assertions, `expect.poll`, `getAnimations()` or a concrete condition.
- Fixed locale `de-DE`, timezone `Europe/Berlin`, colour scheme `dark`, fresh context per test.
- No `--if-present`, `|| true`, `continue-on-error`, `test.fixme` or `test.skip` used to make a red case green. `test.skip` only names an engine capability that does not exist (Layout Instability API).
- The suite must pass in all four projects: `chromium`, `webkit`, `mobile-chrome`, `mobile-safari`.
- `axe` runs on Chromium only; `e2e` runs all four.
- Canon vocabulary and the water ruling apply to every string the suite adds.
- Port 4173 is not assumed free: `ELSA_E2E_PORT` overrides it and server reuse is off by default.

## Review Focus
- **A green run against another worktree's build** (issue #24 comment): a stale server on the pinned port made #26 report a false pass. Pinned by `playwright.config.ts` reuse-off + per-run port, and by `tests/e2e/README.md`.
- **Focus returning to `<body>` for one frame** before the microtask restore: pinned by the `E-FOC-15` rAF test in `focus-return.spec.ts`.
- **Tab order drifting from visual order** when the grid reflows: pinned by `keyboard.spec.ts` (DOM index equals sorted rect order at every project viewport).
- **A dialog that grows past the viewport at 320 px** or clips its close control: pinned by `overflow.spec.ts` at the eight portrait/landscape rows.
- **An axe regression introduced by a dialog** (duplicate landmark, heading order): pinned per surface in `a11y.axe.spec.ts`.
- **A keyboard spec that starts using the pointer**: banned mechanically in `eslint.config.js` for that file.

---

### Task 1: Deterministic harness and shipped-surface journey

**Files:**
- Create: `tests/e2e/support/app.ts`
- Create: `tests/e2e/journey.spec.ts`
- Modify: `playwright.config.ts` (port env, reuse off, per-worktree note)

**Interfaces:**
- `CARDS: readonly { id, name, rarity, alt }[]`; `tile(page, id)`, `cardDialog(page)`, `resetDialog(page)`
- `focusId(page): Promise<string | null>`
- `watchPageErrors(page): { errors: string[] }`, `expectNoPageErrors(collected)`
- `settleFiniteAnimations(page): Promise<void>` — infinite ambience excluded
- `tabStops(page, count): Promise<FocusStop[]>` where `FocusStop = { tag, id, label, inDialog }`

- [ ] **Step 1: Write the failing journey test.** One linear test: `lang=de`, title, h1, four tiles with name+number+state, CTA enabled, image bytes within the tile ceiling, CTA focuses the first tile, Enter opens the card with its accessible name and intrinsic rarity, tile reads `gesammelt`, `?photo=` set, Escape closes and returns focus, deep link `?photo=elsa-03` opens the common card, no console errors. Run: `ELSA_E2E_PORT=4199 npx playwright test tests/e2e/journey.spec.ts --project=chromium`. Expected: FAIL (page object/helper missing).
- [ ] **Step 2: Implement the helpers + config.** Port from `ELSA_E2E_PORT` (default 4173), `reuseExistingServer` only when `PLAYWRIGHT_REUSE_SERVER=1`, preview command carries the port. Run again. Expected: PASS.
- [ ] **Step 3: Commit** `test(#24): journey spec against the shipped surface`.

### Task 2: Keyboard-only, reduced motion, focus matrix

**Files:**
- Create: `tests/e2e/keyboard.spec.ts`
- Create: `tests/e2e/reduced-motion.spec.ts`
- Modify: `tests/e2e/focus-return.spec.ts`
- Modify: `eslint.config.js`

**Interfaces:**
- `focusAppearance(page)` → `{ outlineStyle, outlineWidth, outlineOffset, contrast, rect }` for the active element
- ESLint: `no-restricted-syntax` bans `.waitForTimeout(` in `tests/e2e/**` and pointer helpers in `keyboard.spec.ts`

- [ ] **Step 1: RED.** Add the three specs asserting: first Tab lands on the CTA; DOM tab order equals visual order; every control has a 2 px outline, ≥2 px offset, ≥3:1 ring; focus never lands on `<body>` after an action; dialogs keep every stop inside the dialog or the document; `R` never resets; reduced motion leaves zero running animations, static foil, live preference changes, content parity, reset announcement; the close microtask restores before the next rendered frame. Run each file on Chromium. Expected: FAIL where the harness/assertion is new, PASS where existing behaviour already holds — record which.
- [ ] **Step 2: GREEN.** Add only the helpers the failures need. Run both files in all four projects.
- [ ] **Step 3: Seed the failure.** Remove `queueMicrotask(() => focusReturn.restore("card"))`; run `focus-return.spec.ts`; expected FAIL naming body/opener. Restore. Then remove the close button's `aria-label`; run `a11y.axe.spec.ts`; expected FAIL `button-name`. Restore.
- [ ] **Step 4: Commit** `test(#24): keyboard, motion and focus matrix, with seeded failures proven`.

### Task 3: Overflow matrix and axe gate

**Files:**
- Create: `tests/e2e/overflow.spec.ts`
- Create: `tests/e2e/a11y.axe.spec.ts`
- Create: `tests/e2e/support/a11y.ts`
- Modify: `package.json`, `package-lock.json` (`@axe-core/playwright` pinned)

**Interfaces:**
- `analyzeA11y(page)` — AxeBuilder, tags `wcag2a wcag2aa wcag21a wcag21aa wcag22aa`
- `targetSizes(page)` → visible buttons' rects

- [ ] **Step 1: RED** overflow at 320×568 (document width, close button 44×44 inside, card zones not scrolling) and axe on the three shipped surfaces. Expected: FAIL until the helper exists; record any real finding before "fixing" it.
- [ ] **Step 2: GREEN** the 12-row matrix and the three axe surfaces; `axe` is Chromium-only with a named engine skip.
- [ ] **Step 3: Commit** `test(#24): overflow matrix and axe audit`.

### Task 4: Gates, CI job, and coverage record

**Files:**
- Modify: `.github/gates.json`, `.github/workflows/ci.yml`, `package.json`
- Create: `tests/e2e/README.md`
- Modify: `README.md`, `tests/README.md`

**Interfaces:**
- npm scripts `e2e` (`playwright test`) and `axe` (`playwright test tests/e2e/a11y.axe.spec.ts --project=chromium`), each with a `pre*` build
- CI job `e2e`: install, browsers, `npm run e2e`, `npm run axe`

- [ ] **Step 1:** Run `npm run e2e` and `npm run axe` on the merged tree; paste pass counts per project.
- [ ] **Step 2:** Only if green: move `e2e` and `axe` from `pending` to `enforced`; add the bare `run: npm run <script>` steps. If a project is red, leave the gate pending and record the failing project and reason in the PR.
- [ ] **Step 3:** Record blocked case IDs (6.1 pack rows, 6.2 pointer/pack rows, 6.5/6.6 errors, 6.8 browse, 6.12 PWA) with tickets `#14 #15 #16 #17 #19` in `tests/e2e/README.md`; file the follow-up issue.
- [ ] **Step 4:** `npm run verify` on the final tree; commit `ci(#24): wire e2e and axe gates`; push; open the PR with `Closes #24`.

## Self-Review
- Spec coverage: §6.1/6.2/6.3/6.4/6.7/6.10 are implemented for the shipped surface; §6.5/6.6/6.8/6.12 are recorded as blocked with tickets, because their surfaces do not exist in this build. §7 tile bytes are asserted by the existing `lcp.spec.ts`, now inside the gate.
- Type consistency: helpers are defined once in `support/` and imported by every spec; no spec-local duplicate.
- Review Focus lines each map to a named test in Tasks 1–3.
