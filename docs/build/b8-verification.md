# B8 PWA — verification record

> **Slice coverage:** slices 1–2 of `docs/superpowers/plans/2026-12-06-b8-hardening-pwa.md`
> (policy, worker, build identity, byte gates, page surfaces, reset-cache). The
> offline-copy rows (E-PWA-01 copy, E-PWA-02, E-PWA-03) and the pack-interruption
> row (E-PWA-04 pack half) stay open with #19 until slice 3, because B4's pack is
> not merged.
>
> **Measured on:** Windows 11 (owner host), Node 26.13.1, npm 11.20.0, Chromium
> 2026-12-06. A row without a measurement is `NOT ASSESSED`, never a pass.
>
> **Deviation:** E-PWA-08 lives in `tests/e2e/pwa/cache-privacy.spec.ts`. The
> plan's `privacy.spec.ts` basename collides with the planned
> `tests/e2e/privacy.spec.ts` and would make `check-paths` read two documents as
> stale; the ID and its assertions are unchanged.
>
> **Reset and the visit counter:** reset removes every `lucky-elsa.*` key as
> before; the next boot re-creates only `lucky-elsa.visits.v1` (the PWA visit
> count, ADR-0009 §8), which E-RST-07 exempts. No collection or preference key
> returns.

## 1. Byte budgets

| Budget | Cap | Measured | Status | Command |
| --- | ---: | ---: | --- | --- |
| Precache total (gzip, 15 files) | 409,600 B | **285,198 B** (69.6 %) | OK | `node scripts/pwa-gate.mjs` |
| `dist/sw.js` (gzip) | 25,600 B | **9,072 B** (35.4 %) | OK | `node scripts/pwa-gate.mjs` |
| Initial JS (gzip) | 100,000 B (60,000 target) | **56,927 B** | OK, under target | `node scripts/budget-check.mjs` |
| CSS (gzip) | 30,000 B | **9,315 B** | OK | `node scripts/budget-check.mjs` |
| Build identity | one hash | `data-version` = `elsa-precache-<hash>` = `4b00fcd2a99d` | OK | `node scripts/pwa-gate.mjs` |
| First visit before LCP | 0 worker requests before paint | **0** `register("/sw.js")` calls before the LCP entry (in-page timestamp; registration waits for the buffered LCP entry + a paint frame) | OK | `tests/e2e/pwa/perf.spec.ts`, `tests/e2e/pwa/registration.spec.ts` |
| Repeat visit, offline | 0 shell requests | **0 HTTP hits at the fixture origin** | OK | `tests/e2e/pwa/perf.spec.ts` |

## 2. Cache bounds (fixture origin, E-PWA-05)

The fixture serves 631 B bodies at every derivative URL, so the byte figures
below measure the LRU's bookkeeping, not a production rendition size.

| Pool | Measured entries | Measured bytes | Cap entries | Cap bytes | Status |
| --- | ---: | ---: | ---: | ---: | --- |
| `elsa-img-tile-v1` | **400** | **122,800 B** | 400 | 20,971,520 B | OK |
| `elsa-img-large-v1` | **200** | **61,400 B** | 200 | 33,554,432 B | OK |
| `elsa-cat-v1` | **2** | **1,055 B** | 2 | 2,097,152 B | OK |
| `elsa-precache-fixture-b` | 11 | 358,849 B | — | 409,600 B (real build gate) | OK |
| Device total | — | **544,104 B** | — | 57,032,704 B | OK |

Overfill runtime: 450 tile + 250 large sequential fetches completed in
**25–46 s** per run (plan budget ≤ 90 s). LRU order asserted by exact key set:
the newest 400 tiles and 200 large entries survive; the oldest are absent.

## 3. Off-budget rows

| Row | Why | Status |
| --- | --- | --- |
| Real-device cold boot (mid-range Android, 4G) | No device on this host; a desktop Chromium loopback is not the measurement | NOT ASSESSED |
| iOS storage eviction (7-day, non-installed) | Needs a real Safari container observed across the eviction window | NOT ASSESSED |

Both stay release-checklist items; neither is edited out of the plan or this
record.

## 4. Privacy with the worker registered (E-PWA-08)

| Measure | Value |
| --- | --- |
| Request hosts observed during the probe journey | **1** (`127.0.0.1`); the deliberate cross-origin probe is the only second origin |
| Stored keys after the probe sequence | **13** (11 precache entries + the plain and `Vary: Accept-Encoding` controls) |
| Gates that store nothing | cross-origin, `Vary: Cookie`, `Vary: *`, `Vary: Accept-Language`, `credentials: "include"`, `Authorization`, a `Set-Cookie` response (marked `Vary: Cookie`, since `Set-Cookie` is a forbidden response header a worker cannot read) — enforced for derivative writes, the network-first catalogue snapshot (`/photos.php?list=1`) and the `/photos.json` handler via the shared `cachePolicy.ts` privacy gates |
| Format separation | a `format=jpeg` URL is answered with `FF D8 FF` bytes, never a WebP body |

The `Set-Cookie` row is the one gate with a platform limit: the Fetch spec hides
the header from a service worker, so the enforceable signal is the `Vary: Cookie`
mark an honest per-cookie response carries. The worker's own `Set-Cookie` check
stays in place for engines that do expose it.

## 5. Installability (E-PWA-11)

| Check | Result |
| --- | --- |
| Chromium CDP `Page.getInstallabilityErrors` | **`[]`** |
| Chromium CDP `Page.getAppManifest` `errors` | **`[]`**, URL `/manifest.webmanifest` |
| Parsed manifest | 3 icons (192 `any`, 512 `any`, 512 `maskable`) |
| Seeded failure | `PWA_FIXTURE_MANIFEST=broken` (a 404 at `/manifest.webmanifest`) → `Page.getAppManifest().data` is empty, the parse assertion fails |

Measured platform fact: in this Chromium build `Page.getInstallabilityErrors`
returns `[]` even with the 192 icon removed **and** with `name` removed, so the
icon-removal seed the plan proposed no longer produces a failure. The assertion
that can still fail is the parseable manifest document, and the seed above uses
it. The `pwa` project is Chromium-only; WebKit is **not applicable** to this
probe (no installability CDP domain), which is a recorded limitation, not a
skipped pass.

## 6. Commands

```sh
npm run build
node scripts/pwa-gate.mjs
node scripts/budget-check.mjs
node scripts/manifest-check.mjs dist
ELSA_E2E_PORT=4341 ELSA_PWA_PORT=4342 npm run gate:pwa
```

The `pwa` Playwright project runs `workers: 1`, `retries: 0`, a fresh context per
test, on its own fixture origin. Slice 1–2 evidence on `4b00fcd2a99d`: **33 tests
green** (`a11y`, `cache`, `cache-privacy`, `install`, `installability`,
`manifest`, `offline`, `perf`, `registration`, `state`, `update`), plus
`pwa-gate` precache **285,198 / 409,600 B** (15 entries), `sw.js` **9,072 /
25,600 B**, `manifest-check` ok, and `budget-check` JS **56,927 / 100,000 B**
(target 60,000) · CSS **9,315 / 30,000 B**.
