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
- **An error row that asserts a retry affordance the app does not have.** On the Wave-2 base `grep -R "retry\\|Nochmal" src/` returns nothing, and no component reads `catalogue.dropped`, so E-ERR-04, E-ERR-06 and E-ERR-09 cannot pass. Pinned by Task 0's affordance audit, which files the defects instead of writing tests that encode promises.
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
| Keyboard chain | E-KBD-03; E-FOC-13 | **#124** | Author E-KBD-03 (DOM order) and the switch re-anchor. E-KBD-05/10 already ship in `keyboard.spec.ts` (#24) and are verified, not re-authored | Blocked on #15, #16, #17 |
| Motion chain | E-RM-07, 10 | **#124** | Author: progress fill jumps; sound state survives | Blocked on #15, #16 |
| Focus chain | E-FOC-09; E-FOC-13 | **#124** | Author E-FOC-09 (detail → another pack). E-FOC-13 is Task 3. E-FOC-12 is **superseded**: B7 ships the capstone inline, with no `Diplom` dialog | Blocked on #15/#17 |
| Manifest errors | E-ERR-01…13 | **#124** | Author 01/02/03/05/07/08/10/11/12/13; E-ERR-04/06 need a retry control, E-ERR-09 needs `catalogue.dropped` rendered | 04/06/09 blocked on #14 defects |
| Image errors | E-IMG-01…08 | **#124** | Author 05/06/07/08 on the shipped tile. 01/02 need a tile image-error frame (`CardTile.svelte:67-78` renders `<img>` unconditionally); 03/04 need the HEIC path from #21 | 01/02 blocked on a CardTile defect; 03/04 on #21 |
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
Select-String -Path src/lib/components/CardTile.svelte -Pattern "<img|onerror|printed"
```

Expected on the Wave-2 base: no retry control, no skipped-entry count, and a `CardTile` `<img>` with no error fallback (`CardTile.svelte:67-78`). Record all three. For each, file one defect issue against the entrance/manifest/collection surface (`area:frontend`, `type:bug`, `phase:build`, `priority:P1`) whose body is: context (the §6.5/§6.6 row that cannot pass), scope (the control or the line), binary acceptance criteria (E-ERR-04/06, E-ERR-09 or E-IMG-01/02 passes once the control exists), evidence (`Select-String` output), and the reference (`docs/test-plan.md` §6.5/§6.6). The row stays blocked with that issue number.

- [ ] **Step 3: Reconcile the helper names**

`docs/test-plan.md` §6 names `mockManifest(page, fixture, opts)`, `tests/e2e/support/images.ts` and `./tests/e2e/support/keys.ts`. The shipped helper is `mockCatalogue(page, body)` in `tests/e2e/support/manifest.ts`; B6 owns `tests/e2e/support/images.ts` (synthetic buffers and request logs), so #124 **uses** it and adds `tests/e2e/support/image-failures.ts` for failure routing. There is no keyboard helper module; the guards live in `eslint.config.js`. Record the mapping and the image-file ownership; do not edit §6's prose.

- [ ] **Step 4: Record the owned rows**

Write the final owned-row list into the ledger. It starts as the gap matrix's **#124** rows and shrinks only when a defect ticket makes a row unclaimable; it never grows by taking a row B4/B6/B7/B8 already owns.

---

### Task 1: Coverage ledger as a test

**Files:**
- Create: `tests/unit/e2e-coverage.test.ts`
- Modify: `tests/e2e/README.md` (headers only, so the parser has a stable contract)
- Test: `tests/unit/e2e-coverage.test.ts`

**Interfaces:**
- Consumes: the two Markdown tables in `tests/e2e/README.md` (`## Covered here`, `## Not implementable in this build`).
- Produces: `tableRows(readme, heading): string[]` (rows between that heading and the next `##`), `idsIn(text): Set<string>` (expands `E-XXX-NN…MM` to every ID in the range, so `E-BRW-01…14` yields `E-BRW-05`), and `ownedIds(owned: readonly string[], ids: Set<string>): string[]`. The test asserts: every Wave-2 owned ID is covered; no Wave-2 owned ID is in the blocked set after expansion; every blocked row names a `#<n>`; and `idsIn("E-BRW-01…14")` contains `E-BRW-05` so the abbreviation cannot hide a row.

- [ ] **Step 1: Write the failing test**

```ts
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const readme = readFileSync("tests/e2e/README.md", "utf8");

const WAVE2_OWNED = [
  "E-JRN-09", "E-JRN-11", "E-JRN-12",
  "E-KBD-03",
  "E-RM-07", "E-RM-10",
  "E-FOC-09", "E-FOC-13",
  "E-ERR-01", "E-ERR-02", "E-ERR-03", "E-ERR-05", "E-ERR-07", "E-ERR-08",
  "E-ERR-10", "E-ERR-11", "E-ERR-12", "E-ERR-13",
  "E-IMG-05", "E-IMG-06", "E-IMG-07", "E-IMG-08",
  "E-OVF-06", "E-BRW-05", "E-BRW-08", "E-BRW-12",
  "E-AXE-02", "E-AXE-05",
] as const;

function tableRows(readme: string, heading: string): string[] {
  const start = readme.indexOf(heading);
  if (start === -1) throw new Error(`missing ${heading}`);
  const rest = readme.slice(start + heading.length);
  const end = rest.search(/\n## /);
  const section = end === -1 ? rest : rest.slice(0, end);
  return section
    .split(/\r?\n/)
    .filter((line) => /^\|\s*`?[^|]+\|/.test(line) && !/^\|\s*-{3}/.test(line))
    .slice(1);
}

/** `E-BRW-01…14` is one row and fourteen IDs; expand before comparing. */
function idsIn(text: string): Set<string> {
  const ids = new Set<string>();
  for (const match of text.matchAll(/E-([A-Z]+)-(\d+)(?:…(\d+))?/g)) {
    const group = match[1];
    const from = Number(match[2]);
    const to = match[3] === undefined ? from : Number(match[3]);
    for (let n = from; n <= to; n += 1) ids.add(`E-${group}-${String(n).padStart(2, "0")}`);
  }
  return ids;
}

const ownedIds = (owned: readonly string[], ids: Set<string>) => owned.filter((id) => ids.has(id));

describe("e2e coverage ledger (#124)", () => {
  it("lists every Wave-2 owned ID as covered", () => {
    const covered = idsIn(tableRows(readme, "## Covered here").join(" "));
    const missing = WAVE2_OWNED.filter((id) => !covered.has(id));
    expect(missing, `not covered: ${missing.join(", ")}`).toEqual([]);
  });

  it("leaves no Wave-2 owned ID in the blocked table after expanding ranges", () => {
    const blocked = idsIn(tableRows(readme, "## Not implementable in this build").join(" "));
    const stillBlocked = ownedIds(WAVE2_OWNED, blocked);
    expect(stillBlocked, `still blocked: ${stillBlocked.join(", ")}`).toEqual([]);
  });

  it("expands an abbreviated blocked range so it cannot hide an owned row", () => {
    const ids = idsIn("| §6.8 browse | E-BRW-01…14 | #17 |");
    expect(ids.has("E-BRW-05")).toBe(true);
    expect(ids.has("E-BRW-14")).toBe(true);
    expect(ownedIds(WAVE2_OWNED.filter((id) => id.startsWith("E-BRW")), ids)).toEqual([
      "E-BRW-05", "E-BRW-08", "E-BRW-12",
    ]);
  });

  it("gives every blocked row a ticket", () => {
    for (const row of tableRows(readme, "## Not implementable in this build")) {
      if (!/E-[A-Z]+-\d+/.test(row)) continue;
      expect(row, `blocked row has no ticket: ${row}`).toMatch(/#\d+/);
    }
  });
});
```

The section boundary stops the second table's rows being read as covered rows. The ledger does not assert "never both" at ID granularity — the README legitimately covers a *sub-row* of an ID while another sub-row stays blocked — it asserts the ticket-scoped invariant, and `idsIn` expands the README's `E-BRW-01…14` shorthand before that check.

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run --project unit tests/unit/e2e-coverage.test.ts`
Expected: FAIL — the first two cases list most of `WAVE2_OWNED` as not covered / still blocked. The range-expansion and ticket cases pass.

- [ ] **Step 3: Confirm the README headings**

The README already has `## Covered here` and `## Not implementable in this build`; keep those exact headings, since the parser keys on them. Do not mark anything covered yet; the later tasks edit the rows as their specs land.

- [ ] **Step 4: Commit**

```bash
git add tests/unit/e2e-coverage.test.ts tests/e2e/README.md
git commit -m "test(#124): make the e2e coverage table a checked contract"
```

---

### Task 2: One linear journey across pack, detail and collection

**Files:**
- Modify: `tests/e2e/journey.spec.ts`
- Create: `tests/e2e/support/pack-flow.ts` (the three pack helpers, only if B4 did not export them)
- Test: `tests/e2e/journey.spec.ts`

**Interfaces:**
- Consumes: `mockCatalogue`, `READY_MANIFEST`, `tile(page, id)`, `cardDialog(page)`, `focusId(page)`, `watchPageErrors`.
- Produces: `tests/e2e/support/pack-flow.ts` with `openPack(page)`, `revealAll(page)`, `revealFirstTwoThenSkip(page)`, `closePack(page)`. `READY_MANIFEST.photos` has **eight** cards, so the labels are `Du hast 4 von 8 gesammelt.` and `You have collected 4 of 8.` — both read from `progress.overall`, not from a literal in the test.
- Produces: `test("E-JRN-09/11/12: reveal, progress, language and reload agree")` — after a full reveal and close, `#catalogue-label` reads the DE line; after the language switch it reads the EN line and `<html lang="en">`; after reload both survive; after a mid-reveal skip of two the count gains 2, not 4.

- [ ] **Step 1: Write the failing test**

```ts
test("E-JRN-09/11/12: progress follows what was revealed, the switch persists, reload keeps both", async ({ page }) => {
  const errors = watchPageErrors(page);
  await page.goto("/");

  await openPack(page);
  await revealAll(page);
  await closePack(page);
  await expect(page.locator("#catalogue-label")).toHaveText(`Du hast 4 von ${READY_MANIFEST.photos.length} gesammelt.`);

  await page.getByRole("button", { name: "EN — Englisch", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("#catalogue-label")).toHaveText(
    `You have collected 4 of ${READY_MANIFEST.photos.length}.`,
  );

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("#catalogue-label")).toHaveText(
    `You have collected 4 of ${READY_MANIFEST.photos.length}.`,
  );

  await openPack(page);
  await revealFirstTwoThenSkip(page);
  await closePack(page);
  await expect(page.locator("#catalogue-label")).toHaveText(
    `You have collected 6 of ${READY_MANIFEST.photos.length}.`,
  );
  expectNoPageErrors(errors);
});
```

The pack helpers are the **only** new code in this task. If B4 exports its own, import those and delete the duplicate; do not re-implement reveal timing, the summary announcement or the opening state.

- [ ] **Step 2: Run it to verify it fails**

Run: `npx playwright test tests/e2e/journey.spec.ts -g "E-JRN-09" --project=chromium`
Expected: FAIL — `tests/e2e/support/pack-flow.ts` does not exist, or the progress line does not survive the reload.

- [ ] **Step 3: Implement only the glue**

Add the test to `journey.spec.ts` and the four helpers to `tests/e2e/support/pack-flow.ts`. Do not re-assert reveal order, the summary announcement or the opening state; those are B4's rows. The assertion surface is `#catalogue-label`, `<html lang>`, and storage after reload.

- [ ] **Step 4: Run it in four projects**

Run: `npx playwright test tests/e2e/journey.spec.ts --project=chromium --project=webkit --project=mobile-chrome --project=mobile-safari`
Expected: PASS in all four. If webkit fails on the language switch's focus, record it and fix the app only if B3/B6's contract says focus must be re-anchored; otherwise file the defect.

- [ ] **Step 5: Commit**

```bash
git add tests/e2e/journey.spec.ts tests/e2e/support/pack-flow.ts
git commit -m "test(#124): E-JRN-09/11/12 across pack, progress and reload"
```

---

### Task 3: DOM order and the switch re-anchor

**Files:**
- Modify: `tests/e2e/keyboard.spec.ts`
- Test: `tests/e2e/keyboard.spec.ts`

**Interfaces:**
- Consumes: `focusId(page)`, `activeTag(page)` and `tilesReadInDomOrder(page)` from `tests/e2e/support/app.ts`; `READY_MANIFEST` for the first tile id.
- Produces: E-KBD-03 (the collection tiles read in DOM order) and the E-FOC-13 half that proves a language switch re-anchors to the same `data-focus-id`. **E-KBD-05 and E-KBD-10 already ship** in this file from #24; this task verifies them in the four-project run and does not re-author them.

- [ ] **Step 1: Write the failing test**

```ts
test("E-KBD-03/13: tiles read in DOM order and the switch keeps the focus anchor", async ({ page }) => {
  await page.goto("/");
  const firstTile = READY_MANIFEST.photos[0].id;

  // E-KBD-03 — the tile order is the visual order, read from geometry.
  expect(await tilesReadInDomOrder(page)).toBe(true);

  // E-FOC-13 — focus a tile, switch language by keyboard, stay anchored.
  await page.locator(`[data-focus-id="${firstTile}"]`).focus();
  await page.getByRole("button", { name: "EN — Englisch", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect.poll(() => focusId(page)).toBe(firstTile);
  expect(await activeTag(page)).not.toBe("BODY");
});
```

E-KBD-03 is the invariant "DOM order equals visual order"; the exact label list in `stage-landing.md` §7 is a design target, not a stable assertion, and is not transcribed here. `activeTag` and `tilesReadInDomOrder` are shipped helpers (`tests/e2e/support/app.ts:37`, `:183`).

- [ ] **Step 2: Run it to verify it fails**

Run: `npx playwright test tests/e2e/keyboard.spec.ts -g "E-KBD-03" --project=chromium`
Expected: FAIL — the focus anchor is dropped on the switch, or the collection order differs.

- [ ] **Step 3: Implement and keep the file pointer-free**

ESLint bans `.click()`, `.dblclick()`, `.tap()` and `.hover()` in this file (`eslint.config.js:96`). Activate the language switch with `focus()` + `Enter`; never use a pointer helper as a shortcut.

- [ ] **Step 4: Run the file in four projects**

Run: `npx playwright test tests/e2e/keyboard.spec.ts --project=chromium --project=webkit --project=mobile-chrome --project=mobile-safari`
Expected: PASS. A webkit-only failure records the engine and the key event; it is not skipped.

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
  await openPack(page);
  await revealAll(page);
  await closePack(page);
  const after = await fill.evaluate((el) => getComputedStyle(el).width);
  expect(after).not.toBe(before);
  expect(await fill.evaluate((el) => el.getAnimations().length)).toBe(0);
  expect(await fill.evaluate((el) => getComputedStyle(el).transitionDuration)).toMatch(/^0s/);

  const sound = page.getByRole("button", { name: /Ton|Sound/ });
  const beforePressed = await sound.getAttribute("aria-pressed");
  await sound.click();
  await expect(sound).toHaveAttribute("aria-pressed", beforePressed === "true" ? "false" : "true");
  await expect
    .poll(() =>
      page.evaluate(() => {
        const raw = localStorage.getItem("lucky-elsa.sound.v2");
        return raw === null ? null : (JSON.parse(raw) as { data: boolean }).data;
      }),
    )
    .toBe(beforePressed === "true" ? false : true);
});
```

The sound key is `lucky-elsa.sound.v2` and its payload is the ADR-0003 `{v,data}` envelope (`src/lib/io/persistence.svelte.ts:22`), so the assertion reads `.data`, not the raw string. `aria-pressed` is the visible state the visitor hears described.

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

### Task 5: The focus chain — detail → another pack

**Files:**
- Modify: `tests/e2e/focus-return.spec.ts`
- Test: `tests/e2e/focus-return.spec.ts`

**Interfaces:**
- Consumes: `focusId(page)`, `cardDialog(page)`, `tile(page, id)`, `READY_MANIFEST`.
- Produces: E-FOC-09 (the detail's "another pack" leaves focus inside the reopened pack surface, never `<body>`). **E-FOC-12 is recorded as superseded, not owned**: the test-plan row assumes a `Diplom` dialog, and B7 ships the capstone as an inline collection-header surface with no dialog to open or close. The README row names B7 and the supersession.

- [ ] **Step 1: Write the failing test**

```ts
test("E-FOC-09: detail → another pack keeps focus inside the reopened pack", async ({ page }) => {
  const first = READY_MANIFEST.photos[0];
  await page.goto("/");
  await page.locator(`[data-focus-id="${first.id}"]`).focus();
  await page.keyboard.press("Enter");
  await expect(cardDialog(page)).toBeVisible();

  const again = page.getByRole("button", { name: /Noch ein Pack|Another pack/ });
  await expect(again).toBeVisible();
  await again.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe("BODY");
});
```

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
git commit -m "test(#124): E-FOC-09 another-pack focus chain"
```

---

### Task 6: Manifest error states — E-ERR-01…13

**Files:**
- Create: `tests/e2e/errors.manifest.spec.ts`
- Create: `tests/e2e/support/errors.ts`
- Test: `tests/e2e/errors.manifest.spec.ts`

**Interfaces:**
- Consumes: `mockCatalogue(page, body)`, `watchPageErrors`, `expectNoPageErrors`, and the real phase contract from `src/lib/stores/catalogue.svelte.ts:12` — `CataloguePhase = "loading" | "ready" | "empty" | "error"`. There is no `network-error`, `invalid` or `loading-settled` phase; the store's `dropped` counter carries the malformed-entry count.
- Produces: `mockManifest(page, scenario)` where `scenario` is one of `"php-500"`, `"php-timeout"`, `"php-nonjson"`, `"both-timeout"`, `"empty"`, `"legendary"`, `"stale-json"`, `"abort"`; and `expectCatalogueState(page, phase, options?)` which reads the rendered copy for the four real phases.

- [ ] **Step 1: Write the failing tests**

```ts
const CASES = [
  { id: "E-ERR-01", scenario: "php-500", phase: "ready" },
  { id: "E-ERR-02", scenario: "php-timeout", phase: "ready" },
  { id: "E-ERR-03", scenario: "php-nonjson", phase: "ready" },
  { id: "E-ERR-05", scenario: "both-timeout", phase: "error" },
  { id: "E-ERR-07", scenario: "empty", phase: "empty" },
  { id: "E-ERR-10", scenario: "legendary", phase: "ready" },
  { id: "E-ERR-12", scenario: "stale-json", phase: "ready" },
] as const;

for (const row of CASES) {
  test(`${row.id}: ${row.scenario}`, async ({ page }) => {
    await mockManifest(page, row.scenario);
    await page.goto("/");
    await expectCatalogueState(page, row.phase, { timeout: row.id === "E-ERR-05" ? 9_000 : 5_000 });
    if (row.id === "E-ERR-01") {
      await expect(page.locator("#catalogue-label")).not.toHaveText("Die Sammlung kommt gleich wieder.");
    }
    if (row.id === "E-ERR-10") {
      await expect(page.getByText(/legendary/i)).toHaveCount(0);
    }
  });
}

test("E-ERR-08: empty and error stay distinct in copy and action", async ({ page }) => {
  await mockManifest(page, "empty");
  await page.goto("/");
  await expectCatalogueState(page, "empty");
  await expect(page.locator("#catalogue-label")).toHaveText("Leer, aber bereit");
  await expect(page.locator(".collection__empty")).toContainText("Noch keine Karten.");
  await expect(page.getByRole("button", { name: "Noch keine Karten", exact: true })).toBeDisabled();

  await page.unrouteAll({ behavior: "ignoreErrors" });
  await mockManifest(page, "both-timeout");
  await page.reload();
  await expectCatalogueState(page, "error");
  await expect(page.locator("#catalogue-label")).toHaveText("Die Sammlung kommt gleich wieder.");
  await expect(page.locator(".collection__empty")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Noch keine Karten", exact: true })).toHaveCount(0);
});

test("E-ERR-11: the error copy switches language without a reload", async ({ page }) => {
  await mockManifest(page, "both-timeout");
  await page.goto("/");
  await expect(page.locator("#catalogue-label")).toHaveText("Die Sammlung kommt gleich wieder.");
  await page.getByRole("button", { name: "EN — Englisch", exact: true }).click();
  await expect(page.locator("#catalogue-label")).toHaveText("The collection will be back shortly.");
});

test("E-ERR-13: an aborted manifest leaves no unhandled rejection and no stuck shell", async ({ page }) => {
  const errors = watchPageErrors(page);
  await page.route("**/photos.php*", (route) => route.abort("aborted"));
  await page.route("**/photos.json*", (route) => route.abort("aborted"));
  await page.goto("/");
  await expect(page.locator("#open-pack")).toBeVisible();
  await expect.poll(() => page.getByText("Karten werden gesucht").count()).toBe(0);
  expectNoPageErrors(errors);
});
```

E-ERR-04 and E-ERR-06 need a retry control the base does not render; E-ERR-09 needs the `dropped` count surfaced, which no component reads. Both defects are filed in Task 0 and those IDs stay in the blocked table, not in this file. Do not write them as always-red tests.

- [ ] **Step 2: Run it to verify it fails**

Run: `npx playwright test tests/e2e/errors.manifest.spec.ts --project=chromium`
Expected: FAIL — the helper does not exist; E-ERR-05's timeout copy and E-ERR-13's abort guard are the first assertions to land.

- [ ] **Step 3: Implement the support module and the matrix**

`mockManifest` installs `page.route` for `**/photos.php*` and `**/photos.json*` with the scenario's status, body and delay; a timeout is `route.fulfill` after a `setTimeout` **inside the route handler**, wrapped in `try/catch` so an aborted request does not throw in the handler. `expectCatalogueState` reads `#catalogue-label` for the phase copy: `Karten werden gesucht` for loading, the progress line for ready, `Leer, aber bereit` for empty, `Die Sammlung kommt gleich wieder.` for error. There is no `data-phase` attribute to read.

- [ ] **Step 4: Run it and record the blocked rows**

Run: `npx playwright test tests/e2e/errors.manifest.spec.ts --project=chromium`
Expected: PASS for 01/02/03/05/07/08/10/11/12/13. E-ERR-04/06/09 stay blocked on the Task 0 defects, with issue numbers in the coverage table.

- [ ] **Step 5: Commit**

```bash
git add tests/e2e/errors.manifest.spec.ts tests/e2e/support/errors.ts
git commit -m "test(#124): the manifest error matrix against the real phase contract"
```

---

### Task 7: Image error states — the shipped rows

**Files:**
- Create: `tests/e2e/errors.images.spec.ts`
- Create: `tests/e2e/support/image-failures.ts`
- Test: `tests/e2e/errors.images.spec.ts`

**Interfaces:**
- Consumes: `READY_MANIFEST`, `CARD_TILES`, `tile(page, id)`, `mockCatalogue`, `watchPageErrors`, `escapeRegExp`; B6's `tests/e2e/support/images.ts` for synthetic buffers and request logs — this task does **not** create that file.
- Produces: `mockImageFailures(page, ids: readonly string[])` (routes the fixture's rendition URLs for those ids to a 404) and `expectTileReadable(page, id)` (the tile's accessible name and visible `.tile__name` are present; no dialog). The tile surface is `CardTile.svelte`, whose `<img>` is unconditional (`:67-78`); it has no printed-frame branch and no `.zone` bands, so E-IMG-01/02 (a missing image must fall back without a broken-image glyph) cannot pass and are filed as a CardTile defect in Task 0, not written here.

- [ ] **Step 1: Write the failing tests**

```ts
test("E-IMG-05/06/07: three of eight images fail and the loop survives", async ({ page }) => {
  const failing = READY_MANIFEST.photos.slice(0, 3);
  await mockImageFailures(page, failing.map((card) => card.id));
  await page.goto("/");

  // E-IMG-05 — only the failing tiles degrade; the rest render.
  await expect(page.locator(CARD_TILES)).toHaveCount(READY_MANIFEST.photos.length);
  for (const card of READY_MANIFEST.photos) {
    await expectTileReadable(page, card.id);
  }

  // E-IMG-06/07 — no modal, no alert, and the loop still collects.
  await openPack(page);
  await revealAll(page);
  await closePack(page);
  await expect(page.locator("#catalogue-label")).toContainText("Du hast 4 von 8 gesammelt.");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator("#live-alert")).toHaveText("");
});

test("E-IMG-08: the alt text is the localized alt, never a filename", async ({ page }) => {
  await page.goto("/");
  for (const card of READY_MANIFEST.photos) {
    const image = page.locator(`[data-focus-id="${card.id}"] img`);
    await expect(image).toHaveAttribute("alt", new RegExp(escapeRegExp(card.alt.de)));
    await expect(image).not.toHaveAttribute("alt", /\.(jpe?g|png|webp)/);
  }
});
```

E-IMG-01/02 need a tile image-error frame that does not exist (`CardTile.svelte:67-78` renders the `<img>` unconditionally). They are filed against the entrance/collection surface in Task 0 and stay in the blocked table. E-IMG-03 and E-IMG-04 are the HEIC rows, blocked on the image-integration ticket (#21).

- [ ] **Step 2: Run it to verify it fails**

Run: `npx playwright test tests/e2e/errors.images.spec.ts --project=chromium`
Expected: FAIL — `support/image-failures.ts` does not exist.

- [ ] **Step 3: Implement the routes and the tile assertion**

Route the fixture's `images.*` URLs for the given ids to `route.fulfill({ status: 404 })`; do not touch an original, a download or a `?view=` URL. `expectTileReadable` reads the tile's accessible name and `.tile__name`, not a caption the tile does not render.

- [ ] **Step 4: Run and commit**

Run: `npx playwright test tests/e2e/errors.images.spec.ts --project=chromium --project=webkit`
Expected: PASS for 05/06/07/08; 01/02 recorded as a CardTile defect, 03/04 blocked on #21.

```bash
git add tests/e2e/errors.images.spec.ts tests/e2e/support/image-failures.ts
git commit -m "test(#124): the image error matrix on the shipped tile surface"
```

---

### Task 8: Max-strings overflow and the card zone contract

**Files:**
- Create: `tests/fixtures/manifest.max-strings.json`
- Create: `tests/e2e/support/max-strings.ts`
- Modify: `tests/e2e/overflow.spec.ts`
- Test: `tests/e2e/overflow.spec.ts`

**Interfaces:**
- Consumes: the copy deck's published caps, `docs/test-plan.md` §6.7, `mockCatalogue`, `tile(page, id)` and `cardDialog(page)`.
- Produces: `MAX_STRINGS` — one object per string field with a `cap` and a `value` of exactly that length, generated once and checked into the fixture; and E-OVF-06, which opens the detail dialog and asserts every card zone satisfies `scrollHeight <= clientHeight + 1` and `scrollWidth <= clientWidth + 1` with the fixture loaded.

- [ ] **Step 1: Write the failing test**

```ts
test("E-OVF-06: every card zone holds at the longest permitted strings", async ({ page }) => {
  const first = MANIFEST_MAX_STRINGS.photos[0].id;
  await mockCatalogue(page, MANIFEST_MAX_STRINGS);
  await page.goto("/");
  await tile(page, first).focus();
  await page.keyboard.press("Enter");
  await expect(cardDialog(page)).toBeVisible();

  const zones = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("dialog[open] .card-face .zone")].map((zone) => ({
      name: zone.className,
      sh: zone.scrollHeight,
      ch: zone.clientHeight,
      sw: zone.scrollWidth,
      cw: zone.clientWidth,
    })),
  );
  expect(zones).toHaveLength(6);
  for (const zone of zones) {
    expect(zone.sh, `${zone.name} height`).toBeLessThanOrEqual(zone.ch + 1);
    expect(zone.sw, `${zone.name} width`).toBeLessThanOrEqual(zone.cw + 1);
  }
});
```

The zones exist only in `CardFace.svelte`, which is rendered by the open detail dialog (and by `?slice=1`); `data-focus-id` is on the `CardTile` button and the CTA, so a `[data-focus-id] .zone` query returns zero. Measuring the open dialog is the surface the contract is about.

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
- Consumes: `READY_MANIFEST`, `tile(page, id)`, `cardDialog(page)`.
- Produces: `openRoom(page, id)` (focus the tile and press `Enter`) and `swipe(page, { dx, dy, steps })` built on real pointer events; three rows: E-BRW-05 (a horizontal delta ≥ 40 px navigates; a vertical-dominant gesture scrolls the page), E-BRW-08 (`?photo=` updates via `replaceState` and Back does not close the dialog), E-BRW-12 (the input path is a `PointerEvent`, not a synthetic `TouchEvent`).

- [ ] **Step 1: Write the failing tests**

```ts
const first = READY_MANIFEST.photos[0].id;

test("E-BRW-05/07: a 40 px horizontal drag navigates, a vertical one scrolls", async ({ page }) => {
  await page.goto("/");
  await openRoom(page, first);
  const before = new URL(page.url()).searchParams.get("photo");
  await swipe(page, { dx: 48, dy: 4, steps: 4 });
  await expect.poll(() => new URL(page.url()).searchParams.get("photo")).not.toBe(before);
  const scrollBefore = await page.evaluate(() => document.scrollingElement?.scrollTop ?? 0);
  await swipe(page, { dx: 4, dy: 60, steps: 4 });
  await expect.poll(() => page.evaluate(() => document.scrollingElement?.scrollTop ?? 0)).toBeGreaterThan(scrollBefore);
});

test("E-BRW-08/12: history updates in place, Back keeps the dialog, the input is a pointer", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __inputs: string[] }).__inputs = [];
    window.addEventListener("pointerdown", () => (window as unknown as { __inputs: string[] }).__inputs.push("pointer"), true);
    window.addEventListener("touchstart", () => (window as unknown as { __inputs: string[] }).__inputs.push("touch"), true);
  });
  await page.goto("/");
  await openRoom(page, first);
  const firstUrl = new URL(page.url()).href;
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => page.url()).not.toBe(firstUrl);
  await page.goBack();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __inputs: string[] }).__inputs)).toContain("pointer");
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx playwright test tests/e2e/browse.spec.ts -g "E-BRW-05" --project=mobile-chrome`
Expected: FAIL — the helper does not exist.

- [ ] **Step 3: Implement the swipe helper**

Use `page.touchscreen.tap` only for the tap case; a drag is a sequence of `page.mouse` moves with `steps`, or CDP `Input.dispatchTouchEvent` on Chromium. `openRoom` lives in `tests/e2e/support/pack-flow.ts` beside the pack helpers. The helper must not call `waitForTimeout`; it waits on the URL or the announced line.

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
- Produces: E-AXE-02 (pack mid-reveal and settled), E-AXE-05 (empty and error), and the EN halves of E-AXE-01/03/04 now that #16 ships the switch. Every row seeds the surface and asserts the seeded state is present before the scan, so an empty surface cannot pass.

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

test("E-AXE-05: empty and error are clean", async ({ page }) => {
  await mockCatalogue(page, EMPTY_MANIFEST);
  await page.goto("/");
  await expect(page.locator("#catalogue-label")).toHaveText("Leer, aber bereit");
  await expect(blockingViolations(await analyzeA11y(page))).toEqual([]);
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await mockCatalogueError(page);
  await page.reload();
  await expect(page.locator("#catalogue-label")).toHaveText("Die Sammlung kommt gleich wieder.");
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
- **Type consistency:** `mockManifest`, `expectCatalogueState`, `mockImageFailures`, `expectTileReadable`, `MAX_STRINGS`, `openRoom`, `swipe`, `openPack`, `revealAll` and `revealFirstTwoThenSkip` are each defined in the task that uses them. `focusId`, `activeTag` and `tilesReadInDomOrder` are consumed from `tests/e2e/support/app.ts`, never redefined here.
- **Review Focus:** each line names a task and a test. The missing-retry risk is Task 0 plus the blocked E-ERR-04/06; the cross-surface gap is Task 2's single test; the skip rule is Task 2's second half; the re-anchor is Task 3; the max-strings fixture is Task 8's generator test.
- **Proportion:** the plan is longer than the specs it adds only by the matrix and the blocked-row discipline, which is the ticket's substance. No app code is transcribed.
