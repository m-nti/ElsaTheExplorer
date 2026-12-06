# B8 Hardening + PWA Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Elsa the Explorer installable and offline-first with a bounded, versioned cache and a quiet update, and prove it with the byte, cache, accessibility and performance gates the ADRs commit to.

**Architecture:** Three layers, each independently testable. The **policy** layer in `src/lib/pwa/` is pure TypeScript (admission, routing, eviction, install and update decisions) so Vitest can exhaust it at 100 % branches. The **worker** in `src/sw/` is a thin adapter that wires those decisions to `fetch`, `caches` and IndexedDB — Workbox does the precache only, because the 2.5 s deadline, the byte-bounded LRU and the five-gate admission are not expressible in its declarative options. The **page** layer (`register.ts`, `install.ts`, one `PwaStatus.svelte`) registers lazily after first paint and renders three reserved rows, so B3–B7 have one component to mount and no cache logic to copy.

**Tech Stack:** Svelte 5.59.1, Vite 8.3.8, TypeScript 7.0.2, `vite-plugin-pwa` 2.0.0 (`injectManifest`), `workbox-precaching` 7.4.1, Vitest 5.1.1, Playwright 1.65.1, sharp 0.35.5, Node 26, GitHub Actions on `ubuntu-latest`.

**Spec:** `docs/adr/ADR-0009-pwa.md` (binding), with `docs/adr/ADR-0007-release-deploy.md` §2–§3, `docs/test-plan.md` §5.9 + §6.12 + §8.1 gate 10, `docs/architecture.md` PWA Layer and Performance Budget, `docs/audits/perf-baseline.md`, `docs/audits/a11y-baseline.md`, `docs/audits/ionos-host-verification.md`, and ticket #19.

## Global Constraints

- Node ≥ 26 and npm 11. Every task must pass `npm run verify` on Windows and on `ubuntu-latest`; a gate that only runs on one host is not a gate.
- Only two new dependencies, both pinned exactly and both build-time: `vite-plugin-pwa@2.0.0` (peer range includes Vite ^8) and `workbox-precaching@7.4.1`. No runtime dependency enters the page bundle.
- Hard budgets, all CI-enforced: precache ≤ **400 KiB** gzip total; `dist/sw.js` ≤ **25 KiB** gzip; initial JS ≤ 60 KiB target / **100 KiB** cap gzip; CSS ≤ **30 KiB** gzip; manifest snapshot ≤ **2 MiB** / 2 entries; tile pool ≤ **400 entries / 20 MiB**; pack+detail pool ≤ **200 / 32 MiB**; device app data ≤ **57 032 704 B** (the exact sum 400 KiB + 2 MiB + 20 MiB + 32 MiB that ADR-0009 labels ≈ 54 MB); zero shell requests on a repeat visit; zero `sw.js` or precache request before first paint.
- Derivative ceilings, JPEG / WebP per rendition: tile 55 000 / 36 000 B, pack 110 000 / 80 000 B, detail 210 000 / 150 000 B, each plus **8 192 B** slack. Over the ceiling is *serve but do not store*, which is a different outcome from *reject*.
- Cache names, all enumerable and deletable: `elsa-precache-<buildHash>`, `elsa-cat-v<schema>`, `elsa-img-tile-v<schema>`, `elsa-img-large-v<schema>`, IndexedDB `elsa-cache-index`. `CACHE_SCHEMA` bump changes every runtime cache name and never the precache name.
- Originals are inadmissible by construction: no cache key may address `photos/<file>`, and five admission gates run before any `cache.put`. `?download=`, `?view=`, `?capabilities=1`, `?thumb=`, `size=orig`, a `photos/derived/<rung>` whose rung is not `tile`, `pack` or `detail`, non-GET, any `Range`, non-200, 206, opaque and cross-origin are never stored.
- Privacy: same-origin only, zero third-party requests, zero cookies, zero analytics, no `Set-Cookie` response stored, `localStorage` keys only under `lucky-elsa.`. Nothing leaves the device.
- Accessibility tier **Standard** (WCAG 2.2 AA): every new control ≥ 44 × 44 CSS px; a ≥ 2 px focus ring with ≥ 3:1 against its surroundings; focus returns to the opener; state is never colour-only; `prefers-reduced-motion` leaves no animation on row insertion; every new string exists in DE and EN; one polite announcement per transition; no auto-opening dialog; no new blocking axe finding.
- Copy: `design/copy/copy-deck.md` is the record of every string. New keys carry DE and EN, stay inside the deck's character caps, contain no `!` in error, announcement, reset or aria copy, and use the canon name (Die Sammlung / The Collection). The writer owns the wording; the keys and caps are fixed by this plan.
- Canon: the archive contains no water-themed content (owner ruling), the sixth room is **Der Abfahrtsaal**, and retired card-bank lines are not reintroduced. The canon gate scans this plan too.
- Deploy is static FTP to IONOS. Order: `assets/` → `icons/` + `fonts/` → `manifest.webmanifest` → `sw.js` → `index.html` last. No build, shell, cron or database on the host. `photos/` is runtime data and is never overwritten, synced or deleted by a release.
- Determinism: no `page.waitForTimeout`, no `networkidle`, no fixed sleeps. Waits are conditions, `expect.poll` or a measured in-page timestamp. The `pwa` Playwright project runs `workers: 1`, `retries: 0`, a fresh context per test, and its own port from `ELSA_PWA_PORT` (default 4180, validated as an integer, server reuse off).
- Gates fail closed: no `--if-present`, `|| true`, `continue-on-error`, `test.fixme`, or a `test.skip` that hides a missing capability. A gate that cannot run stays `pending` in `.github/gates.json` with its issue and is named in the PR.

## Review Focus

Five failure modes the ADR implies, most likely first. Each names the task and the test that pins it.

1. **An original, or a body over its ceiling, is stored because the URL shape slipped past the allowlist.** `?thumb=`, a numeric or `orig` size, `photos/derived/original/…`, `photos/derived/download/…`, a path without `&v=`, or a `Content-Length` that lies. A stored 4 MB source is silent: the page still looks fine. Pinned by the rejection tables in Task 4 and by E-PWA-06 in Task 14 (an original-shaped response absent from every cache; a 4 MB body behind a **valid** derivative URL served but not stored; every stored body ≤ ceiling + 8 192 B).
2. **A forced reload interrupts a pack.** An unconditional `controllerchange` reload, `skipWaiting()` at install, or `registerType: "autoUpdate"`. The pack is the product's one ritual, and the first visit must never reload itself on `clients.claim()`. Pinned by E-PWA-04 in Task 17 (no reload on offer, a documents-identity check via `timeOrigin`, `skipWaiting` posted only after a gesture), by the `timeOrigin` row in Task 15 (a claim-driven `controllerchange` replaces nothing), by the pack row in Task 20 (open pack, DOM node identity unchanged, reveal completes), and by the source scan in Task 20 that counts `skipWaiting(` call sites.
3. **The owner's FTP drop goes stale.** Cache-first on `?list=1`, or a snapshot served while the network is healthy, breaks the one workflow the product depends on. Pinned by E-PWA-12 in Task 13 (the live body wins and refreshes the snapshot; a 3 s route paints the snapshot by 2.5 s and the late body lands for the next load; `online` revalidates in place with no reload).
4. **A cache bound is exceeded silently.** An off-by-one on insert, a lost IndexedDB index entry, or one pool starving the other while the other is nominally fine. Pinned by U-PWA-06 in Task 6 (exact surviving key set, self-healing unindexed entry, per-pool isolation) and E-PWA-05 in Task 14 (400 / 20 MiB, 200 / 32 MiB, device total, and `elsa-cat-v1` never evicted).
5. **The install affordance nags.** It appears on visit 1, returns after dismissal, opens a dialog unprompted, or shifts the layout when it appears. Pinned by E-PWA-07 in Task 17 (nothing on visit 1, one reserved row on visit 2, permanent dismissal, no shift attributable to the row, no auto-open dialog) and by the U-PWA install table in Task 7.

## Task Order and Merge Gates

The ticket's `Dependencies` field is empty, but the shipped tree only holds B2 (`App.svelte` still renders four fixture cards). The plan therefore lands in three mergeable slices on branches from `main`; none of them claims #19 done until the last.

| Slice | Tasks | Branches from | What it proves | Ticket state |
| --- | --- | --- | --- | --- |
| 1 — policy, worker, build, byte gates | 1–15, 21–24 | `main` as it is today | Admission, routing, eviction, snapshot, precache, shell offline, cache bounds, no originals, deploy order, budgets | #19 stays open, `pwa` gate pending |
| 2 — page surfaces and proofs | 16–18, 25–27 | slice 1 | Quiet update, install offer, reset-cache, axe rows, privacy proof, installability proof | #19 stays open, pack rows blocked |
| 3 — blocked rows and closure | 19, 20, 28 | slices 1–2 plus #14, #15, #16 merged | Offline cold/warm/stale copy, image miss, pack interruption, gate flip | #19 closes here |

Studio owners and cross-checks, per `AGENTS.md`: policy and worker are owned by `ui-programmer` and cross-checked by `cs-code-auditor`; build/CI/deploy by `devops-engineer` with `cs-devops-engineer`; the byte and budget evidence by `performance-analyst` with `cs-qa-automation-lead`; the accessibility rows and audit by `accessibility-specialist` with `cs-accessibility-engineer`; copy by `writer` with `localization-lead`.

---

### Task 1: Byte budgets as one typed source

**Files:**
- Create: `src/lib/pwa/limits.ts`
- Create: `tests/fixtures/image-budgets.json`
- Test: `tests/unit/pwa.limits.test.ts`

**Interfaces:**
- Produces: `type Rendition = "tile" | "pack" | "detail"`, `type ImageFormat = "jpeg" | "webp"`, `type PoolName = "tile" | "large"`, `interface PoolBudget { entries: number; bytes: number }`, `const LIMITS` with `renditionBytes`, `slackBytes`, `pools`, `snapshotBytes`, `snapshotEntries`, `precacheBytes`, `workerBytes`, `deviceBytes`; `ceilingFor(rendition: Rendition, format: ImageFormat): number` (ceiling plus slack); `poolFor(rendition: Rendition): PoolName`.
- Consumes: nothing. This is the source every later task reads.

- [ ] **Step 1 — RED.** Write `tests/unit/pwa.limits.test.ts`:

```ts
it("places the ceiling exactly at ceiling + slack", () => {
  expect(ceilingFor("tile", "jpeg")).toBe(63_192);
  expect(ceilingFor("detail", "webp")).toBe(158_192);
});
it("routes pack and detail to the large pool, tile to its own", () => {
  expect(["tile", "pack", "detail"].map(poolFor)).toEqual(["tile", "large", "large"]);
});
it("pins the four pool and device numbers", () => {
  expect(LIMITS.pools).toEqual({ tile: { entries: 400, bytes: 20_971_520 }, large: { entries: 200, bytes: 33_554_432 } });
  expect(LIMITS.deviceBytes).toBe(57_032_704);
});
it("matches tests/fixtures/image-budgets.json in both directions", () => {
  const fixture = JSON.parse(readFileSync("tests/fixtures/image-budgets.json", "utf8"));
  expect(fixture).toEqual(toFixture(LIMITS));
});
```

- [ ] **Step 2 — Verify red.** Run: `npx vitest run --project unit tests/unit/pwa.limits.test.ts`. Expected: FAIL, `Cannot find module '$lib/pwa/limits'`.

- [ ] **Step 3 — GREEN.** Create `limits.ts` with the exact values from Global Constraints and the fixture `image-budgets.json` in the same shape (`renditions`, `slackBytes`, `pools`, `snapshot`, `precacheBytes`, `workerBytes`, `deviceBytes`). `ceilingFor` returns `renditionBytes[rendition][format] + slackBytes`; no second table anywhere.

- [ ] **Step 4 — Verify green.** Run the same command. Expected: PASS, 4 tests. Then `npm run test:unit` — no coverage regression.

- [ ] **Step 5 — Commit.** `feat(#19): pin the PWA byte budgets and their parity fixture`

---

### Task 2: Cache schema, names and snapshot type

**Files:**
- Create: `src/lib/pwa/schema.ts`
- Test: `tests/unit/pwa.schema.test.ts`

**Interfaces:**
- Produces: `CACHE_SCHEMA = 1`; `CACHE_PREFIX = "elsa-"`; `PRECACHE_PREFIX = "elsa-precache-"`; `IDB_NAME = "elsa-cache-index"`; `IDB_VERSION = 1`; `dataCacheNames(schema: number): { collection: string; tile: string; large: string }`; `DATA_CACHES: readonly string[]`; `COLLECTION_CACHE`, `TILE_CACHE`, `LARGE_CACHE`; `precacheCacheName(buildHash: string): string`; `NEVER_CACHED_QUERY_KEYS = ["download", "view", "capabilities", "thumb"] as const`; `DERIVATIVE_SIZES = ["tile", "pack", "detail"] as const`; `interface ManifestBody { photos: readonly { id: string }[]; generated: string }`; `parseManifestBody(text: string): ManifestBody | null`; `interface CatalogueSnapshot { schema: number; generated: string; fetchedAt: number; body: string }`; `isCurrentSnapshot(value: unknown): value is CatalogueSnapshot`.
- Consumes: `Rendition` from Task 1.

- [ ] **Step 1 — RED.**

```ts
it("derives every runtime name from the schema and never the precache name", () => {
  expect(dataCacheNames(2)).toEqual({ collection: "elsa-cat-v2", tile: "elsa-img-tile-v2", large: "elsa-img-large-v2" });
  expect(dataCacheNames(1)).toEqual({ collection: COLLECTION_CACHE, tile: TILE_CACHE, large: LARGE_CACHE });
  expect(precacheCacheName("abc123")).toBe("elsa-precache-abc123");
});
it("refuses a body that is not a manifest", () => {
  expect(parseManifestBody("{}")).toBeNull();
  expect(parseManifestBody('{"photos":{}}')).toBeNull();
  expect(parseManifestBody('{"generated":"x","photos":[{"id":1}]}')).toBeNull();
  expect(parseManifestBody(readFileSync("photos.json", "utf8"))?.photos).toEqual([]);
});
it("accepts only a current snapshot with a parseable body", () => {
  const snapshot = { schema: CACHE_SCHEMA, generated: "2026-12-06T10:00:00Z", fetchedAt: 1, body: '{"generated":"2026-12-06T10:00:00Z","photos":[]}' };
  expect(isCurrentSnapshot(snapshot)).toBe(true);
  expect(isCurrentSnapshot({ ...snapshot, schema: CACHE_SCHEMA - 1 })).toBe(false);
  expect(isCurrentSnapshot({ ...snapshot, body: "{}" })).toBe(false);
  expect(isCurrentSnapshot({ ...snapshot, fetchedAt: "1" })).toBe(false);
});
```

- [ ] **Step 2 — Verify red.** `npx vitest run --project unit tests/unit/pwa.schema.test.ts` → FAIL, module missing.

- [ ] **Step 3 — GREEN.** Derive the names by template from `CACHE_SCHEMA` (no `v1` literal outside `dataCacheNames`), export the never-cached list once, and implement `parseManifestBody` as a guarded `JSON.parse` accepting only a `photos` array of objects with a string `id` plus a string `generated`. `isCurrentSnapshot` checks `schema === CACHE_SCHEMA`, the three field types, and re-parses `body` — the same shape Task 13 writes, so a snapshot is never half-typed across the two modules.

- [ ] **Step 4 — Verify green.** Same command → PASS. `npx vitest run --project unit --coverage` → `schema.ts` at 100 % branches.

- [ ] **Step 5 — Commit.** `feat(#19): derive the cache names and type the snapshot once`

---

### Task 3: Web app manifest from the palette token

**Files:**
- Create: `src/lib/pwa/web-manifest.ts`
- Test: `tests/unit/pwa.manifest.test.ts`

**Interfaces:**
- Produces: `MANIFEST` — the object `vite-plugin-pwa` writes to `dist/manifest.webmanifest`; `MANIFEST_ICONS` (exactly **three** manifest icons: 192 `any`, 512 `any`, 512 `maskable`); `APPLE_TOUCH_ICON = "/icons/apple-touch-icon-180.png"` — an HTML `<link>`, not a manifest icon.
- Consumes: `palette` from `@tokens`.
- Deviation recorded: U-PWA-10 names `schema.ts` as the home of `theme_color`/`background_color`. They live in `web-manifest.ts` so the worker never bundles `design/tokens/tokens.ts` into a 25 KiB file. The test id and its assertion are unchanged.

- [ ] **Step 1 — RED.**

```ts
it("takes both colours from the one palette value, not a retyped literal", () => {
  expect(MANIFEST.theme_color).toBe(palette.bg);
  expect(MANIFEST.background_color).toBe(palette.bg);
  expect(palette.bg).toBe("#111017");
});
it("declares the install contract", () => {
  expect(MANIFEST).toMatchObject({ name: "Elsa the Explorer", short_name: "Elsa", id: "/", start_url: "/", scope: "/", display: "standalone", lang: "de", dir: "ltr" });
  expect(MANIFEST.launch_handler).toEqual({ client_mode: "navigate-existing" });
  expect(MANIFEST).not.toHaveProperty("prefer_related_applications");
});
it("ships three manifest icons and a separate apple-touch link target", () => {
  expect(MANIFEST_ICONS.map((icon) => `${icon.sizes}:${icon.purpose ?? "any"}`)).toEqual(["192x192:any", "512x512:any", "512x512:maskable"]);
  expect(MANIFEST_ICONS).toHaveLength(3);
  expect(APPLE_TOUCH_ICON).toBe("/icons/apple-touch-icon-180.png");
});
```

- [ ] **Step 2 — Verify red.** `npx vitest run --project unit tests/unit/pwa.manifest.test.ts` → FAIL.

- [ ] **Step 3 — GREEN.** Write the object with the field values above; derive both colours from `palette.bg`; keep `short_name` short enough for a launcher (`"Elsa"`). The apple-touch icon is a `<link rel="apple-touch-icon">` in `index.html` (Task 11), which is why it is not in `MANIFEST_ICONS`.

- [ ] **Step 4 — Verify green.** Same command → PASS.

- [ ] **Step 5 — Commit.** `feat(#19): declare the web app manifest from the palette token`

---

### Task 4: Derivative admission — the five gates

**Files:**
- Create: `src/lib/pwa/cachePolicy.ts`
- Test: `tests/unit/pwa.cachepolicy.test.ts`

**Interfaces:**
- Produces: `interface RequestMeta { url: string; origin: string; method: string; credentials?: string; headers?: Readonly<Record<string, string>>; range?: boolean }`; `interface ResponseMeta { status: number; type?: string; contentType?: string | null; contentLength?: number | null; vary?: string | null; hasSetCookie?: boolean; measuredBytes?: number | null }`; `type RejectReason` (one code per gate, plus `"no-length"`); `type Admission = { kind: "store"; pool: PoolName; bytes: number } | { kind: "serve-only"; reason: "too-large" } | { kind: "reject"; reason: RejectReason }`; `shouldCache(request: RequestMeta, response: ResponseMeta, format: ImageFormat): Admission`; `isDerivativeUrl(url: string): boolean` (shared with Task 5).
- Consumes: `LIMITS`, `ceilingFor`, `poolFor` from Task 1; `NEVER_CACHED_QUERY_KEYS`, `DERIVATIVE_SIZES` from Task 2.

- [ ] **Step 1 — RED.** Table-driven, one row per rejection, each asserting the *reason code* (a bare `false` cannot be diagnosed in a trace):

```ts
it.each([
  ["cross-origin", { ...req, origin: "https://cdn.example" }, ok, "cross-origin"],
  ["post", { ...req, method: "POST" }, ok, "not-get"],
  ["range", { ...req, range: true }, ok, "range"],
  ["404", req, { ...ok, status: 404 }, "not-200"],
  ["206", req, { ...ok, status: 206 }, "partial"],
  ["opaque", req, { ...ok, type: "opaque" }, "opaque"],
  ["download", withQuery("download=x"), ok, "never-cached"],
  ["view", withQuery("view=x"), ok, "never-cached"],
  ["capabilities", withQuery("capabilities=1"), ok, "never-cached"],
  ["thumb alias", withQuery("thumb=x"), ok, "never-cached"],
  ["numeric size", withQuery("image=x&size=720&format=jpeg&v=1"), ok, "not-a-derivative"],
  ["size=orig", withQuery("image=x&size=orig&format=jpeg&v=1"), ok, "not-a-derivative"],
  ["size=huge", withQuery("image=x&size=huge&format=jpeg&v=1"), ok, "not-a-derivative"],
  ["no version", withQuery("image=x&size=tile&format=jpeg"), ok, "not-a-derivative"],
  ["derived original", { ...req, url: "https://elsa.test/photos/derived/original/a.jpg" }, ok, "not-a-derivative"],
  ["derived download", { ...req, url: "https://elsa.test/photos/derived/download/a.webp" }, ok, "not-a-derivative"],
  ["derived unknown rung", { ...req, url: "https://elsa.test/photos/derived/huge/a.webp" }, ok, "not-a-derivative"],
  ["html body", req, { ...ok, contentType: "text/html" }, "not-image"],
  ["credentials", { ...req, credentials: "include" }, ok, "credentials"],
  ["authorization", { ...req, headers: { authorization: "Bearer x" } }, ok, "authorization"],
  ["cookie", req, { ...ok, hasSetCookie: true }, "set-cookie"],
  ["no length", req, { ...ok, contentLength: null }, "no-length"],
  ["vary: *", req, { ...ok, vary: "*" }, "vary"],
  ["vary: Cookie", req, { ...ok, vary: "Cookie" }, "vary"],
])("%s is rejected with %s", (_name, request, response, reason) => {
  expect(shouldCache(request, response, "jpeg")).toEqual({ kind: "reject", reason });
});
it("maps each rendition to its pool and admits exactly at its own ceiling", () => {
  // tileRes/packRes/detailRes are 200, image/*, non-opaque; only the byte count varies.
  expect(shouldCache(tileReq, { ...tileRes, measuredBytes: 63_192 }, "jpeg")).toEqual({ kind: "store", pool: "tile", bytes: 63_192 });
  expect(shouldCache(packReq, { ...packRes, measuredBytes: 88_192 }, "webp")).toEqual({ kind: "store", pool: "large", bytes: 88_192 });
  expect(shouldCache(detailReq, { ...detailRes, measuredBytes: 158_192 }, "webp")).toEqual({ kind: "store", pool: "large", bytes: 158_192 });
});
it.each([
  ["/photos.php?image=a.jpg&size=tile&format=webp&v=1", "tile"],
  ["/photos/derived/tile/a.webp", "tile"],
  ["/photos.php?image=a.jpg&size=pack&format=jpeg&v=1", "large"],
  ["/photos.php?image=a.jpg&size=detail&format=jpeg&v=1", "large"],
  ["/photos/derived/pack/a.webp", "large"],
  ["/photos/derived/detail/a.webp", "large"],
  ["/photos/thumbs/a.jpg", "large"],
])("admits %s into the %s pool", (url, pool) => {
  expect(shouldCache({ ...req, url: `https://elsa.test${url}` }, ok, "jpeg")).toMatchObject({ kind: "store", pool });
});
it("serves an over-ceiling body without storing it", () => {
  expect(shouldCache(tileReq, { ...tileRes, measuredBytes: 63_193 }, "jpeg")).toEqual({ kind: "serve-only", reason: "too-large" });
});
it("accepts Vary absent or Accept-Encoding only", () => {
  expect(shouldCache(req, { ...ok, vary: "accept-encoding" }, "jpeg").kind).toBe("store");
  expect(shouldCache(req, { ...ok, vary: "Accept-Encoding, Accept-Language" }, "jpeg")).toEqual({ kind: "reject", reason: "vary" });
});
```

- [ ] **Step 2 — Verify red.** `npx vitest run --project unit tests/unit/pwa.cachepolicy.test.ts` → FAIL, `shouldCache is not a function`.

- [ ] **Step 3 — GREEN.** Order the gates exactly as ADR-0009 §9 lists them: allowlist, status/type/method, content type, size, cookie/Vary. The allowlist accepts `photos.php?image=` with a `size` **exactly one of `DERIVATIVE_SIZES`** and a non-empty `v`, `photos/derived/<rung>/<file>` where `<rung>` is exactly one of `DERIVATIVE_SIZES`, and `photos/thumbs/<file>` (the static fallback, measured at 720 px in `docs/audits/perf-baseline.md`, so it belongs to the large pool). A prefix test would admit `derived/original/` and `derived/download/`, which is the defect the two rejection rows exist for — and a *valid* rung such as `derived/tile/` must be admitted, which is why the table has no such rejection row and Task 5 routes it to `derivative`. Use `contentLength ?? measuredBytes`. When neither exists, return `{ kind: "reject", reason: "no-length" }`; the worker measures the cloned body and calls `shouldCache` again with `measuredBytes`.

- [ ] **Step 4 — Verify green.** Same command → PASS; coverage on `cachePolicy.ts` ≥ 95 % branches after Tasks 4–6 (100 % at the end of Task 6).

- [ ] **Step 5 — Commit.** `feat(#19): admit derivatives through five independent gates`

---

### Task 5: Resource routing and the cache key

**Files:**
- Modify: `src/lib/pwa/cachePolicy.ts`
- Test: `tests/unit/pwa.cachepolicy.test.ts`

**Interfaces:**
- Produces: `type Strategy = { kind: "precache" } | { kind: "derivative" } | { kind: "network-first"; deadlineMs: 2500 } | { kind: "stale-while-revalidate" } | { kind: "pass-through"; reason: "unlisted" | "no-snapshot" } | { kind: "not-intercepted"; reason: "download" | "view" | "capabilities" | "thumb" }`; `pickStrategy(url: string, mode: string | undefined, hasSnapshot: boolean, origin?: string): Strategy`; `normalizeCatalogueKey(url: string): string` (test-plan §3.3's seam name); `cacheKey(url: string): string` (the normalised key for `?list=1`, the **full URL unchanged** for everything else).
- Consumes: Task 4's `isDerivativeUrl`; Task 2's lists.

- [ ] **Step 1 — RED.** One row per resource in the ADR's strategy table, plus the key identity:

```ts
it.each([
  ["/", "navigate", "/", { kind: "precache" }],
  ["/assets/index-abc123.js", undefined, undefined, { kind: "precache" }],
  ["/fonts/chivo-latin.woff2", undefined, undefined, { kind: "precache" }],
  ["/icons/icon-192.png", undefined, undefined, { kind: "precache" }],
  ["/manifest.webmanifest", undefined, undefined, { kind: "precache" }],
  ["/photos.php?image=a.jpg&size=tile&format=webp&v=1", undefined, undefined, { kind: "derivative" }],
  ["/photos/thumbs/a.jpg", undefined, undefined, { kind: "derivative" }],
  ["/photos/derived/tile/a.webp", undefined, undefined, { kind: "derivative" }],
  ["/photos/derived/original/a.jpg", undefined, undefined, { kind: "pass-through", reason: "unlisted" }],
  ["/photos/derived/download/a.webp", undefined, undefined, { kind: "pass-through", reason: "unlisted" }],
  ["/photos.php?list=1&ts=9", undefined, true, { kind: "network-first", deadlineMs: 2500 }],
  ["/photos.php?list=1", undefined, false, { kind: "pass-through", reason: "no-snapshot" }],
  ["/photos.json", undefined, undefined, { kind: "stale-while-revalidate" }],
  ["/photos.php?download=a.jpg", undefined, undefined, { kind: "not-intercepted", reason: "download" }],
  ["/photos.php?capabilities=1", undefined, undefined, { kind: "not-intercepted", reason: "capabilities" }],
  ["/api/other", undefined, undefined, { kind: "pass-through", reason: "unlisted" }],
])("%s routes to %o", (url, mode, hasSnapshot, expected) => {
  expect(pickStrategy(url, mode, Boolean(hasSnapshot))).toEqual(expected);
});
it("drops only the ignorable params from the snapshot key", () => {
  expect(normalizeCatalogueKey("/photos.php?list=1&ts=99&_=3")).toBe("/photos.php?list=1");
});
it("keeps jpeg and webp bytes apart", () => {
  const jpeg = "/photos.php?image=a.jpg&size=detail&format=jpeg&v=1";
  const webp = "/photos.php?image=a.jpg&size=detail&format=webp&v=1";
  expect(cacheKey(jpeg)).toBe(jpeg);
  expect(cacheKey(webp)).toBe(webp);
  expect(cacheKey(jpeg)).not.toBe(cacheKey(webp));
});
```

- [ ] **Step 2 — Verify red.** Same file → FAIL on `pickStrategy`.

- [ ] **Step 3 — GREEN.** Match navigate first, then the precache prefixes by suffix (`-<hash>.js|css`), then `isDerivativeUrl` (Task 4's one matcher, so routing and admission cannot disagree), then `list=1`, then `photos.json`, then the not-intercepted query keys, then unlisted. `cacheKey` normalises only the `?list=1` URL; a derivative keeps its full URL, which is what separates a WebP body from a JPEG one.

- [ ] **Step 4 — Verify green.** Same command → PASS: 16 routing rows plus the snapshot-key and jpeg/webp key assertions.

- [ ] **Step 5 — Commit.** `feat(#19): route each resource to one strategy and one key`

---

### Task 6: LRU eviction planner

**Files:**
- Modify: `src/lib/pwa/cachePolicy.ts`
- Test: `tests/unit/pwa.cachepolicy.test.ts`

**Interfaces:**
- Produces: `interface IndexEntry { url: string; pool: PoolName; bytes: number; lastAccess: number; indexed: boolean }`; `interface EvictionPlan { evict: readonly string[]; admit: boolean }`; `planEvictions(entries: readonly IndexEntry[], budget: PoolBudget & { pool: PoolName }): EvictionPlan`.
- Consumes: Task 1's pool numbers.

- [ ] **Step 1 — RED.**

```ts
const at = (url: string, lastAccess: number, bytes = 1_000, indexed = true): IndexEntry =>
  ({ url, pool: "tile", bytes, lastAccess, indexed });

it("evicts strictly ascending lastAccess until both bounds hold", () => {
  const entries = [at("/a", 3), at("/b", 1), at("/c", 2), at("/new", 4)];
  expect(planEvictions(entries, { pool: "tile", entries: 3, bytes: 1e9 })).toEqual({ evict: ["/b"], admit: true });
});
it("admits an exact fit without eviction", () => {
  expect(planEvictions([at("/a", 1, 500)], { pool: "tile", entries: 1, bytes: 500 })).toEqual({ evict: [], admit: true });
});
it("evicts an entry the index does not know first", () => {
  const entries = [at("/indexed", 1), at("/ghost", 9, 1_000, false), at("/new", 10)];
  expect(planEvictions(entries, { pool: "tile", entries: 2, bytes: 1e9 }).evict).toEqual(["/ghost"]);
});
it("never plans an eviction in the other pool, even when that entry is the oldest", () => {
  // Four entries, three of them tile, against a two-entry tile cap: exactly one
  // eviction is needed (3 > 2). The large entry is globally oldest, so a pool-blind
  // sort evicts "/large" and "/tile-a"; a per-pool sort evicts only "/tile-a",
  // which is also the oldest tile. The exact set separates the two behaviours.
  const entries = [
    { ...at("/large", 1), pool: "large" as const },
    at("/tile-a", 2),
    at("/tile-b", 3),
    at("/tile-new", 4),
  ];
  expect(planEvictions(entries, { pool: "tile", entries: 2, bytes: 1e9 })).toEqual({ evict: ["/tile-a"], admit: true });
});
it("holds the byte bound per pool too", () => {
  const entries = [
    { ...at("/large", 1, 900), pool: "large" as const },
    at("/tile-a", 2, 600),
    at("/tile-new", 3, 600),
  ];
  expect(planEvictions(entries, { pool: "tile", entries: 10, bytes: 1_000 }).evict).toEqual(["/tile-a"]);
});
```

- [ ] **Step 2 — Verify red.** Same file → FAIL.

- [ ] **Step 3 — GREEN.** Filter to the entries whose `pool` matches the budget, then sort: unindexed first, then ascending `lastAccess`. Count and bytes are summed over that filtered set only — an entry in the other pool is never counted against this cap and never a candidate. Evict until `count <= entries` **and** `bytes <= bytes`. Worked arithmetic for the cross-pool row: three tile entries against `entries: 2` is one eviction (`3 - 2 = 1`), the oldest tile is `/tile-a`, and `/large` is not a candidate even though it is globally oldest; a pool-blind sort would evict `/large` and `/tile-a`, which is the starvation the row rejects. If the incoming entry alone exceeds the budget, return `{ evict: [], admit: false }` — the worker then serves without storing.

- [ ] **Step 4 — Verify green.** `npx vitest run --project unit tests/unit/pwa.cachepolicy.test.ts --coverage` → PASS, `cachePolicy.ts` 100 % branches (Tasks 4–6 together).

- [ ] **Step 5 — Commit.** `feat(#19): plan LRU eviction per pool, oldest first`

---

### Task 7: Install offer policy and visit counting

**Files:**
- Create: `src/lib/pwa/storage.ts`
- Create: `src/lib/pwa/install.ts`
- Test: `tests/unit/pwa.install.test.ts`

**Interfaces:**
- Produces: `interface KeyValueStore { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void }`; `readEnvelope<T>(store, key, parse): T | null`; `writeEnvelope(store, key, data): boolean`; `interface InstallFacts { visits: number; dismissed: boolean; standalone: boolean; hasPrompt: boolean; ios: boolean; iosSheetShown: boolean }`; `shouldOfferInstall(facts: InstallFacts): boolean`; `shouldOfferIosSheet(facts: InstallFacts): boolean`; `nextVisitCount(previous: number, countedThisSession: boolean): { visits: number; counted: boolean }`; `class InstallStore` over `{ storage, session }` with `visit(): number`, `dismiss(): void`, `markIosShown(): void`, `facts(extra): InstallFacts`; keys `lucky-elsa.visits.v1`, `lucky-elsa.install.v1`, `lucky-elsa.session.v1`.
- Consumes: nothing from earlier tasks (a `KeyValueStore` is structurally the `StorageLike` in `src/lib/io/persistence.svelte.ts`, which is why no rune module is imported here).

- [ ] **Step 1 — RED.**

```ts
it("offers nothing on the first visit and one row from the second", () => {
  const base = { dismissed: false, standalone: false, hasPrompt: true, ios: false, iosSheetShown: false };
  expect(shouldOfferInstall({ ...base, visits: 1 })).toBe(false);
  expect(shouldOfferInstall({ ...base, visits: 2 })).toBe(true);
});
it("is silent when dismissed, standalone, or with no prompt on a non-iOS device", () => {
  expect(shouldOfferInstall({ visits: 9, dismissed: true, standalone: false, hasPrompt: true, ios: false, iosSheetShown: false })).toBe(false);
  expect(shouldOfferInstall({ visits: 9, dismissed: false, standalone: true, hasPrompt: true, ios: false, iosSheetShown: false })).toBe(false);
  expect(shouldOfferInstall({ visits: 9, dismissed: false, standalone: false, hasPrompt: false, ios: false, iosSheetShown: false })).toBe(false);
  expect(shouldOfferInstall({ visits: 9, dismissed: false, standalone: false, hasPrompt: false, ios: true, iosSheetShown: false })).toBe(true);
});
it("counts one visit per tab session", () => {
  expect(nextVisitCount(3, true)).toEqual({ visits: 3, counted: false });
  expect(nextVisitCount(3, false)).toEqual({ visits: 4, counted: true });
});
it("writes the three namespaced keys and keeps dismissal across a locale change", () => {
  const storage = memoryStore();
  new InstallStore({ storage, session: memoryStore() }).dismiss();
  expect(Object.keys(storage.snapshot()).sort()).toEqual(["lucky-elsa.install.v1", "lucky-elsa.visits.v1"]);
});
```

- [ ] **Step 2 — Verify red.** `npx vitest run --project unit tests/unit/pwa.install.test.ts` → FAIL.

- [ ] **Step 3 — GREEN.** Envelope `{ v: 1, data }` for these keys (ADR-0009 §6/§8), parse defensively, and make `dismiss()` permanent — no re-offer for the same device, ever. The iOS sheet flag is separate and at most once.

- [ ] **Step 4 — Verify green.** Same command → PASS; 100 % branches on `install.ts` and `storage.ts`.

- [ ] **Step 5 — Commit.** `feat(#19): one install offer, from the second visit, never renewed`

---

### Task 8: Update offer and the single-reload guard

**Files:**
- Create: `src/lib/pwa/register.ts`
- Test: `tests/unit/pwa.update.test.ts`

**Interfaces:**
- Produces: `const SKIP_WAITING = "SKIP_WAITING"`; `interface WaitingState { waiting: boolean; dismissedBuild: string | null }`; `shouldOfferUpdate(state: WaitingState, buildHash: string): boolean`; `dismissKeyFor(buildHash: string): string`; `markConfirmed(buildHash: string, session: KeyValueStore): void`; `isConfirmed(buildHash: string, session: KeyValueStore): boolean`; `shouldReloadNow(buildHash: string, session: KeyValueStore): boolean` — true only when the build was **confirmed by a gesture** and this hash has not reloaded yet, then marks it; `reloadGuardKey(buildHash: string): string`; `dismissBuild(storage: KeyValueStore, buildHash: string): void`; `type CheckKind = "boot" | "visible"`; `updateCheckDue(kind: CheckKind, now: number, lastCheckAt: number): boolean` (boot always due; visible once per 60 min).
- Consumes: Task 7's `KeyValueStore`, `readEnvelope`, `writeEnvelope`.

- [ ] **Step 1 — RED.**

```ts
it("offers a waiting build once and never again after dismissal", () => {
  expect(shouldOfferUpdate({ waiting: true, dismissedBuild: null }, "b8b8")).toBe(true);
  expect(shouldOfferUpdate({ waiting: true, dismissedBuild: "b8b8" }, "b8b8")).toBe(false);
  expect(shouldOfferUpdate({ waiting: true, dismissedBuild: "b8b8" }, "c9c9")).toBe(true);
  expect(shouldOfferUpdate({ waiting: false, dismissedBuild: null }, "b8b8")).toBe(false);
});
it("never reloads an unconfirmed build — the first-visit claim() fires no reload", () => {
  const session = memoryStore();
  expect(shouldReloadNow("b8b8", session)).toBe(false);
  expect(shouldReloadNow("b8b8", session)).toBe(false);
});
it("does not poison the guard when an unconfirmed change arrives first", () => {
  const session = memoryStore();
  expect(shouldReloadNow("b8b8", session)).toBe(false); // clients.claim() before any gesture
  markConfirmed("b8b8", session);
  expect(shouldReloadNow("b8b8", session)).toBe(true); // the confirmed build still reloads once
  expect(shouldReloadNow("b8b8", session)).toBe(false);
});
it("reloads exactly once after a gesture confirms that build", () => {
  const session = memoryStore();
  markConfirmed("b8b8", session);
  expect(shouldReloadNow("b8b8", session)).toBe(true);
  expect(shouldReloadNow("b8b8", session)).toBe(false);
  markConfirmed("c9c9", session);
  expect(shouldReloadNow("c9c9", session)).toBe(true);
});
it("checks at boot and at most once per hour on visibility", () => {
  const hour = 60 * 60 * 1000;
  expect(updateCheckDue("boot", 0, 999)).toBe(true);
  expect(updateCheckDue("visible", 10 * hour, 9.5 * hour)).toBe(false);
  expect(updateCheckDue("visible", 10 * hour, 8 * hour)).toBe(true);
});
it("names the dismissal key under the app prefix", () => {
  expect(dismissKeyFor("b8b8")).toBe("lucky-elsa.update.v1");
});
```

- [ ] **Step 2 — Verify red.** `npx vitest run --project unit tests/unit/pwa.update.test.ts` → FAIL.

- [ ] **Step 3 — GREEN.** Implement the decisions only; the browser wiring (`register`, `message`, `controllerchange`) belongs to Task 15. Two markers, both under `lucky-elsa.`, both in `sessionStorage`: `confirmKey(buildHash)` written by `markConfirmed` **before** the page posts `SKIP_WAITING`, and `reloadGuardKey(buildHash)` written by `shouldReloadNow`. A reload is therefore impossible without a prior gesture, which is what makes the first-visit `clients.claim()` harmless. A `false` return must **not** write `reloadGuardKey` — writing it on the unconfirmed call would consume the one reload the later gesture earns, which is the row above.

- [ ] **Step 4 — Verify green.** Same command → PASS, 100 % branches.

- [ ] **Step 5 — Commit.** `feat(#19): reload only after a confirmed build, and only once`

---

### Task 9: The PWA byte gate as a script

**Files:**
- Create: `scripts/pwa-gate.mjs`
- Create: `tests/fixtures/pwa-build/clean/`, `over-precache/`, `over-worker/`, `no-sw/`, `no-version/` (text fixtures: an `index.html`, a `sw.js` with a `"url":"…"` manifest literal, and small `assets/`)
- Test: `tests/unit/pwa-gate.test.ts`

**Interfaces:**
- Produces: `node scripts/pwa-gate.mjs [distDir]` → exit 0/1, one line per failure; the checks as exported functions `precacheBytes`, `workerGzipBytes`, `readDataVersion`, `assertIdentityParity` so the test can call them.
- Consumes: the budget numbers in `tests/fixtures/image-budgets.json` — the parity fixture Task 1 keeps equal to `limits.ts` — because this gate is a plain `.mjs` run with no TypeScript loader.

- [ ] **Step 1 — RED.**

```ts
it.each([
  ["over-precache", /precache .* over 409600/],
  ["over-worker", /sw\.js .* over 25600/],
  ["no-sw", /dist\/sw\.js is missing/],
  ["no-version", /data-version is missing/],
])("fails %s with a named reason", (fixture, message) => {
  const result = run(join(FIXTURES, fixture));
  expect(result.status).toBe(1);
  expect(result.stderr).toMatch(message);
});
it("passes a clean build and prints both byte figures", () => {
  const result = run(join(FIXTURES, "clean"));
  expect(result.status).toBe(0);
  expect(result.stdout).toMatch(/precache \d+ \/ 409600/);
  expect(result.stdout).toMatch(/sw\.js \d+ \/ 25600/);
});
it("fails when the precache name and data-version disagree", () => { /* seeded parity fixture */ });
it("fails when a precached URL is not on disk", () => { /* sw.js names a missing asset */ });
```

- [ ] **Step 2 — Verify red.** `npx vitest run --project unit tests/unit/pwa-gate.test.ts` → FAIL, script missing.

- [ ] **Step 3 — GREEN.** Read `dist/sw.js`, extract every `"url":"…"` (the injected manifest), gzip each named file with `node:zlib` and sum, gzip `sw.js` itself, read `data-version` from `dist/index.html`, and assert the precache name (`elsa-precache-<hash>`) carries the same hash. Fail on the first broken invariant with the numbers in the message.

- [ ] **Step 4 — Verify green.** Same command → PASS, 7 tests.

- [ ] **Step 5 — Commit.** `test(#19): gate the precache and worker byte budgets`

---

### Task 10: Icons and the manifest checker (fixtures only)

**Files:**
- Create: `scripts/pwa-icons.mjs`
- Create: `scripts/manifest-check.mjs`
- Create: `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/icons/icon-512-maskable.png`, `public/icons/apple-touch-icon-180.png`
- Create: `tests/fixtures/pwa-build/clean/manifest.webmanifest` (and the `wrong-theme`, `no-maskable`, `related-app` variants)
- Modify: `package.json` (the `pwa:icons` script)
- Test: `tests/unit/manifest-check.test.ts`

**Interfaces:**
- Produces: `npm run pwa:icons` (sharp renders the four PNGs from `public/favicon.svg`; the maskable one at 80 % content on the `#111017` field); `node scripts/manifest-check.mjs <dir>` verifying fields, the three manifest icons, and icon decode against declared dimensions.
- Consumes: Task 3's `MANIFEST` and `APPLE_TOUCH_ICON`; Task 9's fixture directory.
- Deviation recorded: test-plan §6.12 files E-PWA-10 under `manifest.spec.ts`. It runs here as a script plus a Vitest case over fixture directories — no browser is needed to parse JSON and decode a PNG with sharp, and the emitted-file assertion belongs to Task 11, which is the task that produces `dist/`. The ID and its assertions are unchanged.

- [ ] **Step 1 — RED.**

```ts
it("renders all four icon files at their declared size", async () => {
  const sizes = { "icon-192.png": 192, "icon-512.png": 512, "icon-512-maskable.png": 512, "apple-touch-icon-180.png": 180 };
  for (const [file, edge] of Object.entries(sizes)) {
    expect((await sharp(join("public/icons", file)).metadata()).width).toBe(edge);
  }
});
it("keeps the maskable safe zone: the outer 10 % is the field colour", async () => {
  expect(await cornerPixel("public/icons/icon-512-maskable.png")).toBe("#111017");
});
it("accepts the clean fixture manifest and only three icons", () => {
  const result = run(join(FIXTURES, "clean"));
  expect(result.status).toBe(0);
  expect(JSON.parse(readFileSync(join(FIXTURES, "clean/manifest.webmanifest"), "utf8")).icons).toHaveLength(3);
});
it.each([
  ["wrong-theme", /theme_color must equal #111017/],
  ["no-maskable", /maskable icon is missing/],
  ["related-app", /prefer_related_applications is forbidden/],
])("fails the %s fixture with a named reason", (fixture, message) => {
  const result = run(join(FIXTURES, fixture));
  expect(result.status).toBe(1);
  expect(result.stderr).toMatch(message);
});
```

- [ ] **Step 2 — Verify red.** `npx vitest run --project unit tests/unit/manifest-check.test.ts` → FAIL (icons, script and fixtures missing).

- [ ] **Step 3 — GREEN.** Generate the icons once and commit them (they are build inputs, not output). The checker takes the directory as an argument, re-asserts Task 3's fields, decodes each of the three manifest icons with sharp, and compares declared to decoded dimensions. The 180 apple icon is checked as a file here; its `<link>` in `index.html` is asserted in Task 11, which is its one owner. The checker reads **no** `dist/` path in this task.

- [ ] **Step 4 — Verify green.** `npm run pwa:icons && node scripts/manifest-check.mjs tests/fixtures/pwa-build/clean && npx vitest run --project unit tests/unit/manifest-check.test.ts` → PASS.

- [ ] **Step 5 — Commit.** `feat(#19): ship the install icons and check a manifest directory`

---

### Task 11: Build identity, precache worker and size report

**Files:**
- Modify: `vite.config.ts`, `index.html`, `package.json`, `package-lock.json`, `knip.json`
- Create: `src/sw/sw.ts`, `src/sw/env.d.ts`

**Interfaces:**
- Produces: `__BUILD_HASH__` (define) = `ELSA_BUILD_HASH` → `git rev-parse --short=12 HEAD` (+ `-dirty`) → sha256 of `package-lock.json` + `index.html` + `panda.config.ts`; `<html data-version="<hash>">`; `<link rel="apple-touch-icon" href="/icons/apple-touch-icon-180.png">`; `dist/sw.js` with `install` (precache, no `skipWaiting`), `activate` (purge stale `elsa-*`, `clients.claim()`), `message` (`SKIP_WAITING`), and `setCacheNameDetails({ prefix: "elsa", precache: "precache", suffix: BUILD_HASH })`; `reports/size.json` = `{ buildHash, chunks: [{ file, gzip }] }`. No `fetch` handler and no registration yet.
- Consumes: Task 3's `MANIFEST` and `APPLE_TOUCH_ICON`; Task 2's `PRECACHE_PREFIX`.

- [ ] **Step 1 — RED (the gate, on the current build).** Run: `npm run build && node scripts/pwa-gate.mjs`. Expected: FAIL, `dist/sw.js is missing`.

- [ ] **Step 2 — GREEN.** Add `VitePWA({ strategies: "injectManifest", srcDir: "src", filename: "sw.ts", registerType: "prompt", injectRegister: false, manifest: MANIFEST, manifestFilename: "manifest.webmanifest", injectManifest: { globPatterns: ["index.html", "assets/*.{js,css}", "fonts/*.woff2", "icons/*", "favicon.svg", "manifest.webmanifest"] } })`. Add the `__BUILD_HASH__` define and a `transformIndexHtml` that writes `data-version` only. Add the apple-touch `<link>` as a **static** line in `index.html` (`href="/icons/apple-touch-icon-180.png"`) — this task owns it, so no later task asserts a link it did not write. Add a `generateBundle`-time size report writer. `sw.ts` imports `workbox-precaching` only; add `src/sw/env.d.ts` with `declare let __WB_MANIFEST: (PrecacheEntry | string)[]` and `declare const __BUILD_HASH__: string`. Add `src/sw/sw.ts` to `knip.json` `entry`.

- [ ] **Step 3 — Verify the wiring.** `npm run build && node scripts/pwa-gate.mjs && node scripts/manifest-check.mjs dist` → PASS. On the emitted artefact, assert the four things Task 10 could not: `dist/index.html` carries the apple-touch `<link>` (one occurrence, pointing at a file that exists in `dist/icons/`); `dist/manifest.webmanifest` has exactly three icons; `dist/sw.js` contains `elsa-precache-<hash>` with the same hash as `data-version` (the gate asserts parity; read both values into the commit message); and the precache list names only files present in `dist/`.

- [ ] **Step 4 — Verify the page cost.** `node -e "const s=require('./reports/size.json');console.log(s)"` → initial JS gzip ≤ 60 KiB target, and `grep -c "serviceWorker" dist/index.html` → `0` (registration arrives in Task 15).

- [ ] **Step 5 — Commit.** `feat(#19): build the precache worker and a single build identity`

---

### Task 12: Two-build fixture origin, the `pwa` project, and the offline shell

**Files:**
- Create: `scripts/pwa-fixture-server.mjs`
- Create: `tests/e2e/pwa/support/sw.ts`
- Create: `tests/e2e/pwa/offline.spec.ts`
- Create: `tests/unit/pwa-fixture-server.test.ts`
- Modify: `playwright.config.ts`, `package.json`, `src/sw/sw.ts`

**Interfaces:**
- Produces: server on `ELSA_PWA_PORT` (default 4180, rejected if not an integer 1–65535) with `GET /__fixture/health`, `GET /__fixture/state` → `{ build: "a" | "b" }`, `POST /__fixture/deploy-b`, `GET /__fixture/deploy-c`, `GET /__fixture/delay?ms=&path=`; it serves `tests/fixtures/builds/a` and `b`, building each on first run with `ELSA_BUILD_HASH=fixture-a|fixture-b` (`--refresh` rebuilds); helpers `waitForController(page)`, `readCaches(page)`, `cacheStats(page)`, `goOffline(context)`, `goOnline(context)`, `storedHash(page, key)`, `deployBuildB(page)`, `deployBuildC(page)`, `seedCatalogue(page)`, `seedDerivatives(page, keys)`; `src/sw/sw.ts` gains `handleShell(event)` and a same-origin `fetch` dispatch that implements the `precache` branch of `pickStrategy` and passes everything else through.
- Consumes: Task 5's `pickStrategy`; Task 11's build. The spec registers the worker itself (`page.evaluate(() => navigator.serviceWorker.register("/sw.js"))`) so the offline row does not depend on the page-side boot Task 15 adds.

- [ ] **Step 1 — RED (server).** `tests/unit/pwa-fixture-server.test.ts` boots the server on port 0, fetches `/__fixture/state`, posts `deploy-b`, fetches it again, and asserts `a → b`; a second case asserts `/__fixture/delay?ms=300&path=/photos.php?list=1` takes ≥ 300 ms and returns the manifest body. Run: `npx vitest run --project unit tests/unit/pwa-fixture-server.test.ts` → FAIL.

- [ ] **Step 2 — GREEN the server.** Statics with `Cache-Control: no-cache` for `sw.js`, `no-store` for `?list=1`, `image/*` for `/photos/**`. Build A and B lazily; write `tests/fixtures/builds/` as git-ignored output.

- [ ] **Step 3 — GREEN the project.** The four existing projects keep `testDir: "tests/e2e"` and gain `testIgnore: ["**/pwa/**"]` — without it, `tests/e2e/pwa/*` is collected under `serviceWorkers: "block"` and every PWA row fails for the wrong reason. Add the `pwa` project with `testDir: "tests/e2e/pwa"`, `testIgnore: []`, `workers: 1`, `retries: 0`, `serviceWorkers: "allow"`, `baseURL` from `ELSA_PWA_PORT`, and a second `webServer` entry with `reuseExistingServer: false`. Validate the port the way `playwright.config.ts` already validates `ELSA_E2E_PORT`.

- [ ] **Step 4 — RED then GREEN E-PWA-01.** In `offline.spec.ts`: fresh context → `goto("/")` → register the worker from the spec → `waitForController` → assert `elsa-precache-fixture-a` holds `index.html` and one hashed asset → `goOffline` → record `performance.timeOrigin` → `reload()` → assert `/` renders with a non-empty `#app`, `timeOrigin` is **different** (a real reload happened, not a cached document reused in place), and zero console errors. Run: `$env:ELSA_PWA_PORT=4191; npx playwright test --project=pwa tests/e2e/pwa/offline.spec.ts` (POSIX: `ELSA_PWA_PORT=4191 npx playwright test …`) → FAIL: the worker exists but has no `fetch` handler, so the offline reload rejects. GREEN is `handleShell`. The copy row (`state.offline.nocache`) is Task 19.

- [ ] **Step 5 — Commit.** `test(#19): two-build fixture origin, its own port, and the offline shell row`

---

### Task 13: Snapshot runtime — network-first, 2.5 s deadline, validated write

**Files:**
- Create: `src/sw/catalogue.ts`
- Modify: `src/sw/sw.ts`
- Create: `tests/e2e/pwa/manifest.spec.ts`

**Interfaces:**
- Produces: `handleCatalogue(event: FetchEvent, deps: { cacheName: string }): Promise<Response>`; writes a `CatalogueSnapshot` (Task 2's type: `schema`, `generated`, `fetchedAt`, `body`) under the `cacheKey("/photos.php?list=1")` entry in `elsa-cat-v1`, only after `parseManifestBody` accepts the body; when the deadline fires, resolves with the stored snapshot while the network promise continues under `event.waitUntil`.
- Consumes: Task 2's `parseManifestBody`, `isCurrentSnapshot`, `COLLECTION_CACHE`; Task 5's `network-first` and `cacheKey`.

- [ ] **Step 1 — RED.** E-PWA-12 in `manifest.spec.ts`: (a) fetch `?list=1`, read the cache key and the stored `generated`; (b) `/__fixture/delay?ms=3000&path=/photos.php?list=1` — the in-page `performance.now()` delta around the fetch is < 2 600 ms **and** the body equals the previous snapshot; then the late body lands: a second fetch reads the newer `generated`; (c) an aborted route serves the snapshot; (d) `?list=1&ts=99` writes the same key. Run: `npx playwright test --project=pwa tests/e2e/pwa/manifest.spec.ts` → FAIL, nothing stored.

- [ ] **Step 2 — GREEN.** `Promise.race([network, timeout(2500)])`; on timeout read the snapshot; keep the network promise alive with `event.waitUntil(network.then(store).catch(noop))`. A malformed body never replaces a good snapshot. No `skipWaiting`, no `clients.claim` here.

- [ ] **Step 3 — Verify.** Same command → PASS, 4 tests. Confirm the cached entry is `elsa-cat-v1` and the entry count never exceeds 2.

- [ ] **Step 4 — Seed the failure.** Make the handler cache-first for one run; E-PWA-12 (a) must fail on the stale body. Revert.

- [ ] **Step 5 — Commit.** `feat(#19): serve the manifest network-first with a 2.5 s snapshot fallback`

---

### Task 14: Derivative runtime, IndexedDB index and the no-original proof

**Files:**
- Create: `src/sw/derivatives.ts`
- Create: `src/sw/cacheIndex.ts`
- Modify: `src/sw/sw.ts`, `scripts/pwa-fixture-server.mjs` (a 4 MB body at a valid derivative URL, plus an original-shaped route)
- Create: `tests/e2e/pwa/cache.spec.ts`

**Interfaces:**
- Produces: `handleDerivative(event, { caches, index }): Promise<Response>` — cache-first, `shouldCache` before `cache.put`, `planEvictions` before insert, one IDB transaction for the index; `cacheIndex` with `read()`, `write(entries)`, `remove(url)` over `elsa-cache-index`; fixture routes `GET /photos.php?image=huge.jpg&size=detail&format=jpeg&v=big` (4 194 304 B, `image/jpeg`, correct `Content-Length`) and `GET /photos/huge.jpg` (same bytes, original shape).
- Consumes: Tasks 1, 4, 6, 2.

- [ ] **Step 1 — RED.**

```ts
// E-PWA-05
expect(tile.entries).toBeLessThanOrEqual(400);
expect(tile.bytes).toBeLessThanOrEqual(20_971_520);
expect(large.entries).toBeLessThanOrEqual(200);
expect(large.bytes).toBeLessThanOrEqual(33_554_432);
expect(deviceBytes).toBeLessThanOrEqual(57_032_704);
expect(survivingKeys).toEqual(projectionFromPlanEvictions);
expect(collectionEntries).toBe(2);
// E-PWA-06
expect(keys.some((key) => /^\/photos\/[^/]+\.(jpe?g|webp)$/.test(key))).toBe(false);
expect(keys.some((key) => /(download|view|capabilities|thumb)=/.test(key))).toBe(false);
expect(await cachedKeys(page)).not.toContain("/photos/huge.jpg");
expect(await cachedKeys(page)).not.toContain("/photos.php?image=huge.jpg&size=detail&format=jpeg&v=big");
```

- [ ] **Step 2 — GREEN.** Overfill through in-page `fetch` of 450 tile URLs then 250 pack/detail URLs, in a deterministic access order; the test computes the expected surviving set with the same `planEvictions` inputs. The 4 MB derivative URL passes the allowlist and the content type, so only the size gate can stop it: the worker measures the body when `Content-Length` is absent or when the header understates it.

- [ ] **Step 3 — Verify.** `npx playwright test --project=pwa tests/e2e/pwa/cache.spec.ts` → PASS. Overfill runtime ≤ 90 s (record it; if slower, reduce to 420/210 and keep the caps).

- [ ] **Step 4 — Seed the failure.** Disable only the size gate (`if (false)` at the ceiling comparison) and confirm E-PWA-06's ceiling assertion fails **on the valid derivative URL** — the original-shaped route stays absent because the allowlist rejects it, which is a different gate and must not be credited to the size check. Revert.

- [ ] **Step 5 — Commit.** `feat(#19): cache derivatives under a byte-bounded LRU that cannot hold an original`

---

### Task 15: Lazy registration, the update loop and the single reload

**Files:**
- Create: `src/lib/pwa/boot.ts`
- Modify: `src/main.ts`, `src/lib/pwa/register.ts`
- Create: `tests/e2e/pwa/registration.spec.ts`

**Interfaces:**
- Produces: `bootPwa(win?: Window): void` — attaches the two `beforeinstallprompt`/`appinstalled` listeners immediately, then `requestIdleCallback` (2 s fallback) imports `register.ts` and registers with `{ scope: "/", updateViaCache: "none" }`; `pageBuildHash(): string` (reads `document.documentElement.dataset.version`, the single identity Task 11 writes, and throws on an empty value); `startUpdateLoop(reg, { buildHash, session, now })` (boot plus `visibilitychange` → visible, gated by `updateCheckDue`); `confirmUpdate(reg, { session })` — calls `markConfirmed(pageBuildHash(), session)` **first**, then posts `{ type: SKIP_WAITING }`; and `onControllerChange` → `shouldReloadNow(pageBuildHash(), session)` → `location.reload()` only when it returns true.
- Consumes: Task 8's `markConfirmed`, `shouldReloadNow`, `updateCheckDue`; Task 11's `data-version`.

- [ ] **Step 1 — RED.** E-PWA-04 (page half) in `registration.spec.ts`: after a full load, `await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r?.active?.scriptURL ?? null))` equals the origin's `/sw.js` — before this task the app never registers, so the assertion fails on `null` (no timeout). A second row asserts no `sw.js` entry appears in `performance.getEntriesByType("resource")` before the LCP entry's `startTime`. A third row is the ADR-0009 §6 invariant: read `t0 = performance.timeOrigin` **immediately after `goto("/")`**, before the lazy registration can run, then `waitForController` (which is what lets `clients.claim()` fire), then assert `performance.timeOrigin === t0` — capturing after the claim would read the already-replaced document or race its unload. A fourth row asserts both markers carry the same hash: after confirm, `sessionStorage` holds `confirmKey(h)` and, after the change, `reloadGuardKey(h)` with one identical `h` equal to `document.documentElement.dataset.version`; a change reporting a different hash never reloads. Run: `npx playwright test --project=pwa tests/e2e/pwa/registration.spec.ts` → FAIL, `null`.

- [ ] **Step 2 — GREEN.** Register only after idle. `confirmUpdate` writes the confirm marker before it posts the message, and `onControllerChange` reloads only when `shouldReloadNow` says so — so a `controllerchange` from `clients.claim()` (or from a build nobody confirmed) cannot replace the document. Both paths take the hash from `pageBuildHash()`; neither invents its own, so a page whose `data-version` is A can never mark a change for B. The offline row from Task 12 must stay green (the spec registers itself, so it is unaffected).

- [ ] **Step 3 — Verify.** Same command → PASS, 4 tests. Then `npx playwright test --project=pwa tests/e2e/pwa/offline.spec.ts` → still PASS, and assert there that the explicit `reload()` **does** change `timeOrigin` (a vacuous reload assertion is what hid the defect).

- [ ] **Step 4 — Seed the failure.** Remove the confirm-marker check (`if (true)` at `shouldReloadNow`'s first line) and reload on every `controllerchange`: the `t0` row must fail on the first visit, because the claim-driven change replaces the document and `timeOrigin` moves. Revert.

- [ ] **Step 5 — Commit.** `feat(#19): register after first paint and reload only a confirmed build`

---

### Task 16: Copy contract for the four PWA surfaces

**Files:**
- Modify: `src/lib/stores/dictionary.ts`, `design/copy/copy-deck.md`
- Test: `tests/unit/pwa-copy.test.ts`

**Interfaces:**
- Produces: 16 new `MessageKey` members — `state.offline.nocache`, `state.offline.badge`, `state.offline.date`, `state.offline.age`, `state.online.restored`, `update.ready`, `update.reload`, `update.dismiss`, `install.cta`, `install.dismiss`, `install.ios.title`, `install.ios.body`, `install.ios.close`, `reset.cache.cta`, `reset.cache.body`, `reset.cache.done`. `state.offline.badge` is the label, `state.offline.date` the dated line, `state.offline.age` the stale line — the three keys test-plan §6.12 names, used by one row.
- Consumes: `i18n.t` everywhere; no component writes a literal.

Proposed values (writer may reword within the caps; keys and caps are fixed):

| Key | DE | EN | Cap |
| --- | --- | --- | --- |
| `state.offline.nocache` | Noch nichts gespeichert. Eine Verbindung und ein Besuch, dann bleibt die Sammlung auf dem Gerät. | Nothing saved yet. One connection and one visit, then the Collection stays on the device. | 110 |
| `state.offline.badge` | Offline | Offline | 12 |
| `state.offline.date` | Sammlung vom {date}. | Collection from {date}. | 60 |
| `state.offline.age` | Sammlung vom {date}, {hours} Stunden alt. | Collection from {date}, {hours} hours old. | 80 |
| `state.online.restored` | Wieder verbunden. Die Sammlung ist aktuell. | Back online. The Collection is current. | 60 |
| `update.ready` | Neue Fassung bereit. | A new version is ready. | 40 |
| `update.reload` | Neu laden | Reload | 20 |
| `update.dismiss` | Später | Later | 12 |
| `install.cta` | Auf dem Gerät ablegen | Keep it on this device | 40 |
| `install.dismiss` | Nicht jetzt | Not now | 16 |
| `install.ios.title` | Auf dem Gerät ablegen | Keep it on this device | 40 |
| `install.ios.body` | Teilen, dann Zum Home-Bildschirm. | Share, then Add to Home Screen. | 70 |
| `install.ios.close` | Verstanden | Got it | 20 |
| `reset.cache.cta` | Gespeicherte Sammlung entfernen | Remove the saved Collection | 40 |
| `reset.cache.body` | Das entfernt die gespeicherte Sammlung von diesem Gerät. Die App bleibt installiert. | This removes the saved Collection from this device. The app stays installed. | 130 |
| `reset.cache.done` | Gespeicherte Sammlung entfernt. | Saved Collection removed. | 50 |

- [ ] **Step 1 — RED.**

```ts
it("has every key in both languages with identical placeholders", () => {
  for (const key of PWA_KEYS) {
    expect(DICTIONARIES.de[key]).toBeTruthy();
    expect(placeholders(DICTIONARIES.en[key])).toEqual(placeholders(DICTIONARIES.de[key]));
  }
});
it("carries a deck row for every key", () => {
  const deck = readFileSync("design/copy/copy-deck.md", "utf8");
  for (const key of PWA_KEYS) expect(deck).toContain("`" + key + "`");
});
it("never uses the bang in an error, announcement or reset string", () => {
  for (const key of PWA_KEYS) expect(DICTIONARIES.de[key] + DICTIONARIES.en[key]).not.toContain("!");
});
it("stays inside its character cap", () => { /* caps table above */ });
```

- [ ] **Step 2 — Verify red.** `npx vitest run --project unit tests/unit/pwa-copy.test.ts` → FAIL.

- [ ] **Step 3 — GREEN.** Add the keys and both values; add the deck rows (a new `## 16. PWA` section with the same six columns as the other tables). No `!`, no water vocabulary, no retired product noun. Announcements go through `#live-status` only, never a second live region.

- [ ] **Step 4 — Verify green.** Same command, then `npm run canon && npm run gate:tables && npm run test:unit` → PASS.

- [ ] **Step 5 — Commit.** `feat(#19): add the PWA copy keys to the dictionary and the deck`

---

### Task 17: `PwaStatus` — three reserved rows, one quiet offer, one quiet update

**Files:**
- Create: `src/lib/stores/pwa.svelte.ts`
- Create: `src/lib/components/PwaStatus.svelte`
- Create: `tests/unit/pwa-surfaces.test.ts`
- Modify: `src/lib/pwa/install.ts`, `src/lib/pwa/boot.ts`, `src/App.svelte`
- Create: `tests/e2e/pwa/install.spec.ts`, `tests/e2e/pwa/update.spec.ts`

**Interfaces:**
- Produces: `interface PwaStatusProps { offline: { kind: "warm" | "stale"; generatedAt: string; ageHours: number } | null; updateBuild: string | null; installKind: "prompt" | "ios" | null; onRefresh(): void; onReload(): void; onDismissUpdate(): void; onInstall(): void; onDismissInstall(): void; onIosAcknowledge(): void }`; three always-mounted rows with `data-pwa-row="badge|update|install"` at a reserved height; one `<dialog>` for the iOS sheet that opens only from a gesture on the install row; `pwa.svelte.ts` exports `pwa` with `offline`, `updateBuild`, `installKind` runes and `boot()`.
- Consumes: Tasks 7, 8, 15, 16.

- [ ] **Step 1 — RED (install).** E-PWA-07: visit 1 → all three rows render with empty text, no `dialog[open]`, `#live-status` empty; dispatch a synthetic `beforeinstallprompt` (a `new Event` with `prompt` and `userChoice` attached) and reload → visit 2 shows exactly one install row, `prompt()` fires only on the row's click (instrumented), dismissal removes it permanently across reloads and a locale switch; standalone via `addInitScript` on `matchMedia("(display-mode: standalone)")` shows nothing; iOS `addInitScript` shows the sheet once, `Escape` closes it and focus returns to the row's control. Plus `tests/unit/pwa-surfaces.test.ts`: the stylesheet declares no `animation`/`transition` on `[data-pwa-row]`. Run: `npx playwright test --project=pwa tests/e2e/pwa/install.spec.ts` → FAIL.

- [ ] **Step 2 — RED (update).** E-PWA-04 UI rows in `update.spec.ts`: record `performance.timeOrigin` and a `window` marker before the deploy; after `deployBuildB`, the update row appears with `update.ready` and its two controls; **no reload** — `data-version` still A and `timeOrigin` unchanged (a per-document entry count would be 1 again after any reload, so it proves nothing); a spy on `registration.waiting.postMessage` sees zero calls before the row's reload; dismiss → the row is gone, stays gone for that build across reloads, returns once for build C; confirm → exactly one reload (`timeOrigin` changes), `data-version` is B, and a second `controllerchange` does not reload again (`timeOrigin` stays at the new value). Run: `npx playwright test --project=pwa tests/e2e/pwa/update.spec.ts` → FAIL.

- [ ] **Step 3 — GREEN.** The store boots `bootPwa` on mount, increments the visit once per tab session, exposes facts, and starts the update loop. The component renders rows from state and calls the handlers. Reserved heights come from the token spacing scale, `font-size` from `--elsa-font-sizes-md`, colour `--elsa-colors-muted` (not `quiet`) so contrast stays above 4.5:1.

- [ ] **Step 4 — Verify.** Both commands → PASS. Measure CLS attributable to the row: a `PerformanceObserver` in the test filters `layout-shift` entries whose `sources` include the install row and asserts the sum is 0 (total CLS is #127's, do not assert it here). Seed: render the row on visit 1 → E-PWA-07 fails "nothing on visit 1"; revert.

- [ ] **Step 5 — Commit.** `feat(#19): one quiet install row and one quiet update line`

---

### Task 18: Clear the offline data from the reset dialog

**Files:**
- Create: `src/lib/pwa/clearCaches.ts`
- Modify: `src/lib/components/ResetConfirmDialog.svelte`
- Create: `tests/e2e/pwa/state.spec.ts`
- Test: `tests/unit/pwa-clear.test.ts`

**Interfaces:**
- Produces: `pickDataCaches(names: readonly string[]): string[]` (every `elsa-cat-*` and `elsa-img-*`, never `elsa-precache-*`); `clearAppData(ports: { caches: CacheStorageLike; idb: { delete(name: string): Promise<void> } }): Promise<{ caches: string[]; removed: number }>`; the dialog gains a second action (`reset.cache.cta`) with its own confirm, its own announcement (`reset.cache.done`), and `reset.body` untouched byte-for-byte.
- Consumes: Task 2's names, Task 16's copy.

- [ ] **Step 1 — RED.** Unit: `pickDataCaches(["elsa-precache-abc", "elsa-cat-v1", "elsa-img-tile-v1", "elsa-img-large-v1", "other"])` → the three data caches only; a rejecting `delete` does not abort the rest. E2E-09: warm the caches, open the reset dialog, cancel → all caches and the IDB index intact; confirm → data caches and `elsa-cache-index` gone, `elsa-precache-*` and the registration intact, an immediate offline reload still renders the shell, and `reset.body` matches the deck exactly.

- [ ] **Step 2 — Verify red.** `npx vitest run --project unit tests/unit/pwa-clear.test.ts` → FAIL; the e2e row → FAIL.

- [ ] **Step 3 — GREEN.** Implement the pure selection, the IO wrapper, and the dialog action as a separate step (its own confirm button, not a checkbox).

- [ ] **Step 4 — Verify green.** Both commands → PASS.

- [ ] **Step 5 — Commit.** `feat(#19): clear the offline data from the reset dialog, shell kept`

---

### Task 19: Offline cold, warm and stale copy (blocked by #14 and #16)

**Files:**
- Modify: `src/lib/stores/pwa.svelte.ts`, `src/lib/components/PwaStatus.svelte`
- Create: `tests/e2e/pwa/offline-copy.spec.ts`

**Interfaces:**
- Produces: `pwa.noteManifest({ source: "network" | "snapshot"; generatedAt: string; ageHours: number }): void` and `pwa.noteOffline(): void` — the two writers the manifest loader calls. `offline` maps to `state.offline.nocache` when the loader reports no snapshot and the fetch failed, to `state.offline.badge` + `state.offline.date` when a snapshot served, and to `state.offline.age` beyond 24 h.
- Consumes: the manifest loader from #14 and the collection surface from #16. If #14 names its port differently, add one adapter in `pwa.svelte.ts` and record it in `docs/build/b8-verification.md`; do not change #14.

- [ ] **Step 1 — RED.** E-PWA-01 copy: shell cached, no snapshot, offline reload → `state.offline.nocache` visible, no spinner node, no `role="alert"`, the one retry action disabled for 10 s after a failure. E-PWA-02: online visit, pack opened, offline reload → full collection, badge label plus `state.offline.date` carrying the server's `generated` date, pack opens, `naturalWidth > 0` for cached images, progress intact, `page.clock` advanced 25 h → `state.offline.age` and no error chrome. E-PWA-03: a card whose derivative was never fetched → frame, name, printed text and foil present, the art window has a non-zero box and a background, no broken-image node.

- [ ] **Step 2 — Verify red.** `npx playwright test --project=pwa tests/e2e/pwa/offline-copy.spec.ts` → FAIL (no copy yet).

- [ ] **Step 3 — GREEN.** Wire the loader's two calls; render the badge as label + dated line (never colour alone); announce `state.online.restored` once per transition through `#live-status`.

- [ ] **Step 4 — Verify green.** Same command → PASS. Record the three states' screenshots under `reports/`.

- [ ] **Step 5 — Commit.** `feat(#19): speak the offline state in both languages`

---

### Task 20: A pack is never interrupted, and the code says so

**Files:**
- Modify: `tests/e2e/pwa/update.spec.ts`
- Create: `tests/unit/pwa-no-forced-reload.test.ts`

**Interfaces:**
- Consumes: Task 15's registration; #15's pack surface (a stable marker on the open pack, the reveal completion announcement).

- [ ] **Step 1 — Write the two rows.** (Green on a correct tree — this task is the regression net, not a TDD cycle. Its evidence is the two seeded failures in Step 2.) The pack row: record `performance.timeOrigin` and a marker on the open pack, then open a pack, leave it mid-reveal, `deployBuildB`, wait for `waiting` → the pack's DOM node identity is unchanged (the marker is still there), the reveal completes, `data-version` is still A, `timeOrigin` is unchanged (the document was not replaced), and the update row is visible but not activated. The source scan, `tests/unit/pwa-no-forced-reload.test.ts`, asserts over the tracked tree: exactly one `skipWaiting(` call site and it sits in `src/sw/sw.ts` inside the `SKIP_WAITING` message branch; no `location.reload()` outside `src/lib/pwa/register.ts`; no `registerType: "autoUpdate"` (either quote style) in `vite.config.ts`; no `controllerchange` listener outside `register.ts`.

- [ ] **Step 2 — Prove both can fail (mutation, then revert).** (a) Add `window.location.reload()` to `App.svelte` for one run → the scan fails naming the file and line; revert. (b) Call `skipWaiting()` inside the worker's `install` handler → the pack row fails on `data-version` and `timeOrigin`, and the scan fails on the call-site count; revert. Paste both failure outputs into the commit body. Until these two mutations are shown, the task has not proved anything.

- [ ] **Step 3 — Verify.** `npx vitest run --project unit tests/unit/pwa-no-forced-reload.test.ts` and `npx playwright test --project=pwa tests/e2e/pwa/update.spec.ts` → PASS on the restored tree. If a row fails without a mutation, the defect is in the reload path (Task 15) or the pack's stability (#15), not the test.

- [ ] **Step 4 — Verify green** in the `pwa` project only. The `chromium` project blocks service workers, so this row cannot run there and must not be duplicated into it.

- [ ] **Step 5 — Commit.** `test(#19): a pack survives a build arriving mid-reveal, and the forced-reload paths are counted`

---

### Task 21: Deploy order and precache completeness

**Files:**
- Modify: `scripts/deploy-ionos.sh`, `tests/unit/deploy-ionos.test.ts`

**Interfaces:**
- Produces: the script refuses a stage that lacks `sw.js`, `manifest.webmanifest` or `icons/`; asserts every `"url":"…"` in the staged `sw.js` exists in the stage; keeps `index.html` last and `sw.js` after all asset and metadata files; prints the rank order it will use.
- Consumes: Task 11's build shape.

- [ ] **Step 1 — RED.** New describe in `tests/unit/deploy-ionos.test.ts`: a fixture whose `sw.js` names `assets/missing.js` → `precaches a file that is not in the stage`; a fixture build that omits `sw.js` → `deploy-ionos: sw.js is missing from the stage`; the clean fixture → the printed plan lists `assets/*`, `fonts/*`, `icons/*`, `manifest.webmanifest`, then `sw.js`, then `index.html`, and no other order. The fixture already emits `dist/sw.js`, `dist/manifest.webmanifest` and `dist/icons/icon-192.png`, and already asserts `assets < sw.js < index.html`; what is missing is a precache manifest literal inside its `sw.js` and the script's completeness check. Run: `npx vitest run --project unit tests/unit/deploy-ionos.test.ts` → FAIL (the script has no such check yet).

- [ ] **Step 2 — GREEN.** Extend the fixture through the existing `FIXTURE_BUILD` switch (the one that already emits `dist/photos/`): `sw-dangling` writes `sw.js` with `"url":"assets/missing.js"`, `sw-missing` omits `sw.js`, and the normal build gives `sw.js` a one-entry manifest literal naming `assets/app-abc123.js`. Add the three checks to the script after the existing manifest checks and before `write_plan`; keep the no-delete assertions untouched.

- [ ] **Step 3 — Verify green.** Same command → PASS. Then run `sh scripts/deploy-ionos.sh --dry-run` on the real tree and paste the order.

- [ ] **Step 4 — Commit.** `feat(#19): refuse a deploy whose worker names a file it does not ship`

---

### Task 22: Bundle and image-ledger budget gate

**Files:**
- Create: `scripts/budget-check.mjs`
- Test: `tests/unit/budget-check.test.ts`

**Interfaces:**
- Produces: `node scripts/budget-check.mjs` → exit 0/1; checks JS gzip ≤ 100 000 (reports the 60 000 target), CSS gzip ≤ 30 000, `image-budgets.json` parity with `LIMITS`, and no `/photos/<original>`-shaped reference in `dist/**/*.{html,js,css}`.
- Consumes: Task 1's budgets and the `reports/size.json` Task 11 writes.

- [ ] **Step 1 — RED.** Fixture `reports/size.json` with a 101 000 B chunk → FAIL naming the file and the number; a 61 000 B chunk → PASS with the target printed as a warning; a `dist/assets/x.js` containing `"/photos/elsa-01.jpg"` → FAIL naming the file; a drifted `image-budgets.json` → FAIL naming the field.

- [ ] **Step 2 — Verify red.** `npx vitest run --project unit tests/unit/budget-check.test.ts` → FAIL.

- [ ] **Step 3 — GREEN.** Implement the four checks; read `reports/size.json`'s `buildHash` and compare it with `dist/index.html`'s `data-version` so a stale report cannot pass.

- [ ] **Step 4 — Verify green.** Same command → PASS; then `npm run build && node scripts/budget-check.mjs` on the real tree with the measured numbers pasted into the commit.

- [ ] **Step 5 — Commit.** `feat(#19): gate the bundle bytes and the image ledger`

---

### Task 23: Wire gate 10 and the budget step

**Files:**
- Modify: `scripts/ci-gates.mjs`, `tests/unit/ci-gates.test.ts`, `package.json`, `.github/gates.json`, `.github/workflows/ci.yml`

**Interfaces:**
- Produces: `ci-gates.mjs` gains a second ratchet — **every** `run: npm run <script>` line in `ci.yml`, enforced or not, must name a script that exists in `package.json` (a pending gate with a running step is exactly where a renamed script hides). Plus the npm scripts `pwa:icons`, `gate:pwa` (`node scripts/pwa-gate.mjs && node scripts/manifest-check.mjs && playwright test --project=pwa`), `pregate:pwa` (`npm run build`), `pwa:e2e` (`playwright test --project=pwa`) and `gate:budget`; a `pwa` CI job (install, `npx playwright install --with-deps chromium`, `npm run gate:pwa`, artifact upload) and a `Budget gate` step in `verify` after `Build`.
- Consumes: Tasks 9, 10, 12, 22.

- [ ] **Step 1 — RED (genuine).** Add the `pwa` job with `run: npm run gate:pwa` and the budget step, without adding the scripts. Extend `ci-gates.mjs` with the pending-step rule and add its fixture test (`run: npm run ghost` with no `ghost` script → exit 1). Run: `npm run ci:gates`. Expected: FAIL with `ci.yml runs "npm run gate:pwa" but package.json has no script "gate:pwa"`. Before this task the same command is green, which is why the old RED was not a RED.

- [ ] **Step 2 — GREEN.** Add the scripts. `ci:gates` now passes; `npm run gate:pwa` builds and runs the three checks plus the `pwa` project. Keep `pwa` and `budget` in `pending` with their issues (#19, #25) — a pending gate with a running step still fails the PR when red, and the gate flips only in Task 28.

- [ ] **Step 3 — Verify.** `npm run ci:gates && npm run gate:pwa && npm run verify` → PASS; paste all three outputs and the `pwa` job's step list.

- [ ] **Step 4 — Seed the failure.** Rename `gate:pwa` in `package.json` for one run; `npm run ci:gates` must fail with the same message. Restore.

- [ ] **Step 5 — Commit.** `ci(#19): fail when a CI step names a script that does not exist`

---

### Task 24: Performance evidence for the four PWA rows

**Files:**
- Create: `tests/e2e/pwa/perf.spec.ts`
- Create: `docs/build/b8-verification.md`

**Interfaces:**
- Consumes: Task 11's identity, Task 12's helpers, Task 15's deferral, `docs/audits/perf-baseline.md`'s method.

- [ ] **Step 1 — RED.** Three measurements: (a) `performance.getEntriesByType("resource")` contains no `sw.js` whose `startTime` is earlier than the buffered LCP entry's `startTime`; (b) a repeat visit with the context offline renders the shell from the precache with **zero** shell network requests (counted from Playwright's request log; no navigation-entry claim, which would be 1 either way); (c) precache and worker bytes read from `node scripts/pwa-gate.mjs` output. Record the measured values.

- [ ] **Step 2 — Verify red.** Temporarily import `register.ts` statically in `main.ts`: row (a) must fail. Restore.

- [ ] **Step 3 — GREEN.** No code change if Task 15 is correct; the task is the evidence. If (a) fails on the real tree, the registration moved earlier and must be deferred again.

- [ ] **Step 4 — Write `docs/build/b8-verification.md`** with four tables: budgets (budget / measured / status), cache bounds (pool / measured / cap), the two off-budget rows left NOT ASSESSED (real-device cold boot, iOS eviction), and the commands that produced each number. A row without a measurement is `NOT ASSESSED`, never a pass.

- [ ] **Step 5 — Commit.** `docs(#19): record the PWA performance evidence`

---

### Task 25: Standard-tier accessibility audit of the new surfaces

**Files:**
- Create: `tests/e2e/pwa/a11y.spec.ts`
- Create: `docs/audits/a11y-pwa-surfaces.md`
- Modify: `tests/e2e/pwa/support/sw.ts` (a `setPwaState(page, state)` helper that seeds the three rows)

**Interfaces:**
- Produces: axe rows E-AXE-11 (install row, visit 2), E-AXE-12 (update row, build B waiting), E-AXE-13 (offline badge warm) with tags `wcag2a wcag2aa wcag21a wcag21aa wcag22aa`; target-size ≥ 44 for every new control; focus ring ≥ 2 px and ≥ 3:1; focus returns from the iOS sheet; reduced motion leaves no animation on the rows; one polite announcement per transition.
- Consumes: `tests/e2e/support/a11y.ts` helpers (import them into the `pwa` project rather than copying).

- [ ] **Step 1 — RED.** Write the three rows and the four geometry/motion assertions. Run: `npx playwright test --project=pwa tests/e2e/pwa/a11y.spec.ts` → FAIL on the missing state helper, then on any real finding (record it before "fixing" anything).

- [ ] **Step 2 — GREEN.** Implement `setPwaState`; fix findings in the component, never by widening the axe tag set or adding a baseline entry without a date, reason and issue.

- [ ] **Step 3 — Verify.** Same command → PASS. Paste the violation counts (0 critical, 0 serious, 0 moderate).

- [ ] **Step 4 — Write `docs/audits/a11y-pwa-surfaces.md`** with the scope, the measured rows, the commands, and a NOT ASSESSED register (screen reader pass, forced-colors, iOS assistive tech, the EN rows if #16 has not merged). No conformance claim beyond what was measured.

- [ ] **Step 5 — Commit.** `docs(#19): audit the PWA surfaces against the Standard tier`

---

### Task 26: E-PWA-08 — privacy with the worker registered

**Files:**
- Create: `tests/e2e/pwa/privacy.spec.ts`
- Modify: `scripts/pwa-fixture-server.mjs` (header-injection routes and a second origin)

**Interfaces:**
- Produces: fixture routes that answer an **allowlisted derivative URL** and vary only the gate under test — `GET /photos.php?image=probe.jpg&size=tile&format=jpeg&v=probe` with `Set-Cookie`, the same URL with `Vary: Cookie|*|Accept-Language` (and a control with `Vary: Accept-Encoding`), and the same URL under `credentials: "include"` and under an `Authorization` header. Each is a URL the admission gate would otherwise store, so a refusal is attributable to the injected gate and the cache assertion is not vacuous. Plus a second listener on `ELSA_PWA_PORT + 1` serving an image at the *same* path shape, so the cross-origin refusal is likewise one gate wide, with the same-origin copy as its control.
- Consumes: Task 14's runtime, Task 12's server. The controls matter: for every "not stored" row the suite first stores the identical same-origin, header-free URL and asserts it **is** cached, then replays it with one mutation (header, origin or credentials) and asserts it is not.

- [ ] **Step 1 — RED.** E-PWA-08: run the full journey online, then read every cache and the IDB index — zero third-party request hosts, zero entries whose key has another origin; for each probe URL the control copy **is** cached and the mutated copy is **served to the page** (`response.ok`, byte length > 0) but **absent from every cache**; a `Vary: Accept-Encoding` response *is* stored, while `Vary: Cookie`, `Vary: *` and `Vary: Accept-Language` are not; a `credentials: "include"` request and a request carrying `Authorization` are served but never stored; a `format=jpeg` URL is never answered from a WebP body (magic-number sniff, not `Content-Type`). Run: `npx playwright test --project=pwa tests/e2e/pwa/privacy.spec.ts` → FAIL (no routes, no assertions).

- [ ] **Step 2 — Verify red.** Same command; the red must name the first missing route or the first stored injected response, not a timeout.

- [ ] **Step 3 — GREEN.** Add the routes and the second origin; no worker change should be needed — if one is, the admission gate (Task 4) is wrong, and the fix goes there with its unit row.

- [ ] **Step 4 — Verify green.** Same command → PASS. Record the request count and the cache key count in `docs/build/b8-verification.md`.

- [ ] **Step 5 — Commit.** `test(#19): prove the worker stores nothing private and nothing cross-origin`

---

### Task 27: E-PWA-11 — the browser's own installability verdict

**Files:**
- Create: `tests/e2e/pwa/installability.spec.ts`
- Modify: `docs/build/b8-verification.md`

**Interfaces:**
- Produces: `Page.getInstallabilityErrors` via a CDP session returns `[]` against the built app on the fixture origin; `Page.getAppManifest` reports a parsed manifest with no `errors`; the WebKit "not applicable — no installability domain" reason is recorded, never skipped silently.
- Consumes: Task 10's icons, Task 11's manifest, Task 12's origin.
- Deviation recorded: test-plan §6.12 files E-PWA-11 under `manifest.spec.ts`. It lives in its own `installability.spec.ts` because the probe is a CDP session, not a manifest read; the ID and its assertion are unchanged, and Task 28 names the file when it flips the gate.
- This task runs in slice 2, after Task 10 and Task 11 — so the clean tree is expected to pass on the first run. Its RED is seeded, not ambient.

- [ ] **Step 1 — Write the spec.** `const cdp = await context.newCDPSession(page)`, `await cdp.send("Page.enable")`, `const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors")` → `expect(installabilityErrors).toEqual([])`; then `Page.getAppManifest` → `expect(manifest.errors).toEqual([])` and `expect(manifest.url).toContain("/manifest.webmanifest")`.

- [ ] **Step 2 — RED (seeded, mandatory).** Remove the `192x192` `any` entry from `dist/manifest.webmanifest` (a one-line edit to the built artefact; `npm run build` restores it) and run `npx playwright test --project=pwa tests/e2e/pwa/installability.spec.ts`. Expected: FAIL, with the browser's own reason naming the missing 192 icon. The seed must be a **required** icon: Chrome's installability criteria are a 192 and a 512 icon — `maskable` is a Lighthouse audit, not an installability error, so deleting the maskable entry leaves `installabilityErrors` at `[]` and proves nothing. A 404 target for the 192 entry is the second acceptable seed. Without this step the spec's first run proves nothing.

- [ ] **Step 3 — Restore and verify green.** `npm run build && npx playwright test --project=pwa tests/e2e/pwa/installability.spec.ts` → PASS. If the array is non-empty, the defect is in the manifest or an icon (Tasks 3, 10, 11) — fix there, never by relaxing the assertion to "not more than N errors".

- [ ] **Step 4 — Record.** Write the Chromium result, the seed's failure text and the WebKit reason into `docs/build/b8-verification.md`; a WebKit skip is a documented "not applicable", not a pass.

- [ ] **Step 5 — Commit.** `test(#19): assert the browser reports the app as installable`

---

### Task 28: Verification, tracker and the gate flip

**Files:**
- Modify: `.github/gates.json`, `docs/build/b8-verification.md`, `docs/audits/a11y-pwa-surfaces.md`, `docs/test-plan.md` (§6.12 status note), `tests/e2e/README.md`

**Interfaces:**
- Consumes: every earlier task.

- [ ] **Step 1 — Full local gate.** Run `npm run verify`, `npm run gate:pwa`, `npm run pwa:e2e`, `node scripts/budget-check.mjs`; paste each output with its counts. A red row stops the task.

- [ ] **Step 2 — CI evidence.** Push, then `gh pr checks <n>` and the `pwa` job's run URL. The `pwa` gate flips from `pending` to `enforced` only when the `pwa` project — including E-PWA-08 (Task 26) and E-PWA-11 (Task 27) — is green on `ubuntu-latest`. If it is red for #127's font reason, keep it pending, name #127 in the PR, and do not flip it.

- [ ] **Step 3 — Tracker.** Move the E-PWA rows out of the blocked table in `tests/e2e/README.md`; note in `docs/test-plan.md` §6.12 which rows now run and which stay release-checklist items; record the two deferred rows (real device, iOS eviction) in `docs/build/b8-verification.md`. File a follow-up for anything deferred with the evidence.

- [ ] **Step 4 — PR.** Body: `Closes #19`, the merge gate (all named gates green, or the gate and issue that stays pending), the `budget` gate still pending on #25 with the unmeasured rows named, and the resolution table mapping each review finding to `file:line`, commit SHA and command output. Request `cs-devops-engineer` and `cs-accessibility-engineer`.

- [ ] **Step 5 — Commit.** `docs(#19): verification record and gate flip`

---

## Self-Review

- **Spec coverage.** ADR-0009 §1 scope: installable (3, 10, 11, 27), offline shell (11, 12), offline collection snapshot (2, 13, 19), offline derivatives (14), update prompt (8, 15, 17, 20), install offer (7, 17). §4 cache schema and §9 admission: 1, 2, 4, 6, 14, 26. §5 strategies: 5. §6 lifecycle: 11, 15. §7 taxonomy: 19 (cold/warm/stale/image-miss) plus `update-waiting` (17) and `online-restored` (19). §8 install: 7, 17. §9 privacy: 4, 14, 18, 26. §10 degradation: 18 (quota path is the evictive insert in 6/14) and 19 (shell-cold). Performance rows: 9, 11, 22, 24. Deploy: 21. Gate 10 and #25: 23, 28. A11y Standard audit: 25. Test-plan §6.12 IDs E-PWA-01..12 all have an owning task: 12 (01 shell), 19 (01 copy, 02, 03), 17 (04 UI, 07), 13 (12), 14 (05, 06), 18 (09), 10 + 11 (10), 26 (08), 27 (11), 20 (04 pack). Two spec paths deviate from §6.12 and say so in their tasks: E-PWA-10 is a script plus a Vitest case over a fixture directory (Task 10), E-PWA-11 is `installability.spec.ts` because it is a CDP probe (Task 27).
- **Every RED is reachable.** Task 23's RED is a new `ci-gates.mjs` rule, because the old one only inspected `enforced` gates. Task 12's RED is a missing `fetch` handler (the spec registers the worker itself). Task 15's RED is `getRegistration()` returning `null` plus a `t0` captured **before** registration that moves if `clients.claim()` can reload the first visit. Three tasks prove an assertion that is green on a correct tree by **mutation**, and say so in the step: Task 20 (add `location.reload()`, call `skipWaiting()` at install), Task 24 (register statically), Task 27 (remove the **192 `any`** entry from the built manifest — a required icon; the maskable entry is a Lighthouse audit and would leave `installabilityErrors` empty). No step claims a failure the code path cannot produce, and no task calls a green run a RED.
- **No vacuous document-identity assertion.** A per-document `getEntriesByType("navigation").length` is 1 before and after any reload, so it cannot detect one. Tasks 12, 15, 17 and 20 assert `performance.timeOrigin` (changed after an explicit reload, unchanged when no reload may happen), which is the only in-page signal that the document was replaced.
- **Interfaces named once.** `LIMITS`/`ceilingFor` (1) feed 4, 6, 14, 22; `dataCacheNames` and `CatalogueSnapshot` (2) feed 11, 13, 14, 18; `MANIFEST`/`MANIFEST_ICONS`/`APPLE_TOUCH_ICON` (3) feed 10, 11; `shouldCache`/`isDerivativeUrl` (4), `pickStrategy`/`cacheKey` (5), `planEvictions` (6) feed 14, 26; `updateCheckDue`/`shouldReloadNow` (8) feed 15; `KeyValueStore` (7) feeds 8. No later task re-declares an earlier name.
- **Project isolation.** The four existing Playwright projects gain `testIgnore: ["**/pwa/**"]` in Task 12, so no PWA row is ever collected under `serviceWorkers: "block"`; the `pwa` project owns the directory.
- **Review Focus.** Each of the five lines names its task and test; none is left to a reviewer's memory.
- **Deliberate deferrals.** Tasks 19 and 20 are blocked by #14/#15/#16 because `App.svelte` still renders fixtures; slices 1–2 land first and say so. The live-response image ceilings inside gate 9 stay with #124; `budget` therefore stays `pending` and the unmeasured rows are named, not claimed.
