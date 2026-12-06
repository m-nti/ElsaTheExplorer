# Q2b Playwright Completion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close #124 by adding the `docs/test-plan.md` §6 cases that no surface ticket owns, wiring them into the existing four-project `e2e` gate and the `pwa` project, and leaving the coverage table in `tests/e2e/README.md` with no blocked row that Wave-2 can clear.

**Architecture:** This ticket writes glue and error-state specs, not product surfaces. Pack, detail, meta and PWA cases are authored by their own plans (`2026-12-06-b4-pack-theatre.md`, `-b6-reading-room.md`, `-b7-meta.md`, `-b8-hardening-pwa.md`); #124 owns the rows that cross those surfaces (the one linear journey, the full keyboard path, the focus chain, progress and sound under reduced motion), the two error matrices that no surface owns, the max-strings overflow fixture, the remaining pointer and history rows, and the axe rows for pack and error. A single coverage-ledger test turns the ticket's definition of done into a machine check over `tests/e2e/README.md`.

**Tech Stack:** Playwright 1.65.1, `@axe-core/playwright` 4.14.1, Vite 8.3.8 preview, Vitest 5.1.1 (the coverage ledger), Node 26.

**Spec:** `docs/test-plan.md` §6.1–§6.12, §7.2–§7.3, §8.1 gates 7–8, §9; `docs/adr/ADR-0010-accessibility-runtime.md`; `tests/e2e/README.md`; the four surface plans named above; ticket #124.

## Global Constraints

- **No feature work.** If a row needs an affordance the app does not render, file a defect against the surface's ticket and leave the row blocked with that ticket's number. A row is never `fixme`d, `skip`ped or written as an always-red test to make the coverage table look complete.
- **No fixed sleeps:** `page.waitForTimeout` is banned by ESLint in `tests/e2e/**`; waits are web-first assertions, `expect.poll`, `getAnimations()` or a concrete condition. `keyboard.spec.ts` may not call pointer helpers.
- **Four projects:** `chromium`, `webkit`, `mobile-chrome`, `mobile-safari`. `axe` runs Chromium only by design. A new case that cannot run on an engine names the engine capability that is missing; it does not silently skip.
- **Fresh context per test**, fixed `de-DE`, `Europe/Berlin`, dark scheme. Route mocks and storage seeds are per test, never inherited from a previous test's leftovers.
- **Port:** `ELSA_E2E_PORT` overrides 4173; server reuse stays off unless `PLAYWRIGHT_REUSE_SERVER=1`. The `pwa` project keeps its own port and `workers: 1`.
- **Canon:** Die Sammlung / The Collection, `gesammelt` / `collected`, no water content, no `!` in error, announcement, reset or aria copy. Every assertion compares rendered copy to the dictionary's DE and EN strings; no test invents a string.
- **Accessibility Standard:** a new row that asserts focus, target size or announcement follows ADR-0010's contract; axe tags stay `wcag2a wcag2aa wcag21a wcag21aa wcag22aa`.
- **Gate honesty:** the `e2e` gate is enforced today (four projects, `ubuntu-latest`). The `pwa` gate stays pending until B8's Task 28 flips it; #124 does not flip it and does not run the PWA project inside gate 7.

## Review Focus

- **A green suite that runs against a surface nobody asserted.** B4, B6 and B8 each add specs; if #124 copies a subset and calls it the journey, two specs can pass while the chain between them is broken. Pinned by Task 2's single linear journey that opens a pack, reveals four, opens a detail, steps, closes and reloads, and by the coverage-ledger test that refuses a covered row with no passing ID behind it.
- **An error row that asserts a retry affordance the app does not have.** On the Wave-2 base `grep -R "retry\\|Nochmal" src/` returns nothing, so E-ERR-04 and E-ERR-06 cannot pass. Pinned by Task 0's affordance audit, which files the defect instead of writing a test that encodes a promise.
- **The mid-reveal skip collecting the wrong set.** E-JRN-09's second half is the only place the journey and the pack's skip rule meet. Pinned by Task 2's "skip after two lands collects exactly two" row, which delegates the reveal to `pack-a11y.spec.ts`'s helper rather than re-implementing the timing.
- **A language switch that re-anchors focus to `<body>`.** E-JRN-11 and E-FOC-13 are one behaviour seen from two specs. Pinned by Task 3's assertion that the node carrying the same `data-focus-id` holds focus after the switch.
- **A max-strings fixture that is shorter than the real budget.** E-OVF-06 and §6.7 exist because DE copy runs longer than EN. Pinned by Task 7's fixture check that every string equals the copy deck's published cap, not an eyeballed longer string.

---

## The gap matrix

Rows are grouped by the surface that renders them. `Author` is the plan that writes the case; `#124 role` is what this ticket adds or verifies. A row marked **defect** has no affordance on the current base and is filed, not faked.

| Surface | Test-plan rows | Author | #124 role | Status at Wave-2 start |
| --- | --- | --- | --- | --- |
| Pack | E-JRN-02, 03, 04, 05; E-KBD-02; E-RM-01, 05; E-FOC-04, 05; E-OVF pack rows; E-AXE-02 | B4 | Verify in the four-project gate; add nothing that B4 owns | Blocked on #15 |
| Detail | E-JRN-06, 07, 08, 13; E-KBD-06, 09; E-FOC-06, 08, 14; E-RM-06; E-BRW-01, 02, 03, 04, 06, 07, 09, 10, 11, 13, 14; E-DLV-04; E-ORG-01…04 | B6 | Add E-BRW-05, 08, 12 only (pointer, history, touch parity) | Blocked on #17 |
| Meta | E-OVF-20, 20b; E-AXE-20…23; E-PRV-20 | B7 | Verify; record the print and exhibition rows in the coverage table | Blocked on #18 |
| Journey glue | E-JRN-09, 11, 12, 14 | **#124** | Author as one linear test after the pack and detail rows exist | Blocked on #15, #16, #17 |
| Keyboard chain | E-KBD-03, 05, 10 | **#124** | Author: full tab order, never `<body>`, the whole journey without a pointer | Blocked on #15, #16, #17 |
| Motion chain | E-RM-07, 10 | **#124** | Author: progress fill jumps; sound state survives | Blocked on #15, #16 |
| Focus chain | E-FOC-09, 12, 13 | **#124** | Author: another-pack chain, the capstone's opener, re-anchor after a switch | Blocked on #15, #17, #18 |
| Manifest errors | E-ERR-01…13 | **#124** | Author the matrix; E-ERR-04 and E-ERR-06 need a retry affordance the base lacks | Blocked on a #14 defect for 04/06; E-ERR-09 on a #14 defect |
| Image errors | E-IMG-01…08 | **#124** | Author the matrix; 03 and 04 need the HEIC path from #21 | Partly blocked on #21 |
| Max strings | E-OVF-06, plus §6.7 at every surface | **#124** | Author the fixture and the card-zone assertion | Blocked on #14 fixture, #15, #17 |
| Axe | E-AXE-02, 05; EN halves of 01, 03, 04 | **#124** | Author pack and error rows; EN now that #16 ships the switch | Blocked on #15, #16 |
| PWA | E-PWA-01…12; E-AXE-11…13 | B8 | Verify in the `pwa` project and move the README rows; no authoring | Blocked on #19 |
| Delivery | E-DLV-03, E-ORG-05…10 | B4 and #21 | Record; do not claim the `photos.php` half | Blocked on #15, #21 |

Two rows are outside this wave and stay recorded with their ticket, never claimed: E-ORG-05…10 (`?view=` 302, `413`, `400`, the live ledger) belong to the `photos.php` integration ticket, and the manual iOS rows in §6.12 stay release-checklist items.

---

### Task 0: Audit the base and file what is missing

**Files:**
- Create: `.superpowers/sdd/q2b-playwright/progress.md` (git-ignored ledger)
- Modify: none in the app

**Interfaces:**
- Consumes: the merged surface specs and `tests/e2e/README.md`.
- Produces: a recorded inventory of which affordances exist, a defect ticket for each missing one, and the exact list of rows this ticket will author.

- [ ] **Step 1: Confirm the surfaces and the specs**

Run:

```bash
gh issue view 15 --json state --jq .state
gh issue view 17 --json state --jq .state
gh issue view 18 --json state --jq .state
gh issue view 19 --json state --jq .state
Get-ChildItem tests/e2e -Filter *.spec.ts | Select-Object -ExpandProperty Name
Get-ChildItem tests/e2e/pwa -Filter *.spec.ts -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Name
```

Expected after the dependencies merge: `CLOSED` four times, the B4/B6/B7 spec files present, and the `pwa` directory present. If a surface is still open, stop and name it; #124 is a completion ticket, not a parallel implementation.

- [ ] **Step 2: Audit the error affordances**

Run:

```bash
Select-String -Path src/lib/components/*.svelte,src/lib/stores/*.ts -Pattern "retry|Nochmal|Try again|skipped|übersprungen|malformed|invalid"
Select-String -Path src/lib/stores/dictionary.ts -Pattern "state\.error|state\.empty|state\.loading"
```

Expected on the Wave-2 base: no retry control and no skipped-entry count. Record both. For each, file one defect issue against the entrance/manifest surface (`area:frontend`, `type:bug`, `phase:build`, `priority:P1`) whose body is: context (the §6.5 row that cannot pass), scope (the control or the line), binary acceptance criteria (E-ERR-04/06 or E-ERR-09 passes once the control exists), evidence (`Select-String` output), and the reference (`docs/test-plan.md` §6.5). The row stays blocked with that issue number.

- [ ] **Step 3: Reconcile the helper names**

`docs/test-plan.md` §6 names `mockManifest(page, fixture, opts)`, `tests/e2e/support/images.ts` and `tests/e2e/support/keys.ts`. The shipped helper is `mockCatalogue(page, body)` in `tests/e2e/support/manifest.ts`; there is no `images.ts` or `keys.ts` yet. Record the mapping: `mockManifest` means `mockCatalogue` plus a route table; this plan creates `tests/e2e/support/errors.ts` rather than a duplicate. Do not edit §6's prose; record the deviation in the ledger and in the PR.

- [ ] **Step 4: Record the owned rows**

Write the final owned-row list into the ledger. It starts as the gap matrix's **#124** rows and shrinks only when a defect ticket makes a row unclaimable; it never grows by taking a row B4/B6/B7/B8 already owns.

---

### Task 1: Coverage ledger as a test

**Files:**
- Create: `tests/unit/e2e-coverage.test.ts`
- Modify: `tests/e2e/README.md` (headers only, so the parser has a stable contract)
- Test: `tests/unit/e2e-coverage.test.ts`

**Interfaces:**
- Consumes: the two Markdown tables in `tests/e2e/README.md` (`## Covered here`, `## Not implementable in this build`) and the ID list in `docs/test-plan.md` §6.
- Produces: `readCoverage(readme: string): { covered: Map<string, string>; blocked: Map<string, string> }` and `coverageIds(readme): Set<string>`. Each covered row is `| spec | IDs |`; each blocked row is `| section | IDs | tickets |`. The test asserts: every Wave-2 ID is in exactly one table; no ID is in both; every blocked row names at least one `#<n>`; and the Wave-2 owned list is a subset of `covered`.

- [ ] **Step 1: Write the failing test**

```ts
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const readme = readFileSync("tests/e2e/README.md", "utf8");

const WAVE2_OWNED = [
  "E-JRN-09", "E-JRN-11", "E-JRN-12",
  "E-KBD-03", "E-KBD-05", "E-KBD-10",
  "E-RM-07", "E-RM-10",
  "E-FOC-09", "E-FOC-12", "E-FOC-13",
  "E-ERR-01", "E-ERR-02", "E-ERR-03", "E-ERR-05", "E-ERR-07", "E-ERR-08",
  "E-ERR-10", "E-ERR-11", "E-ERR-12", "E-ERR-13",
  "E-IMG-01", "E-IMG-02", "E-IMG-05", "E-IMG-06", "E-IMG-07", "E-IMG-08",
  "E-OVF-06", "E-BRW-05", "E-BRW-08", "E-BRW-12",
  "E-AXE-02", "E-AXE-05",
] as const;

function tableRows(readme: string, heading: string): string[] {
  const start = readme.indexOf(heading);
  if (start === -1) throw new Error(`missing ${heading}`);
  return readme
    .slice(start)
    .split(/\r?\n/)
    .filter((line) => /^\|\s*`?[^|]+\|/.test(line) && !/^\|\s*-{3}/.test(line))
    .slice(1);
}

describe("e2e coverage ledger (#124)", () => {
  it("lists every Wave-2 owned ID as covered", () => {
    const covered = new Set(tableRows(readme, "## Covered here").join(" ").match(/E-[A-Z]+-\d+/g) ?? []);
    const missing = WAVE2_OWNED.filter((id) => !covered.has(id));
    expect(missing, `not covered: ${missing.join(", ")}`).toEqual([]);
  });

  it("never lists an ID as both covered and blocked", () => {
    const covered = new Set(tableRows(readme, "## Covered here").join(" ").match(/E-[A-Z]+-\d+/g) ?? []);
    const blocked = new Set(tableRows(readme, "## Not implementable in this build").join(" ").match(/E-[A-Z]+-\d+/g) ?? []);
    expect([...blocked].filter((id) => covered.has(id))).toEqual([]);
  });

  it("gives every blocked row a ticket", () => {
    for (const row of tableRows(readme, "## Not implementable in this build")) {
      if (!/E-[A-Z]+-\d+/.test(row)) continue;
      expect(row, `blocked row has no ticket: ${row}`).toMatch(/#\d+/);
    }
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run --project unit tests/unit/e2e-coverage.test.ts`
Expected: FAIL — the first case lists most of `WAVE2_OWNED` as not covered.

- [ ] **Step 3: Implement the README contract**

Add a `## Covered here` table with the header `| Spec | Plan rows (shipped subset) |` and keep the blocked table's three columns. Do not mark anything covered yet; the later tasks edit the rows as their specs land. The test is the ticket's definition of done and stays red until then.

- [ ] **Step 4: Commit**

```bash
git add tests/unit/e2e-coverage.test.ts tests/e2e/README.md
git commit -m "test(#124): make the e2e coverage table a checked contract"
```

---

### Task 2: One linear journey across pack, detail and collection

**Files:**
- Modify: `tests/e2e/journey.spec.ts`
- Modify: `tests/e2e/support/app.ts` (one `openPack(page)` helper only if B4 did not export one)
- Test: `tests/e2e/journey.spec.ts`

**Interfaces:**
- Consumes: `mockCatalogue`, `CARDS`, `tile(page, id)`, `cardDialog(page)`, `focusId(page)`, `watchPageErrors`, and B4's pack helper for opening and revealing.
- Produces: `test("E-JRN-09/11/12: reveal, progress, language and reload agree")` — after a full reveal and close, the collection line reads `4 von {total} gesammelt`; after the language switch it reads the EN line and `<html lang="en">`; after reload the count and the language survive; after a mid-reveal skip of two lands the count gains 2, not 4.

- [ ] **Step 1: Write the failing test**

```ts
test("E-JRN-09/11/12: progress follows what was revealed, the switch persists, reload keeps both", async ({ page }) => {
  const errors = watchPageErrors(page);
  await page.goto("/");

  await openPackAndRevealAll(page);
  await closePack(page);
  await expect(page.locator("#catalogue-line")).toContainText(`4 von ${CARDS.length} gesammelt`);

  await page.getByRole("button", { name: "EN" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("#catalogue-line")).toContainText(`4 of ${CARDS.length} collected`);

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("#catalogue-line")).toContainText(`4 of ${CARDS.length} collected`);

  await openPackAndRevealFirstTwoThenSkip(page);
  await closePack(page);
  await expect(page.locator("#catalogue-line")).toContainText(`6 of ${CARDS.length} collected`);
  expectNoPageErrors(errors);
});
```

The two helpers are B4's, imported rather than copied. If B4 exports only a single reveal helper, add `openPackAndRevealFirstTwoThenSkip` there in B4's file, not here; record the seam in the ledger.

- [ ] **Step 2: Run it to verify it fails**

Run: `npx playwright test tests/e2e/journey.spec.ts -g "E-JRN-09" --project=chromium`
Expected: FAIL — the helpers do not exist, or the progress line does not survive the reload.

- [ ] **Step 3: Implement only the glue**

Add the test to `journey.spec.ts`. Do not re-assert reveal order, the summary announcement or the opening state; those are B4's rows. The assertion surface is the collection line, `<html lang>`, and storage after reload.

- [ ] **Step 4: Run it in four projects**

Run: `npx playwright test tests/e2e/journey.spec.ts --project=chromium --project=webkit --project=mobile-chrome --project=mobile-safari`
Expected: PASS in all four. If webkit fails on the language switch's focus, record it and fix the app only if B3/B6's contract says focus must be re-anchored; otherwise file the defect.

- [ ] **Step 5: Commit**

```bash
git add tests/e2e/journey.spec.ts tests/e2e/support/app.ts
git commit -m "test(#124): E-JRN-09/11/12 across pack, progress and reload"
```

---

### Task 3: The keyboard chain and the `<body>` guard

**Files:**
- Modify: `tests/e2e/keyboard.spec.ts`
- Test: `tests/e2e/keyboard.spec.ts`

**Interfaces:**
- Consumes: `tabStops(page, count)` and `focusId(page)` from `tests/e2e/support/app.ts`.
- Produces: E-KBD-03 (stage trigger, pack row, collection tiles, toggles, reset in DOM and visual order), E-KBD-05 (focus never lands on `<body>` across the journey), E-KBD-10 (the whole journey completes without a pointer), and the E-FOC-13 half that proves a language switch re-anchors to the same `data-focus-id`.

- [ ] **Step 1: Write the failing test**

```ts
test("E-KBD-03/05/10/13: one tab order, never body, and the switch keeps the anchor", async ({ page }) => {
  await page.goto("/");
  const stops = await tabStops(page, 12);
  expect(stops.map((stop) => stop.label)).toEqual([
    "Direkt zum Pack", "Elsa the Explorer", "Zur Sammlung", "DE", "EN", "Ton",
    "Pack öffnen", "Zur Sammlung", "Pack öffnen", "Von vorn", /* first tile */ "…",
  ]);
  for (const stop of stops) expect(stop.inDialog).toBe(false);

  await page.locator(`[data-focus-id="${CARDS[0].id}"]`).focus();
  await page.getByRole("button", { name: "EN" }).click();
  await expect.poll(() => focusId(page)).toBe(CARDS[0].id);

  await page.keyboard.press("p");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).not.toBe("BODY");
});
```

The exact first twelve labels come from `stage-landing.md` §7's tab order; the `…` stop is the first tile, asserted by its accessible name rather than a literal label. Replace the literal array with the labels read from the rendered page in sorted rect order if B3's order differs; the assertion that matters is `DOM order === visual order`, which is what E-KBD-03 says.

- [ ] **Step 2: Run it to verify it fails**

Run: `npx playwright test tests/e2e/keyboard.spec.ts -g "E-KBD-03" --project=chromium`
Expected: FAIL — either the pack surface is absent or the order differs.

- [ ] **Step 3: Implement and keep the file pointer-free**

ESLint already bans `.click()` and the other pointer helpers in this file; the language switch must be activated with `Enter` or `Space`. If the switch is a button group, Tab to it and press `Enter`.

- [ ] **Step 4: Run the file in four projects**

Run: `npx playwright test tests/e2e/keyboard.spec.ts --project=chromium --project=webkit --project=mobile-chrome --project=mobile-safari`
Expected: PASS. A webkit-only failure on `P` records the engine and the key event; it is not skipped.

- [ ] **Step 5: Commit**

```bash
git add tests/e2e/keyboard.spec.ts
git commit -m "test(#124): E-KBD-03/05/10 and the switch re-anchor"
```

---

### Task 4: Reduced motion across progress and sound

**Files:**
- Modify: `tests/e2e/reduced-motion.spec.ts`
- Test: `tests/e2e/reduced-motion.spec.ts`

**Interfaces:**
- Consumes: `test.use({ reducedMotion: "reduce" })` at file level and the existing content-parity control.
- Produces: E-RM-07 (the progress fill jumps with no width transition — `getAnimations()` on `.line__fill` is empty and the width changes in one frame) and E-RM-10 (the sound preference is readable from the audio store after a toggle, not from audio output).

- [ ] **Step 1: Write the failing test**

```ts
test("E-RM-07/10: the fill has no transition and the sound state is real", async ({ page }) => {
  await page.goto("/");
  const fill = page.locator(".line__fill");
  const before = await fill.evaluate((el) => getComputedStyle(el).width);
  await openPackAndRevealAll(page);
  await closePack(page);
  const after = await fill.evaluate((el) => getComputedStyle(el).width);
  expect(after).not.toBe(before);
  expect(await fill.evaluate((el) => el.getAnimations().length)).toBe(0);
  expect(await fill.evaluate((el) => getComputedStyle(el).transitionDuration)).toMatch(/^0s/);

  await page.getByRole("button", { name: /Ton/ }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("lucky-elsa.sound.v2"))).toBe("false");
});
```

The storage key and its envelope are ADR-0003's; if the value is wrapped, assert the parsed `data` field instead of the raw string. Read the key from `src/lib/io/persistence.svelte.ts`, not from a literal invented here.

- [ ] **Step 2: Run it to verify it fails**

Run: `npx playwright test tests/e2e/reduced-motion.spec.ts -g "E-RM-07" --project=chromium`
Expected: FAIL if the fill keeps a transition; PASS with the reduced-motion branch already in place. Record which.

- [ ] **Step 3: Implement the assertion only**

No app change belongs to this task. If the fill animates under reduced motion, that is a B4/B3 defect: file it and keep the row blocked with the issue.

- [ ] **Step 4: Run and commit**

Run: `npx playwright test tests/e2e/reduced-motion.spec.ts --project=chromium --project=webkit`
Expected: PASS.

```bash
git add tests/e2e/reduced-motion.spec.ts
git commit -m "test(#124): E-RM-07/10 progress fill and sound state"
```

---

### Task 5: The focus chain — another pack, the capstone, the switch

**Files:**
- Modify: `tests/e2e/focus-return.spec.ts`
- Test: `tests/e2e/focus-return.spec.ts`

**Interfaces:**
- Consumes: `focusId(page)`, `cardDialog(page)`, and B7's `seedCollection(page, seed)` and `ALL_IDS` from `tests/e2e/support/collection.ts`.
- Produces: E-FOC-09 (a chain from the detail's "another pack" lands inside the reopened pack surface, never `<body>`), E-FOC-12 (the capstone dialog returns focus to its opener — the pack trigger or the progress area, per B7's contract). E-FOC-13 is owned by Task 3 and is not re-asserted here, so the coverage table names one spec per ID.

- [ ] **Step 1: Write the failing test**

```ts
for (const open of [
  { name: "detail → another pack", run: async (page: Page) => { await openDetail(page); await page.getByRole("button", { name: /Noch ein Pack|Another pack/ }).click(); } },
  { name: "capstone", run: async (page: Page) => { await seedCollection(page, { seen: ALL_IDS }); await page.getByRole("button", { name: /Ehrenmensch|Honorary/ }).click(); } },
]) {
  test(`E-FOC-09/12: ${open.name} closes to a real node`, async ({ page }) => {
    await page.goto("/");
    await open.run(page);
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).not.toBe("BODY");
  });
}
```

E-FOC-13 is the row already sketched in Task 3; it is not duplicated here.

- [ ] **Step 2: Run it to verify it fails**

Run: `npx playwright test tests/e2e/focus-return.spec.ts -g "E-FOC-09" --project=chromium`
Expected: FAIL — the "another pack" affordance is B4/B6's seam and may not be rendered yet.

- [ ] **Step 3: Implement and resolve the opener contract**

If B6 ships no "another pack" action (its plan records it as deferred to #15's `pack:open-request`), E-FOC-09 stays blocked on that seam and is not written as a red test. Record it and move on.

- [ ] **Step 4: Run and commit**

Run: `npx playwright test tests/e2e/focus-return.spec.ts --project=chromium --project=webkit --project=mobile-chrome --project=mobile-safari`
Expected: PASS for every row that is not blocked.

```bash
git add tests/e2e/focus-return.spec.ts
git commit -m "test(#124): E-FOC-09/12/13 focus chain"
```

---

### Task 6: Manifest error states — E-ERR-01…13

**Files:**
- Create: `tests/e2e/errors.manifest.spec.ts`
- Create: `tests/e2e/support/errors.ts`
- Test: `tests/e2e/errors.manifest.spec.ts`

**Interfaces:**
- Consumes: `mockCatalogue(page, body)` and the app's phase contract from `src/lib/stores/catalogue.svelte.ts`.
- Produces: `mockManifest(page, scenario)` where `scenario` is one of `"php-500"`, `"php-timeout"`, `"php-nonjson"`, `"both-500"`, `"both-timeout"`, `"retry-ok"`, `"empty"`, `"three-invalid"`, `"legendary"`, `"stale-json"`, `"abort"`; and `expectCatalogueState(page, state)` which reads the rendered copy for `loading`, `ready`, `empty`, `network-error` and `invalid`.

- [ ] **Step 1: Write the failing tests**

```ts
const CASES = [
  { id: "E-ERR-01", scenario: "php-500", state: "ready", degraded: true },
  { id: "E-ERR-02", scenario: "php-timeout", state: "ready", degraded: true },
  { id: "E-ERR-03", scenario: "php-nonjson", state: "ready", degraded: true },
  { id: "E-ERR-04", scenario: "both-500", state: "network-error" },
  { id: "E-ERR-05", scenario: "both-timeout", state: "network-error" },
  { id: "E-ERR-07", scenario: "empty", state: "empty" },
  { id: "E-ERR-09", scenario: "three-invalid", state: "invalid" },
  { id: "E-ERR-10", scenario: "legendary", state: "ready" },
  { id: "E-ERR-12", scenario: "stale-json", state: "ready" },
  { id: "E-ERR-13", scenario: "abort", state: "loading-settled" },
] as const;

for (const row of CASES) {
  test(`${row.id}: ${row.scenario}`, async ({ page }) => {
    await mockManifest(page, row.scenario);
    await page.goto("/");
    await expectCatalogueState(page, row.state, { timeout: row.id === "E-ERR-05" ? 9_000 : 5_000 });
    if (row.id === "E-ERR-01") {
      await expect(page.getByText("Die Sammlung kommt gleich wieder.")).toHaveCount(0);
    }
    if (row.id === "E-ERR-04") {
      await expect(page.getByRole("button", { name: /Nochmal|Try again/ })).toBeVisible();
    }
  });
}

test("E-ERR-08: empty and error differ in heading, copy and action", async ({ page }) => {
  await mockManifest(page, "empty");
  await page.goto("/");
  await expectCatalogueState(page, "empty");
  const emptyText = await page.locator("main").innerText();
  const emptyHeading = await page.getByRole("heading", { level: 2 }).innerText();

  await page.unrouteAll({ behavior: "ignoreErrors" });
  await mockManifest(page, "both-500");
  await page.reload();
  await expectCatalogueState(page, "network-error");
  expect(await page.getByRole("heading", { level: 2 }).innerText()).not.toBe(emptyHeading);
  expect(await page.locator("main").innerText()).not.toBe(emptyText);
});
```

`mockManifest` owns the delay: a timeout scenario fulfills after the app's own 3 s or 4 s deadline, and the assertion's timeout is larger than that deadline. Do not use `page.clock` to fake a network timeout; the route delay is what the app actually meets. E-ERR-06 (retry recovers) and E-ERR-11 (error copy in both languages) are separate tests: 06 needs the retry affordance Task 0 filed, 11 needs the language switch and asserts both dictionaries.

- [ ] **Step 2: Run it to verify it fails**

Run: `npx playwright test tests/e2e/errors.manifest.spec.ts --project=chromium`
Expected: FAIL — the helper does not exist, and E-ERR-04/06 fail on the missing retry control.

- [ ] **Step 3: Implement the support module and the matrix**

`mockManifest` installs `page.route` for `**/photos.php?list=1` and `**/photos.json` with the scenario's status, body and delay; a timeout is `route.fulfill` after a `setTimeout` **inside the route handler**, never `page.waitForTimeout` in the test. `expectCatalogueState` asserts the visible copy and, where the app exposes it, `data-phase` on the collection line. The empty and error states must differ in heading, copy and action (E-ERR-08).

- [ ] **Step 4: Run it and record the blocked rows**

Run: `npx playwright test tests/e2e/errors.manifest.spec.ts --project=chromium`
Expected: PASS for every row whose affordance exists; E-ERR-04/06 fail until the defect from Task 0 lands, and E-ERR-09 fails until the invalid-count line lands. Record both in the coverage table with the issue numbers, not as skips.

- [ ] **Step 5: Commit**

```bash
git add tests/e2e/errors.manifest.spec.ts tests/e2e/support/errors.ts
git commit -m "test(#124): E-ERR-01…13 manifest error matrix with route mocks"
```

---

### Task 7: Image error states — E-IMG-01…08

**Files:**
- Create: `tests/e2e/errors.images.spec.ts`
- Create: `tests/e2e/support/images.ts`
- Test: `tests/e2e/errors.images.spec.ts`

**Interfaces:**
- Consumes: `watchImageResponses(page)` from `tests/e2e/support/app.ts` and B6's printed-frame branch.
- Produces: `mockImageFailures(page, ["thumb" | "src"])` which routes the tile and detail URLs for one id; `expectFrameReadable(page, id)` which asserts name, mood, rarity and caption are visible and no broken-image icon is rendered.

- [ ] **Step 1: Write the failing tests**

```ts
test("E-IMG-01/02: a failed thumb falls back, a failed pair leaves a readable frame", async ({ page }) => {
  await mockImageFailures(page, ["thumb"]);
  await page.goto("/");
  await expectFrameReadable(page, CARDS[0].id);
  await expect(page.locator(`[data-focus-id="${CARDS[0].id}"] img`)).toHaveAttribute("src", /size=pack|derived/);

  await page.unrouteAll({ behavior: "ignoreErrors" });
  await mockImageFailures(page, ["thumb", "src"]);
  await page.reload();
  await expectFrameReadable(page, CARDS[0].id);
  await expect(page.getByText("Die Sammlung kommt gleich wieder.")).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("E-IMG-05/06/07: three of eight fail, no dialog, the loop survives", async ({ page }) => {
  await mockImageFailures(page, ["thumb"], CARDS.slice(0, 3).map((card) => card.id));
  await page.goto("/");
  await expect(page.locator(CARD_TILES)).toHaveCount(CARDS.length);
  await openPackAndRevealAll(page);
  await expect(page.locator("#catalogue-line")).toContainText(/4 von/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("E-IMG-08: the alt text is the localized alt, never a filename", async ({ page }) => {
  await page.goto("/");
  for (const card of CARDS) {
    await expect(page.locator(`[data-focus-id="${card.id}"] img`)).toHaveAttribute("alt", card.alt.de);
    await expect(page.locator(`[data-focus-id="${card.id}"] img`)).not.toHaveAttribute("alt", /\.(jpe?g|png|webp)/);
  }
});
```

E-IMG-03 and E-IMG-04 are the HEIC rows. They stay blocked on the image-integration ticket (#21) because the base has no `heic2any` request path in the UI; do not write a test that mocks a converter nobody calls.

- [ ] **Step 2: Run it to verify it fails**

Run: `npx playwright test tests/e2e/errors.images.spec.ts --project=chromium`
Expected: FAIL — `support/images.ts` does not exist and the fallback attribute differs.

- [ ] **Step 3: Implement the routes and the readable-frame assertion**

Use the manifest's real `tile` and `pack` URLs; the route pattern is `**/photos.php?image=*&size=tile*` and the same for `size=pack`. `expectFrameReadable` reads the card's accessible name and the visible caption, not a snapshot.

- [ ] **Step 4: Run and commit**

Run: `npx playwright test tests/e2e/errors.images.spec.ts --project=chromium --project=webkit`
Expected: PASS for 01/02/05/06/07/08; 03/04 recorded as blocked on #21.

```bash
git add tests/e2e/errors.images.spec.ts tests/e2e/support/images.ts
git commit -m "test(#124): E-IMG-01…08 image error matrix"
```

---

### Task 8: Max-strings overflow and the card zone contract

**Files:**
- Create: `tests/fixtures/manifest.max-strings.json`
- Create: `tests/e2e/support/max-strings.ts`
- Modify: `tests/e2e/overflow.spec.ts`
- Test: `tests/e2e/overflow.spec.ts`

**Interfaces:**
- Consumes: the copy deck's published caps and `docs/test-plan.md` §6.7.
- Produces: `MAX_STRINGS` — one object per string field with a `cap` and a `value` of exactly that length, generated once and checked into the fixture; and E-OVF-06, which asserts every card zone satisfies `scrollHeight <= clientHeight + 1` and `scrollWidth <= clientWidth + 1` with the fixture loaded.

- [ ] **Step 1: Write the failing test**

```ts
test("E-OVF-06: every card zone holds at the longest permitted strings", async ({ page }) => {
  await mockCatalogue(page, MANIFEST_MAX_STRINGS);
  await page.goto("/");
  const zones = await page.evaluate(() =>
    [...document.querySelectorAll("[data-focus-id] .zone")].map((zone) => ({
      name: zone.className,
      sh: zone.scrollHeight,
      ch: zone.clientHeight,
      sw: zone.scrollWidth,
      cw: zone.clientWidth,
    })),
  );
  expect(zones.length).toBeGreaterThan(0);
  for (const zone of zones) {
    expect(zone.sh, `${zone.name} height`).toBeLessThanOrEqual(zone.ch + 1);
    expect(zone.sw, `${zone.name} width`).toBeLessThanOrEqual(zone.cw + 1);
  }
});
```

The fixture generator is a unit test, not a hand-written JSON: `tests/unit/max-strings.test.ts` asserts each value's length equals the deck's cap and that the file parses as a valid manifest. Add it in this task.

- [ ] **Step 2: Run it to verify it fails**

Run: `npx playwright test tests/e2e/overflow.spec.ts -g "E-OVF-06" --project=chromium`
Expected: FAIL — the fixture and the helper do not exist.

- [ ] **Step 3: Generate the fixture from the deck's caps**

Read the caps from `design/copy/copy-deck.md`; do not invent a longer string. A cap that the deck does not publish is not a cap — leave that field at its shipped value and record it.

- [ ] **Step 4: Run and commit**

Run: `npx vitest run --project unit tests/unit/max-strings.test.ts; npx playwright test tests/e2e/overflow.spec.ts -g "E-OVF-06" --project=chromium --project=webkit`
Expected: PASS. A zone failure at max strings is a card defect and is filed, not loosened.

```bash
git add tests/fixtures/manifest.max-strings.json tests/e2e/support/max-strings.ts tests/e2e/overflow.spec.ts tests/unit/max-strings.test.ts
git commit -m "test(#124): E-OVF-06 max-strings card zone contract"
```

---

### Task 9: Browse — the pointer, the history and the touch parity

**Files:**
- Create: `tests/e2e/support/swipe.ts`
- Modify: `tests/e2e/browse.spec.ts` (create if B6 did not)
- Test: `tests/e2e/browse.spec.ts`

**Interfaces:**
- Consumes: B6's `detail.spec.ts` helpers for opening the dialog and reading `?photo=`.
- Produces: `swipe(page, { dx, dy, steps })` built on `page.touchscreen` / real pointer events, and three rows: E-BRW-05 (a horizontal delta ≥ 40 px navigates; a vertical-dominant gesture scrolls the page), E-BRW-08 (every navigation updates `?photo=` via `replaceState` and Back does not close the dialog), E-BRW-12 (the touch path uses real pointer events, not a synthetic `TouchEvent`).

- [ ] **Step 1: Write the failing tests**

```ts
test("E-BRW-05/07: a 40 px horizontal drag navigates, a vertical one scrolls", async ({ page }) => {
  await openDetail(page, CARDS[0].id);
  const before = new URL(page.url()).searchParams.get("photo");
  await swipe(page, { dx: 48, dy: 4, steps: 4 });
  await expect.poll(() => new URL(page.url()).searchParams.get("photo")).not.toBe(before);
  const scrollBefore = await page.evaluate(() => document.scrollingElement?.scrollTop ?? 0);
  await swipe(page, { dx: 4, dy: 60, steps: 4 });
  await expect.poll(() => page.evaluate(() => document.scrollingElement?.scrollTop ?? 0)).toBeGreaterThan(scrollBefore);
});

test("E-BRW-08/12: history updates in place and Back keeps the dialog", async ({ page }) => {
  await openDetail(page, CARDS[0].id);
  const first = new URL(page.url()).href;
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => page.url()).not.toBe(first);
  await page.goBack();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-input", "pointer");
});
```

The `data-input` marker is B6's if it exists; otherwise assert the event constructor through an instrumented listener installed with `addInitScript`, which records `PointerEvent` versus `TouchEvent`.

- [ ] **Step 2: Run it to verify it fails**

Run: `npx playwright test tests/e2e/browse.spec.ts -g "E-BRW-05" --project=mobile-chrome`
Expected: FAIL — the helper does not exist.

- [ ] **Step 3: Implement the swipe helper**

Use `page.touchscreen.tap` only for the tap case; a drag is a sequence of `page.mouse` moves with `steps`, or CDP `Input.dispatchTouchEvent` on Chromium. The helper must not call `waitForTimeout`; it waits on the URL or the announced line.

- [ ] **Step 4: Run in the touch projects and commit**

Run: `npx playwright test tests/e2e/browse.spec.ts --project=mobile-chrome --project=mobile-safari --project=chromium`
Expected: PASS. A webkit touch failure records the engine and the exact event log.

```bash
git add tests/e2e/browse.spec.ts tests/e2e/support/swipe.ts
git commit -m "test(#124): E-BRW-05/08/12 pointer, history and touch parity"
```

---

### Task 10: Axe on the pack and the error surfaces

**Files:**
- Modify: `tests/e2e/a11y.axe.spec.ts`
- Test: `tests/e2e/a11y.axe.spec.ts`

**Interfaces:**
- Consumes: `analyzeA11y(page)`, `blockingViolations(report)` and `mockCatalogue`.
- Produces: E-AXE-02 (pack mid-reveal and settled), E-AXE-05 (empty and network-error), and the EN halves of E-AXE-01/03/04 now that #16 ships the switch. Every row seeds the surface and asserts the seeded state is present before the scan, so an empty surface cannot pass.

- [ ] **Step 1: Write the failing tests**

```ts
test("E-AXE-02: the pack surface has no blocking violation, mid-reveal and settled", async ({ page }) => {
  await page.goto("/");
  await openPack(page);
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(blockingViolations(await analyzeA11y(page))).toEqual([]);
  await revealAll(page);
  await expect(blockingViolations(await analyzeA11y(page))).toEqual([]);
});

test("E-AXE-05: empty and network-error are clean", async ({ page }) => {
  await mockCatalogue(page, EMPTY_MANIFEST);
  await page.goto("/");
  await expect(page.getByText("Leer, aber bereit")).toBeVisible();
  await expect(blockingViolations(await analyzeA11y(page))).toEqual([]);
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await mockCatalogueError(page);
  await page.reload();
  await expect(page.getByText("Die Sammlung kommt gleich wieder.")).toBeVisible();
  await expect(blockingViolations(await analyzeA11y(page))).toEqual([]);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx axe` (or `npx playwright test tests/e2e/a11y.axe.spec.ts -g "E-AXE-02" --project=chromium`)
Expected: FAIL — the pack row's helper or surface is absent.

- [ ] **Step 3: Implement the rows and the EN pass**

EN is a second scan after the switch, not a second project; axe is Chromium-only. Keep the tag set unchanged.

- [ ] **Step 4: Run and commit**

Run: `npm run axe`
Expected: PASS, with every seeded state asserted before its scan.

```bash
git add tests/e2e/a11y.axe.spec.ts
git commit -m "test(#124): E-AXE-02/05 and the EN axe rows"
```

---

### Task 11: Adopt the PWA rows without re-authoring them

**Files:**
- Modify: `tests/e2e/README.md`
- Test: `tests/unit/e2e-coverage.test.ts`

**Interfaces:**
- Consumes: B8's `tests/e2e/pwa/*.spec.ts` and its Task 28 gate flip.
- Produces: a coverage row that maps E-PWA-01…12 and E-AXE-11…13 to the `pwa` project and names the two manual release-checklist rows that no CI run can cover.

- [ ] **Step 1: Run the PWA project and record the result**

Run: `npx playwright test --project=pwa`
Expected: PASS (B8's own gate). If it fails, stop: the failure belongs to B8's plan, not to #124.

- [ ] **Step 2: Move the rows**

Delete the `§6.12 PWA` row from the blocked table and add one covered row: `| pwa/*.spec.ts | E-PWA-01…12, E-AXE-11…13 (pwa project) |`. Keep the two manual iOS rows in the README's release-checklist section.

- [ ] **Step 3: Commit**

```bash
git add tests/e2e/README.md
git commit -m "test(#124): adopt the PWA rows in the coverage table"
```

---

### Task 12: Close the ticket

**Files:**
- Modify: `tests/e2e/README.md` (the final coverage rows)
- Modify: `docs/test-plan.md` (only if a row's status note is now wrong)
- Test: `tests/unit/e2e-coverage.test.ts`

- [ ] **Step 1: Run the ledger green**

Run: `npx vitest run --project unit tests/unit/e2e-coverage.test.ts`
Expected: PASS, 3 cases. If a Wave-2 ID is still blocked, its row names the defect ticket and the ID is removed from `WAVE2_OWNED` **with the ledger entry**; the plan does not pretend it is covered.

- [ ] **Step 2: Run the two gates**

Run: `npm run e2e; npm run axe`
Expected: both green. Paste the four-project counts and the axe count into the PR.

- [ ] **Step 3: Update the coverage table's provenance**

Set each covered row's spec to the file that owns the ID. A row with two specs is split into two rows so the table never hides which file proves which ID.

- [ ] **Step 4: Commit and open the PR**

```bash
git add tests/e2e/README.md docs/test-plan.md
git commit -m "test(#124): complete the e2e matrix and close the coverage table"
```

PR body lists every ID this ticket authored, every ID it verified from B4/B6/B7/B8, every blocked row with its ticket, and the four-project result. `Closes #124`.

---

## Self-review

- **Spec coverage:** §6.1 (Task 2), §6.2 (Task 3), §6.3 (Task 4), §6.4 (Task 5), §6.5 (Task 6), §6.6 (Task 7), §6.7 (Task 8), §6.8 (Task 9), §6.10 (Task 10), §6.12 (Task 11). §6.9 is already shipped by `reset.spec.ts` and is not re-authored. §6.11 is B6/B8's privacy work plus the PWA rows; the exhibition fragment row is B7's.
- **Step scan:** every task names its file, its interface, a failing test, the command that shows red, and a commit. No task says "add coverage".
- **Type consistency:** `mockManifest`, `expectCatalogueState`, `mockImageFailures`, `expectFrameReadable`, `MAX_STRINGS` and `swipe` are each defined in the task that uses them. `tabStops`, `focusId` and `openPackAndRevealAll` are consumed from `tests/e2e/support/app.ts` and B4's spec, never redefined here.
- **Review Focus:** each line names a task and a test. The missing-retry risk is Task 0 plus E-ERR-04; the cross-surface gap is Task 2's single test; the skip rule is Task 2's second half; the re-anchor is Task 3; the max-strings fixture is Task 8's generator test.
- **Proportion:** the plan is longer than the specs it adds only by the matrix and the blocked-row discipline, which is the ticket's substance. No app code is transcribed.
