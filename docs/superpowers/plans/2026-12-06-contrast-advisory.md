# WCAG Contrast Advisory Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep the contrast measurements and the report visible, but stop them from blocking the build (owner decision 2026-12-06).

**Architecture:** The contrast library (`assertContrastPairs`) keeps its contract; only the palette-compliance assertions and axe's `color-contrast` rule move from blocking to report-only. The maths tests, the negative tests and every non-contrast axe rule stay blocking.

**Tech Stack:** Vitest, Playwright + axe-core, TypeScript 7, Panda tokens.

**Spec:** #156 (owner decision), `design/accessibility-requirements.md`, `AGENTS.md`.

## Global Constraints

- `assertContrastPairs` still throws on a bad pair — the library contract is unchanged.
- The maths tests, threshold-boundary tests and legacy-rejection tests stay blocking.
- axe: only `color-contrast` becomes advisory; roles, names, structure, targets and focus stay blocking.
- No dependency, no new token, no visual change.
- Record the decision in `docs/decisions.md`, `design/accessibility-requirements.md` and `AGENTS.md`.

## Review Focus

- **A silently green gate** — a failing palette must still print its failures, or the report is worthless.
- **A weakened library** — `assertContrastPairs` must still throw in its own tests.
- **Over-broad axe waiver** — only the `color-contrast` rule id is filtered, never `impact === "serious"` wholesale.
- **Stale docs** — a doc still saying "fails the build" is a lie once this lands.
- **Reduced coverage** — the structural checks (one id per pair, no literals in `src/`) must remain assertions.

---

### Task 1: Token gate becomes a report

**Files:**
- Modify: `tests/unit/contrast.test.ts`

**Interfaces:**
- Consumes: `evaluateContrastPairs(contrastPairs)` from `$lib/domain/contrast`.
- Produces: `reportAdvisory(label, failures)` printing `[contrast advisory] …`; no assertion on palette ratios.

- [ ] **Step 1: Write the failing expectation** — temporarily set a pair to `#756e7d` and confirm the current test fails.
- [ ] **Step 2: Replace the production assertions** with `reportAdvisory(...)` calls; keep `expect(contrastPairs.length).toBeGreaterThan(30)` and every structural test.
- [ ] **Step 3: Run** `npx vitest run tests/unit/contrast.test.ts` — expected PASS with the advisory lines printed.
- [ ] **Step 4: Commit** `test(#156): report token contrast without failing the suite`.

### Task 2: axe colour contrast becomes advisory

**Files:**
- Modify: `tests/e2e/support/a11y.ts`

**Interfaces:**
- Produces: `ADVISORY_RULES = new Set(["color-contrast"])`; `analyzeA11y` logs advisories; `blockingViolations` filters the advisory ids.

- [ ] **Step 1: Write the failing expectation** — inject a `color-contrast` violation into `blockingViolations` and confirm it currently returns it.
- [ ] **Step 2: Filter it and log it** in `analyzeA11y`.
- [ ] **Step 3: Run** the axe spec on a surface with a known contrast failure; expected PASS with a `[contrast advisory]` line.
- [ ] **Step 4: Commit** `test(#156): axe color-contrast is advisory`.

### Task 3: Record the decision

**Files:**
- Modify: `docs/decisions.md`, `design/accessibility-requirements.md`, `AGENTS.md`

- [ ] **Step 1: Add D-10** with the owner decision, date and scope.
- [ ] **Step 2: Update the Standard-tier note** to say the target stays 4.5:1 while the gate is advisory.
- [ ] **Step 3: Update the enforcement-belt line** in `AGENTS.md`.
- [ ] **Step 4: Run** the doc gates and commit `docs(#156): record the contrast decision`.

---

## Self-Review

- Spec coverage: the token gate, axe and the docs are all covered.
- Step scan: each step names the file and the command.
- Type consistency: `reportAdvisory` takes `{id, ratio, minimum}` — matches `ContrastFailure`.
- Review Focus: each line has the task/test that pins it.
- Proportion: three tasks, one file each.
