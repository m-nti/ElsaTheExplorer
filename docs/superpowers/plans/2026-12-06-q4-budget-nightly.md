# Q4 Budget Gate and Nightly Matrix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make `docs/test-plan.md` §8.1 gate 9 real — page weight measured from the built `dist/` against per-route ceilings — prove every gate in the chain can go red, add the §8.3 nightly matrix across four Playwright projects, the `pwa` project and two Chromium builds, and flip `budget` from pending to enforced.

**Architecture:** B8's Task 22 creates `scripts/budget-check.mjs` and B8's Task 11 makes the build emit `reports/size.json`; this ticket extends that one script rather than adding a second budget job. A page graph is read from the Vite manifest plus `dist/index.html`, so the shell's real entry closure (script, CSS, preloaded fonts, icons) is measured, not guessed from a directory walk. `scripts/page-budgets.json` is the single ceiling table; the gate prints one row per route and exits non-zero on the first overrun. The nightly workflow runs the same specs on a schedule and feeds `scripts/flake-report.mjs`, which turns the last runs' JUnit XML into the §9 flake ranking.

**Tech Stack:** Node 26 (`node:zlib`, `node:fs`, `node:path` only), Vite 8.3.8 manifest output, Playwright 1.65.1, Vitest 5.1.1, GitHub Actions on `ubuntu-latest`.

**Spec:** `docs/test-plan.md` §8.1 gate 9, §8.3, §9, §11.2; `docs/architecture.md` Performance Budget; `design/art/art-bible.md` §8 "Performance budget"; `docs/adr/ADR-0009-pwa.md` §4; `docs/adr/ADR-0007-release-deploy.md` §5; the B8 plan's Tasks 1, 11, 22 and 23; ticket #25.

## Global Constraints

- **No new dependency.** Gzip is `zlib.gzipSync`; JSON is `JSON.parse`; XML is read with a bounded regex over Playwright's JUnit output. No YAML parser is added; the nightly workflow is proved by a dispatched run, not by a parser.
- **One budget script.** `scripts/budget-check.mjs` is the gate command. #25 adds a page-graph pass and a route table to it. A second `scripts/budget.mjs` would be the drift this ticket exists to prevent.
- **Ceilings are the ratified numbers, not new opinions:** JS gzip **100,000 B hard cap / 60,000 B target**; CSS gzip **30,000 B** and CSS raw **45,000 B**; each woff2 **30,000 B**; first-load total **250,000 B transfer**; detail JPEG **210,000 B**, pack **110,000 B**, tile **55,000 B**; download JPEG **500,000 B / WebP 350,000 B**; manifest snapshot **2,097,152 B**; precache **409,600 B** gzip and `sw.js` **25,600 B** gzip (owned by gate 10, not duplicated here).
- **Measurement is from the artefact.** No budget reads a source file or a dev server. `dist/` is built by `npm run build` before the gate, and a missing `dist/` is a failure, never a skip.
- **Gates fail closed:** no `--if-present`, no `|| true`, no `continue-on-error`, no `test.fixme`/`test.skip` that hides a capability. `budget` stays pending until the step is green on `ubuntu-latest`; `pwa` stays pending until B8 flips it.
- **Every seeded failure is restored with `git restore`**, verified by `git diff --quiet` before the next row. A seed that is left in the tree is a worse defect than the gate it proved.
- **Nightly is additive.** It never replaces the PR gates and never blocks a merge; a nightly red opens a ticket with the run URL and the failing row.
- **Canon and a11y apply to the evidence doc and to every error string the report prints:** no `!` in a failure line, no water vocabulary, Die Sammlung / The Collection.

## Ceilings as data

| Route | Composition | Ceiling (transfer bytes) | Why |
| --- | --- | --- | --- |
| `shell` | `index.html` gzip + entry JS gzip + entry CSS gzip + preloaded font(s) as served + icon | 250,000 | art-bible §8 first-load total, measured as transfer |
| `shell-js` | every JS chunk in the entry closure, gzip | 100,000 | architecture hard cap; 60,000 is reported as the target |
| `shell-css` | every CSS file in the entry closure, gzip | 30,000 | architecture CSS cap |
| `detail` | shell transfer + one detail rendition | 460,000 | 250,000 + 210,000 JPEG detail ceiling |
| `pack` | shell transfer + four pack renditions | 690,000 | 250,000 + 4 × 110,000 |
| `collection` | shell transfer + 17 tile renditions (16 visible + 1) | 1,185,000 | 250,000 + 17 × 55,000; E-DLV-11's request cap |

The shell row is a **transfer** budget: gzip for HTML, JS and CSS, the served bytes for a woff2, and the icon as served. Comparing raw source bytes to 250,000 would be permanently red and is not the contract (`design/art/art-bible.md:869`; `docs/architecture.md:803-804`).

Two data ceilings stay in this plan but are **not** measured from `dist/`, because no build artefact can produce them: `/photos.php?list=1` ≤ **2,097,152 B** (ADR-0009 snapshot cap) and one `download` rendition ≤ **500,000 B JPEG / 350,000 B WebP** (ADR-0008). They are asserted by E-DLV/E-ORG in Playwright and by #129's curl matrix; the budget gate reports them as `declared`, never as a dist measurement.

The image rows are composition ceilings, not a second copy of the delivery gate: E-DLV-02/03/04 already assert the bytes of each response in Playwright, and this gate asserts that a route cannot exceed the sum of its permitted renditions. A route that ships a fourth pack image, or an original, fails the sum even if every individual response is legal.

### The contract this implements

`docs/test-plan.md` §8.1 gate 9 is binding, verbatim: the command is `node scripts/budget-check.mjs` reading `reports/size.json` plus the image ledger; it fails when JS gzip exceeds the **100 KB hard cap** (the 60 KB target is reported), CSS gzip exceeds **30 KB** including `styled-system/`, any render response is over its §4.3 per-format ceiling, any download response is over **500,000 B JPEG / 350,000 B WebP**, or any original appears in the UI ledger.

Two decisions are recorded here rather than left implicit. First, the script **writes** `reports/size.json` from `dist/` on every run (`writeSizeReport`) and then reads it back: the contract names that artefact, and a report left from an earlier build would make the gate a claim about a tree that is no longer on disk. Second, the page-weight table is the per-route expression of the same ceilings, not a second budget — there is one script, one fixture and one exit code.

## Review Focus

- **A page weight that counts the directory, not the page.** `dist/` also holds the service worker, every lazy chunk and every icon; summing it would fail forever. Pinned by Task 1's fixture with a reachable entry, an unreachable lazy chunk and an icon, asserting only the entry closure is in `shell`.
- **A route ceiling that is never exercised.** A table with no failing fixture is a comment. Pinned by Task 3's seeded overrun per route (one fixture per ceiling, each red) and by Task 8's row for gate 9 in the chain log.
- **A gate declared enforced while its step is named differently in `ci.yml`.** The ratchet only sees a bare `run: npm run gate:budget`. Pinned by Task 5's `ci-gates` fixture, which removes the step and expects exit 1.
- **A nightly that runs the PR matrix twice and calls it "two Chromium builds".** Pinned by Task 6's matrix: four projects, the `pwa` project, and the `chrome` channel as a second build, with the channel named in the job's environment and the browser build recorded in the run log.
- **A flake report that ranks a test by failure count instead of fail-to-pass transitions.** A test that fails every run is broken, not flaky. Pinned by Task 7's fixture: one always-failing case is excluded from the flake ranking and listed as broken.

---

### Task 1: Read the page graph from the built artefact

**Files:**
- Create: `scripts/page-weight.mjs`
- Modify: `vite.config.ts` (`build.manifest: true`)
- Create: `tests/fixtures/page-weight/` (a miniature `dist/` with `.vite/manifest.json`, `index.html`, one entry JS, one CSS, one font, one icon, one lazy chunk)
- Test: `tests/unit/page-weight.test.ts`

**Interfaces:**
- Produces: `readPageGraph(distDir: string): PageGraph`, where `AssetRef = { path: string; raw: number; gzip: number; kind: "html" | "js" | "css" | "font" | "icon" }`, `MeasuredRoute = { id: "shell" | "shell-js" | "shell-css"; assets: AssetRef[]; raw: number; gzip: number; transfer: number }`, `DeclaredCeiling = { id: "detail" | "pack" | "collection" | "manifest" | "download"; ceilingBytes: number; source: string }`, and `PageGraph = { routes: MeasuredRoute[]; declared: DeclaredCeiling[]; missing: string[] }`. `readPageGraph` parses `dist/.vite/manifest.json` for the entry closure (the entry's `file`, its `css`, and its `imports` recursively), adds every `index.html` preload and icon, and never includes a chunk no entry imports. A referenced file that is absent is pushed to `missing`, not silently skipped.
- Produces: `gzipBytes(path: string): number` — `zlib.gzipSync` with level 9, deterministic.
- Produces: `writeSizeReport(distDir: string, out: string): void` — writes `reports/size.json` as `{ builtAt, assets: AssetRef[], routes: MeasuredRoute[] }`, creating `reports/`. This is the artefact §8.1 names; the gate writes it, then reads it.

- [ ] **Step 1: Write the failing test**

```ts
import { readFileSync, rmSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readPageGraph, writeSizeReport } from "../../scripts/page-weight.mjs";

const DIST = "tests/fixtures/page-weight";

describe("page graph", () => {
  it("measures the entry closure and never the whole directory", () => {
    const graph = readPageGraph(DIST);
    const shell = graph.routes.find((route) => route.id === "shell");
    expect(shell).toBeDefined();
    expect(shell!.assets.map((asset) => asset.path).sort()).toEqual([
      "assets/app-abc123.css",
      "assets/app-abc123.js",
      "assets/chivo-latin.woff2",
      "favicon.svg",
      "index.html",
    ]);
    expect(shell!.assets.some((asset) => asset.path.includes("lazy"))).toBe(false);
  });

  it("reports a manifest entry whose file is absent instead of skipping it", () => {
    const graph = readPageGraph("tests/fixtures/page-weight-missing");
    expect(graph.missing).toContain("assets/gone-999.js");
  });

  it("gzip is deterministic and smaller than the raw file", () => {
    const graph = readPageGraph(DIST);
    const js = graph.routes[0].assets.find((asset) => asset.kind === "js")!;
    expect(js.gzip).toBeLessThan(js.raw);
    expect(js.gzip).toBeGreaterThan(0);
  });

  it("writes the size report the gate reads", () => {
    writeSizeReport(DIST, "reports/fixture-size.json");
    const report = JSON.parse(readFileSync("reports/fixture-size.json", "utf8"));
    expect(report.routes.map((route: { id: string }) => route.id)).toEqual(["shell", "shell-js", "shell-css"]);
    rmSync("reports/fixture-size.json");
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run --project unit tests/unit/page-weight.test.ts`
Expected: FAIL — `scripts/page-weight.mjs` does not exist.

- [ ] **Step 3: Implement the graph reader**

Set `build.manifest: true` in `vite.config.ts`; Vite then writes `dist/.vite/manifest.json` with `file`, `css`, `assets` and `imports` per entry. Parse it, walk `imports` with a visited set, resolve each path under `distDir`, and `statSync`/`gzipSync` each file once. Build the `shell` route from the `index.html` entry plus the `<link rel="modulepreload">`, `<link rel="stylesheet">` and `<link rel="icon">` hrefs parsed from `dist/index.html`; `transfer` is the gzip size for HTML/JS/CSS and the served size for a woff2 or icon. Do not include `sw.js`, `manifest.webmanifest`, or a chunk only reachable from a dynamic import. `writeSizeReport` writes the same graph to `reports/size.json`.

- [ ] **Step 4: Run it to verify it passes**

Run: `npx vitest run --project unit tests/unit/page-weight.test.ts; npm run build; node -e "import('./scripts/page-weight.mjs').then(m=>console.log(m.readPageGraph('dist').routes.map(r=>r.id+':'+r.transfer)))"`
Expected: PASS, 4 cases; the real build prints `shell:<n>`, `shell-js:<n>`, `shell-css:<n>` and no `missing` entry.

- [ ] **Step 5: Commit**

```bash
git add scripts/page-weight.mjs vite.config.ts tests/unit/page-weight.test.ts tests/fixtures/page-weight tests/fixtures/page-weight-missing
git commit -m "feat(#25): read page weight from the built entry closure"
```

---

### Task 2: The ceiling table as one source

**Files:**
- Create: `scripts/page-budgets.json`
- Create: `tests/unit/page-budgets.test.ts`
- Test: `tests/unit/page-budgets.test.ts`

**Interfaces:**
- Produces: `scripts/page-budgets.json` with `routes` — `shell`, `shell-js`, `shell-css` (measured from `dist/`) and `detail`, `pack`, `collection` (composition) — each `{ id, ceilingBytes, kind, composition }`, plus a `declared` block for `manifest` and `download` (`{ id, ceilingBytes, source }`), and `jsGzipCap`, `jsGzipTarget`, `cssGzipCap`, `cssRawCap`, `fontBytes`, `precacheGzip`, `workerGzip`. `tests/unit/page-budgets.test.ts` pins every number to the values in Global Constraints and to `design/tokens` where a token exists; it also pins `tests/fixtures/image-budgets.json` (B8's ledger) to the same rendition ceilings, so the two files cannot drift.

- [ ] **Step 1: Write the failing test**

```ts
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const budgets = JSON.parse(readFileSync("scripts/page-budgets.json", "utf8"));
const images = JSON.parse(readFileSync("tests/fixtures/image-budgets.json", "utf8"));

describe("page budgets", () => {
  it("pins the measured and composition route ceilings", () => {
    expect(budgets.routes.shell.ceilingBytes).toBe(250_000);
    expect(budgets.routes["shell-js"].ceilingBytes).toBe(100_000);
    expect(budgets.routes["shell-css"].ceilingBytes).toBe(30_000);
    expect(budgets.routes.detail.ceilingBytes).toBe(460_000);
    expect(budgets.routes.pack.ceilingBytes).toBe(690_000);
    expect(budgets.routes.collection.ceilingBytes).toBe(1_185_000);
  });

  it("keeps the two data ceilings declared, not measured from dist", () => {
    expect(budgets.declared.manifest.ceilingBytes).toBe(2_097_152);
    expect(budgets.declared.manifest.source).toContain("ADR-0009");
    expect(budgets.declared.download.ceilingBytes).toBe(500_000);
    expect(budgets.declared.download.source).toContain("ADR-0008");
  });

  it("pins the byte caps the architecture ratified", () => {
    expect(budgets.jsGzipCap).toBe(100_000);
    expect(budgets.jsGzipTarget).toBe(60_000);
    expect(budgets.cssGzipCap).toBe(30_000);
    expect(budgets.cssRawCap).toBe(45_000);
    expect(budgets.fontBytes).toBe(30_000);
    expect(budgets.precacheGzip).toBe(409_600);
    expect(budgets.workerGzip).toBe(25_600);
  });

  it("agrees with B8's image ledger", () => {
    expect(images.renditions.tile.jpeg).toBe(55_000);
    expect(images.renditions.pack.jpeg).toBe(110_000);
    expect(images.renditions.detail.jpeg).toBe(210_000);
    expect(images.renditions.download.jpeg).toBe(500_000);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run --project unit tests/unit/page-budgets.test.ts`
Expected: FAIL — the file does not exist.

- [ ] **Step 3: Write the table**

Create `scripts/page-budgets.json` with exactly the numbers above and a `composition` string per route that names its arithmetic (`250000 + 210000`, and so on). A future ceiling change edits this file and the test in the same commit; no other module holds a copy. `declared` entries are reported by the gate but never compared to a dist measurement.

- [ ] **Step 4: Run it and commit**

Run: `npx vitest run --project unit tests/unit/page-budgets.test.ts`
Expected: PASS, 4 cases.

```bash
git add scripts/page-budgets.json tests/unit/page-budgets.test.ts
git commit -m "feat(#25): one ceiling table for page weight"
```

---

### Task 3: Extend the budget gate and print a route table

**Files:**
- Modify: `scripts/budget-check.mjs`
- Create: `tests/fixtures/budget-overrun/` (one fixture per route, each over by one byte)
- Test: `tests/unit/budget-check.test.ts` (extend B8's file)

**Interfaces:**
- Consumes: `readPageGraph`, `writeSizeReport`, `scripts/page-budgets.json`, B8's `LIMITS` and `tests/fixtures/image-budgets.json`.
- Produces: `checkBudget({ distDir = "dist", budgets = "scripts/page-budgets.json" }): { ok: boolean; rows: BudgetRow[]; declared: DeclaredRow[]; failures: string[] }` where `BudgetRow = { route, transfer, ceiling, ok }` and `DeclaredRow = { route, ceiling, source }`; the CLI writes `reports/size.json`, prints a fixed-width table, then a `declared` block, and exits 1 on any `failures`. The existing JS/CSS/image checks stay and run first; the route table runs second. A missing `dist/.vite/manifest.json` fails with `budget: dist/.vite/manifest.json is missing — run npm run build`.

- [ ] **Step 1: Write the failing tests**

```ts
it("fails a shell one byte over its ceiling and names the route and the number", () => {
  const result = checkBudget({ distDir: "tests/fixtures/budget-overrun/shell" });
  expect(result.ok).toBe(false);
  expect(result.failures[0]).toContain("shell");
  expect(result.failures[0]).toContain("250001");
});

it("prints one row per measured route, in table order", () => {
  const result = checkBudget({ distDir: "tests/fixtures/page-weight" });
  expect(result.rows.map((row) => row.route)).toEqual(["shell", "shell-js", "shell-css", "detail", "pack", "collection"]);
});

it("reports the two data ceilings as declared, never measured", () => {
  const result = checkBudget({ distDir: "tests/fixtures/page-weight" });
  expect(result.declared.map((row) => row.route)).toEqual(["manifest", "download"]);
  expect(result.declared[0].source).toContain("ADR-0009");
});

it("does not let a smaller route mask a larger one", () => {
  const result = checkBudget({ distDir: "tests/fixtures/budget-overrun/collection" });
  expect(result.ok).toBe(false);
  expect(result.failures.join(" ")).toContain("collection");
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run --project unit tests/unit/budget-check.test.ts`
Expected: FAIL — `checkBudget` does not exist.

- [ ] **Step 3: Implement the table pass**

Keep B8's existing checks. Call `writeSizeReport(distDir, "reports/size.json")`, then read it back. For each measured route, sum its `transfer` (gzip for text, served bytes for a woff2/icon) and compare to `ceilingBytes`; for the composition routes, add the image constants from `page-budgets.json`. Collect one line per failure: `budget: <route> <transfer> B over ceiling <ceiling> B (<composition>)`. Print `budget: <n> routes, <m> over · declared: manifest <n>, download <n>` at the end. Never short-circuit on the first failure: the operator needs the whole table.

- [ ] **Step 4: Run and seed each route**

Run: `npx vitest run --project unit tests/unit/budget-check.test.ts; node scripts/budget-check.mjs`
Expected: PASS; the real build prints a table whose `shell` row is under 250,000 and whose every `ok` column is `yes`. Then, for each route fixture, run the CLI and record the red line in the evidence doc (Task 8).

- [ ] **Step 5: Commit**

```bash
git add scripts/budget-check.mjs tests/unit/budget-check.test.ts tests/fixtures/budget-overrun
git commit -m "feat(#25): per-route page weight in the budget gate"
```

---

### Task 4: The image ledger and the no-original backstop

**Files:**
- Modify: `scripts/budget-check.mjs`
- Modify: `tests/unit/budget-check.test.ts`
- Test: `tests/unit/budget-check.test.ts`

**Interfaces:**
- Consumes: B8's `LIMITS` and the existing `/photos/<original>` scan over `dist/**/*.{html,js,css}`.
- Produces: a ledger pass that reads `photos.json` and, for every entry with an `images` block, applies ADR-0004's shape — `Record<'tile'|'pack'|'detail'|'download', { jpeg, webp, w, h }>`. A rendition must carry both formats, a URL whose `size=` names that rung, and positive `w`/`h`; a block with a bare `photos/<file>` URL fails the whole entry (ADR-0004 §3.3). An entry with no `images` block is counted and reported, not failed. There is no `bytes` field in the contract; the rendered byte ceilings stay in E-DLV. A `dist` reference to a bare `photos/<file>` is a failure with the file and line.

- [ ] **Step 1: Write the failing tests**

```ts
const detailOk = {
  tile: { jpeg: "photos.php?image=x&size=tile&format=jpeg", webp: "photos.php?image=x&size=tile&format=webp", w: 360, h: 480 },
  pack: { jpeg: "photos.php?image=x&size=pack&format=jpeg", webp: "photos.php?image=x&size=pack&format=webp", w: 720, h: 960 },
  detail: { jpeg: "photos.php?image=x&size=detail&format=jpeg", webp: "photos.php?image=x&size=detail&format=webp", w: 1200, h: 1600 },
  download: { jpeg: "photos.php?image=x&size=download&format=jpeg", webp: "photos.php?image=x&size=download&format=webp", w: 1600, h: 2133 },
};

it("fails a rendition whose URL names the wrong ladder size", () => {
  const result = checkLedger({ manifest: { photos: [{ id: "x", images: { ...detailOk, detail: { ...detailOk.detail, jpeg: "photos.php?image=x&size=orig" } } }] } });
  expect(result.ok).toBe(false);
  expect(result.failures[0]).toContain("size=orig");
});

it("fails a rendition that is missing a format or a positive dimension", () => {
  const missingWebp = { ...detailOk, tile: { ...detailOk.tile, webp: undefined } };
  const badHeight = { ...detailOk, pack: { ...detailOk.pack, h: 0 } };
  expect(checkLedger({ manifest: { photos: [{ id: "x", images: missingWebp }] } }).ok).toBe(false);
  expect(checkLedger({ manifest: { photos: [{ id: "x", images: badHeight }] } }).ok).toBe(false);
});

it("fails a block that addresses a bare original", () => {
  const result = checkLedger({ manifest: { photos: [{ id: "x", images: { ...detailOk, tile: { ...detailOk.tile, jpeg: "photos/x.jpg" } } }] } });
  expect(result.ok).toBe(false);
  expect(result.failures[0]).toContain("photos/x.jpg");
});

it("counts an entry with no images instead of failing an empty archive", () => {
  const result = checkLedger({ manifest: { photos: [{ id: "x" }] } });
  expect(result.ok).toBe(true);
  expect(result.reported.withoutImages).toBe(1);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run --project unit tests/unit/budget-check.test.ts`
Expected: FAIL — `checkLedger` does not exist.

- [ ] **Step 3: Implement the ledger pass**

Read `photos.json` from the repository root (not `dist/`, because `dist/photos` is refused by the deploy script). Accept the shipped empty manifest: `photos: []` is a pass with `reported.entries = 0`. For each `images` block, require all four rungs, both formats, `w`/`h` > 0, and a `size=` equal to the rung; a bare `photos/<file>` fails the entry. Do not invent a `bytes` field. The no-original scan keeps B8's pattern and adds the resolved file and line to the message.

- [ ] **Step 4: Run and commit**

Run: `npx vitest run --project unit tests/unit/budget-check.test.ts; node scripts/budget-check.mjs`
Expected: PASS; `ledger: 0 entries, 0 without images` on the shipped `photos.json`.

```bash
git add scripts/budget-check.mjs tests/unit/budget-check.test.ts
git commit -m "feat(#25): image ledger and no-original backstop in the budget gate"
```

---

### Task 5: Wire gate 9 and flip `budget`

**Files:**
- Modify: `package.json`
- Modify: `.github/gates.json`
- Modify: `.github/workflows/ci.yml`
- Modify: `scripts/ci-gates.mjs` (only if #137's `job` field is not yet in the tree; otherwise no change)
- Test: `tests/unit/ci-gates.test.ts`

**Interfaces:**
- Produces: npm script `gate:budget` (`node scripts/budget-check.mjs`) with `pregate:budget` (`npm run build`); `.github/gates.json` moves `budget` out of `pending` and into `enforced` with `{ "id": "budget", "script": "gate:budget", "job": "verify" }`; `ci.yml` gains a bare `run: npm run gate:budget` step **after** Build and before Font byte budget. `pwa` stays pending with #19.

- [ ] **Step 1: Write the failing test**

```ts
it("declares budget enforced and proves its bare verify step", () => {
  const manifest = JSON.parse(readFileSync(".github/gates.json", "utf8"));
  expect(manifest.enforced.some((gate: { id: string }) => gate.id === "budget")).toBe(true);
  expect(manifest.pending.some((gate: { id: string }) => gate.id === "budget")).toBe(false);
  expect(manifest.enforced.find((gate: { id: string }) => gate.id === "budget").job).toBe("verify");
});
```

The existing "backs every declared gate with a bare ci.yml step" case does the rest; it fails until the step exists.

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run --project unit tests/unit/ci-gates.test.ts; npm run ci:gates`
Expected: FAIL — `budget` is still pending and no step exists.

- [ ] **Step 3: Add the script, the manifest row and the step**

`package.json`:

```json
"pregate:budget": "npm run build",
"gate:budget": "node scripts/budget-check.mjs"
```

`ci.yml`, inside the `verify` job after `Build`:

```yaml
      - name: Budget gate (page weight and image ledger)
        run: npm run gate:budget
```

Do not add `|| true`, `--if-present` or `continue-on-error`. Do not duplicate the step in `windows`; the gate reads the Linux build and the Windows job already covers host-sensitive tests.

- [ ] **Step 4: Run the ratchet and the gate**

Run: `npm run ci:gates; npm run gate:budget`
Expected: `ci-gates: 21 enforced (...) · pending: pwa (#19)`; the gate prints the table and exits 0.

- [ ] **Step 5: Commit**

```bash
git add package.json .github/gates.json .github/workflows/ci.yml tests/unit/ci-gates.test.ts
git commit -m "feat(#25): wire gate 9 and enforce the budget gate"
```

---

### Task 6: The nightly matrix

**Files:**
- Create: `.github/workflows/nightly.yml`
- Modify: `playwright.config.ts` (optional `PLAYWRIGHT_CHANNEL`)
- Create: `docs/build/q4-nightly.md` (the run record)
- Test: a dispatched run on the branch

**Interfaces:**
- Produces: `.github/workflows/nightly.yml` with `schedule: cron "30 3 * * *"` and `workflow_dispatch`; job `e2e-matrix` over `project` in `[chromium, webkit, mobile-chrome, mobile-safari]` and `build` in `[bundled, chrome]`, excluding `build: chrome` for every non-Chromium project; job `pwa` running `npm run gate:pwa`; job `flake` downloading both reports with `gh run download` (no unpinned action) and running `node scripts/flake-report.mjs --reports reports --runs 20`. `playwright.config.ts` sets `use.channel` from `process.env.PLAYWRIGHT_CHANNEL` for the Chromium projects only, so the second build is the runner's stable Chrome.

- [ ] **Step 1: Write the workflow**

```yaml
name: Nightly
on:
  schedule:
    - cron: '30 3 * * *'
  workflow_dispatch:

jobs:
  e2e-matrix:
    runs-on: ubuntu-latest
    strategy:
      fail-fast: false
      matrix:
        project: [chromium, webkit, mobile-chrome, mobile-safari]
        build: [bundled, chrome]
        exclude:
          - project: webkit
            build: chrome
          - project: mobile-chrome
            build: chrome
          - project: mobile-safari
            build: chrome
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
      - uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1
        with:
          node-version: 26
          cache: npm
      - run: npm ci
      - run: npx playwright install --with-deps chromium webkit
      - run: npm run e2e -- --project=${{ matrix.project }}
        env:
          PLAYWRIGHT_CHANNEL: ${{ matrix.build == 'chrome' && 'chrome' || '' }}
      - uses: actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02
        if: always()
        with:
          name: nightly-${{ matrix.project }}-${{ matrix.build }}
          path: reports/playwright.xml
```

Add the `pwa` job with `npx playwright install --with-deps chromium` and `npm run gate:pwa`. Add the `flake` job with `needs: [e2e-matrix, pwa]`, `permissions: { contents: read, actions: read }`, and:

```yaml
      - run: gh run download "$GITHUB_RUN_ID" --dir reports --pattern 'nightly-*'
        env:
          GH_TOKEN: ${{ github.token }}
      - run: node scripts/flake-report.mjs --reports reports --runs 20
```

`gh run download` replaces `actions/download-artifact`; the workflow pins every third-party action it does use to a full SHA, and adding an unpinned action for one download would break that rule.

- [ ] **Step 2: Prove the red path first**

Run the workflow with `workflow_dispatch` on the branch. Before the config change, the `chrome` rows fail to launch because the channel is not set; record that, then add the `PLAYWRIGHT_CHANNEL` branch. This is the task's RED: a matrix that cannot fail is not a matrix.

- [ ] **Step 3: Run the nightly green**

Run: `gh workflow run nightly.yml --ref <branch>; gh run watch`
Expected: four bundled rows green, the Chromium `chrome` row green, `pwa` green, `flake` prints `0 flaky`. Paste the run URL into `docs/build/q4-nightly.md`.

- [ ] **Step 4: Commit**

```bash
git add .github/workflows/nightly.yml playwright.config.ts docs/build/q4-nightly.md
git commit -m "ci(#25): nightly four-project, pwa and two-Chromium matrix"
```

---

### Task 7: The flake report

**Files:**
- Create: `scripts/flake-report.mjs`
- Create: `tests/fixtures/flake-junit/` (one clean run, one flaky transition, one always-failing case)
- Test: `tests/unit/flake-report.test.ts`

**Interfaces:**
- Produces: `rankFlakes(reports: string[], { runs = 20, threshold = 2 }): { flaky: FlakeRow[]; broken: BrokenRow[]; runs: number }` where `FlakeRow = { name: string; transitions: number; fails: number }` and `BrokenRow = { name: string; fails: number; runs: number }`. A test with a fail→pass transition in at least `threshold` runs is flaky; a test that failed in every run is **broken** and excluded from `flaky`. The CLI exits 1 only on `flaky` (a broken test is already red in the gate that ran it), prints both tables, and never prints a test's stack.

- [ ] **Step 1: Write the failing test**

```ts
it("ranks a fail-to-pass transition and excludes an always-failing test", () => {
  const result = rankFlakes(["tests/fixtures/flake-junit/run1.xml", "tests/fixtures/flake-junit/run2.xml", "tests/fixtures/flake-junit/run3.xml"]);
  expect(result.flaky.map((row) => row.name)).toEqual(["checkout › retries once"]);
  expect(result.flaky[0].transitions).toBe(2);
  expect(result.broken.map((row) => row.name)).toEqual(["checkout › never passes"]);
});

it("is clean on three identical passing runs", () => {
  const result = rankFlakes(["tests/fixtures/flake-junit/clean1.xml", "tests/fixtures/flake-junit/clean2.xml"]);
  expect(result.flaky).toEqual([]);
  expect(result.broken).toEqual([]);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run --project unit tests/unit/flake-report.test.ts`
Expected: FAIL — the script does not exist.

- [ ] **Step 3: Implement the JUnit reader**

Match `<testcase ... name="…" classname="…"` and a following `<failure` within the same testcase block. Order the files by the run number parsed from the filename or by mtime; a missing run is not a pass. Count transitions as `fail` then `pass` across consecutive runs. Print `flake: <n> flaky, <m> broken in <r> runs`.

- [ ] **Step 4: Run it and commit**

Run: `npx vitest run --project unit tests/unit/flake-report.test.ts; node scripts/flake-report.mjs --reports reports`
Expected: PASS, 2 cases; the local report prints the ranking and exits 0.

```bash
git add scripts/flake-report.mjs tests/unit/flake-report.test.ts tests/fixtures/flake-junit
git commit -m "feat(#25): rank flaky tests from JUnit runs"
```

---

### Task 8: A seeded red for every gate in the chain

**Files:**
- Create: `docs/build/q4-gate-proof.md`
- Test: the commands in the table plus `git diff --quiet`

**Interfaces:**
- Consumes: the 20 enforced gates in `.github/gates.json`, plus `budget` from Task 5 and `pwa` from B8.
- Produces: one evidence row per gate: gate, mutation, command, expected red line, restore. A row is complete only when the red line was pasted and `git restore` left a clean tree.

- [ ] **Step 1: Execute the table in four batches**

Run each mutation, run the gate alone, paste the first failing line, then `git restore <file>` and `git diff --quiet`. Batch 1 is the document gates, batch 2 the type/style gates, batch 3 the unit/build gates, batch 4 the browser and byte gates.

| Gate | Mutation | Expected red |
| --- | --- | --- |
| `ci:gates` | delete `"canon": "…"` from `package.json` | `has no script "canon"` |
| `canon` | add `Sammelheft` to a README line | `heft` violation with file:line |
| `test:canon` | delete one `canon.test.mjs` case body | failing canon self-test |
| `gate:tables` | add a four-cell row to a three-column table | `field count` with file:line |
| `gate:parity` | change one hex in `design/art/art-bible.md` | palette row differs from `tokens.ts` |
| `check:paths` | rename `docs/decisions.md` and leave a link | `link … does not exist` |
| `gate:plan-status` | change a plan's status token to contradict the PR fixture | `claim(s) contradict` |
| `check:ts` | `const n: number = "x";` in `src/lib/domain/hash.ts` | TS2322 |
| `check` | misspell a `CardFace` prop in `App.svelte` | svelte-check error |
| `stylelint` | raw `#fff` in `CardFace.svelte` | `Expected var()` |
| `gate:selectors` | duplicate `.card__plate` in `CardTile.svelte` | duplicate selector across files |
| `gate:unused-css` | add an unused `.ghost` rule | unused scoped CSS warning |
| `lint` | add `const unused = 1;` to `src/main.ts` | `no-unused-vars` |
| `knip` | export an unused function from `src/lib/domain/hash.ts` | unused export |
| `jscpd` | paste a 60-token block into two specs | duplicate block percentage |
| `test:unit` | break one `rarity` assertion | 1 failed |
| `build` | import `./missing` in `src/main.ts` | Rollup unresolved import |
| `gate:fonts` | append 1,000 bytes to `public/fonts/chivo-latin.woff2` | over 30,000 B |
| `axe` | remove the reset button's accessible name | `button-name` |
| `e2e` | change `data-focus-id` in `CardTile.svelte` | locator timeout with the selector |
| `gate:budget` | add a 101,000 B chunk to the fixture entry | `shell-js` over cap |
| `pwa` | remove `start_url` from `dist/manifest.webmanifest` | manifest field missing |

- [ ] **Step 2: Record the evidence**

For each row write the gate, the exact mutation, the command, the first red line and the restore command into `docs/build/q4-gate-proof.md`. A gate that cannot be made red is a finding: either its assertion is vacuous or its command does not run. File that as a defect, not a footnote.

- [ ] **Step 3: Commit**

```bash
git add docs/build/q4-gate-proof.md
git commit -m "docs(#25): seeded red for every gate in the chain"
```

---

### Task 9: Verify, flip, close

**Files:**
- Modify: `.github/gates.json` (only if Task 5 did not already move `budget`)
- Modify: `docs/superpowers/plans/2026-12-06-q4-budget-nightly.md` (tick the steps)
- Test: `npm run verify`, `gh pr checks`

- [ ] **Step 1: Run the local chain**

Run: `npm run verify`
Expected: the last line names **21** enforced gates and exits 0 (`budget` included, `pwa` still pending).

- [ ] **Step 2: Watch CI**

Run: `gh pr checks <n>`; then `gh run view <run-id> --log-failed` if any check is red.
Expected: a named `Budget gate (page weight and image ledger)` step, green, on `ubuntu-latest`. A red budget step is fixed in this PR or the gate stays pending with the evidence in the PR.

- [ ] **Step 3: Confirm the nightly and the flake report**

Run: `gh workflow run nightly.yml --ref <branch>`; paste the run URL and the `flake:` line into `docs/build/q4-nightly.md`.
Expected: green, `0 flaky`.

- [ ] **Step 4: Close**

PR body maps every #25 acceptance criterion to its task and pastes: the budget table, the 22-row seed log reference, the nightly URL, and `ci-gates` output. `Closes #25`. The `pwa` row is explicitly left to #19 and named, not silently claimed.

---

## Self-review

- **Spec coverage:** gate 9's score (Tasks 1–5), §8.3's nightly matrix (Task 6), §9's flake ranking (Task 7), §8.1's "a seeded failure proves each gate red" (Task 8), and the ticket's "every gate has a step, no `--if-present`" (Task 5 plus the existing `ci-gates` ratchet). `pwa` is not claimed.
- **Step scan:** every task names a file, an interface, a failing test, a red command, a green command and a commit. Task 8 is a table of exact mutations because its gate is the pasted red line, not a unit test.
- **Type consistency:** `readPageGraph`, `PageGraph`, `RouteWeight`, `checkBudget`, `BudgetRow`, `checkLedger`, `rankFlakes`, `FlakeRow` and `BrokenRow` are each defined once. Task 3 consumes Task 1's graph; Task 5 consumes Task 3's `checkBudget`; Task 6 consumes Task 7's script.
- **Review Focus:** each of the five lines names its task and its fixture. The directory-sum risk is Task 1's lazy chunk; the unexercised ceiling is Task 3's six overrun fixtures; the renamed step is Task 5; the fake second build is Task 6's excluded matrix and the dispatch; the flake-vs-broken distinction is Task 7's always-failing case.
- **Proportion:** the plan is longer than the script it specifies by the ceiling table and the seed log, both of which are the ticket's evidence. No gate implementation is transcribed.
