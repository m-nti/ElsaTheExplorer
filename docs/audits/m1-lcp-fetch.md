# #26 — LCP image fetch: before and after

> **Date**: 2026-11-22 · **Branch**: `fix/m1-lcp-duplicate-fetch` · **Base**: `6b9c50a`
> **Owner**: `performance-analyst` · **Cross-check**: `cs-frontend-engineer`
> **Method**: built artifact (`npm run build` → `dist/`), served by `vite preview`,
> measured with Playwright 1.65.1 + the installed Chrome/WebKit at 390 × 844 DPR 2 and
> at the Playwright desktop/phone device profiles. Every response byte count is the
> decoded body length; layout shifts come from a buffered `layout-shift` observer that
> keeps each entry's `sources`.

## What the ticket asserted, and what this branch shows

The ticket carries the pre-refactor measurement: `index.html` shipped
`photos/thumbs/elsa-01.jpg` (111,920 B) and `app.js:250` then repointed the same element
at `photos.php?thumb=…` (62,248 B) — **174,168 B and two requests for one picture**.

That defect no longer exists in the v2 app, and not by accident of measurement: the shell
ships **no image and no image preload**, and `CardFace` renders `model.photo.src` once.
The remaining work was to prove it, to stop the shell from being able to reintroduce it,
and to fix the one acceptance criterion that measurably failed (CLS, which was the display
face swapping, not the picture).

## Before and after

| Measurement | Legacy (v1, audited) | This branch, before | This branch, after |
|---|---:|---:|---:|
| Image requests for the first-view picture | 2 | 1 | 1 |
| Bytes for that picture | 174,168 | 1,636 | 1,636 |
| Requests for any one URL | 2 | 1 | 1 |
| `fetchpriority` on the picture | absent | absent | `high` |
| `loading` on the picture | absent | absent | `eager` |
| Declared vs decoded pixels | 720 × 720 vs 720 × 540 | 540 × 720 vs 540 × 720 | 540 × 720 vs 540 × 720 |
| Layout shift with the picture as a source | not instrumented | 0 | 0 |
| Total CLS (390 × 844) | 0 (baseline) | 0.0075 | 0.0006 |

The legacy column is the audited measurement in `docs/audits/perf-baseline.md`; the source
photos and `photos/thumbs/` are not committed, so it was not re-measured here. The v2
picture is the 1,636 B `photo-unavailable.webp` placeholder because the manifest pipeline
is not wired to a card surface yet (B3 / #14 owns the seal preview); it is well inside
every rung ceiling, and the 62,248 B PHP thumb remains unmeasured as an LCP element.

## The single request, as measured

```
/img/photo-unavailable.webp   image  200  1,636 B  image/webp  no-cache
naturalWidth 540 = width 540 · naturalHeight 720 = height 720
```

First view on that run: 7 requests, 133,677 B in total, no duplicate URL. The picture's
`Content-Type` is WebP, so `E-DLV-02`'s tile ceiling of 36,000 B applies — 1,636 B is
inside it.

LCP is advisory (`docs/test-plan.md` §8.1) and the element is viewport-dependent: at
390 × 844 the entry is `IMG.photo` (cold Chrome, 2,056 ms on loopback), at 1280 × 720 it
is `H1.wordmark`. The spec therefore asserts "if the LCP is an image, it is this image"
rather than pinning an element that changes with width.

## Why CLS was not zero, and what was changed

Attribution first: with only the Ultra font blocked, CLS was `0`; with only Chivo blocked
it was `0.0052`; with nothing blocked `0.0075`. The shift sources named the wordmark text
box (moving 2-14 px) — the Ultra `font-display: swap` swap, not the image.

The fix is a metric-matched interim face, not a change to the loading policy: `Ultra
Fallback` (Georgia / Times New Roman) with `size-adjust: 140.41 %` (measured advances at
100 px: Ultra 1070.75 / Georgia 762.60) and `ascent-override: 71.9 %`,
`descent-override: 19.2 %` — those overrides are relative to the adjusted em, so they are
Ultra's `101 % / 27 %` divided by `1.4041`. `font-display: swap` stays, as the art bible
requires.

Result: the wordmark no longer moves at all. The residual `0.0006` comes from the **Chivo**
swap on three text nodes (tagline and eyebrow move 1 px; the credit label re-measures
80 → 89 px). Chivo's interim face is whatever the OS supplies, so a metric-matched Chivo
fallback needs per-platform verification before it can be trusted — filed as **#81**
rather than guessed at here.

## What now fails if the defect returns

| Gate | Where | Catches |
|---|---|---|
| `tests/unit/lcp-contract.test.ts` | Vitest `unit` (enforced chain) | a shell image the app rewrites; a preload whose URL the app never renders; more than one image preload |
| `tests/e2e/lcp.spec.ts` | Playwright (`E-DLV-09`, `E-DLV-10`, `E-DLV-02`) | two requests for one element; declared ≠ decoded pixels; a response over the rung ceiling; a picture-sourced layout shift; a preload that disagrees with the rendered URL |

The unit gate's negative proof is the legacy pair itself: the audit runs over
`legacy/index.html` plus `legacy/assets/js/app.js` and must find `#pack-preview` rewritten,
so a green run is never a green run over nothing.

## #81 — the last 0.0006, and why it took two faces

> **Branch**: `fix/m1b-chivo-fallback` · **Base**: `985c678` · **Owner**: `performance-analyst`
> · **Cross-check**: `cs-frontend-engineer`. Same method, with one correction: the font is
> held until the first frame has painted and then released. On loopback Chivo sometimes
> wins the race against first paint, and the same page then reports **0 with the defect
> present** — the measurement below is the worst case, every run.

| Measurement | Before | After |
|---|---:|---:|
| CLS, cold first view 390 × 844 DPR 2 (Chromium) | 0.000565 | **0** |
| CLS, cold first view 1280 × 720 (Chromium) | 0.000305 | **0** |
| Layout-shift entries at either viewport | 2 sources per entry | none |
| Chivo bytes | 29,368 B | 29,368 B (unchanged) |
| `font-display` | `swap` | `swap` (both faces) |
| Rendered pixels, final state (Chivo loaded) | — | byte-identical, 0 differing pixels at both viewports |

Shift sources before, 390 × 844 — vertical only, 1 px each:

| Node | Previous rect | Current rect |
|---|---|---|
| eyebrow text (`Sammelwerk · Erste Auflage`) | y 32, h 13 | y 33, h 13 |
| tagline text (`Die Sammlung ist…`) | y 169.5, h 34.5 | y 170.5, h 34.5 |

Chivo's `hhea` is **940 / −250 at 1000 upem, no line gap** (read from
`public/fonts/chivo-latin.woff2` with `fontverter`), so the interim face has to declare
`ascent-override: 94 %` and `descent-override: 25 %` *of the adjusted em* — i.e. divided by
`size-adjust`. The old interim face was Segoe UI through `system-ui`, whose line box is
133 per 100 px against Chivo's 119: the 1 px is that difference, rounded.

**The advance ratio is not one number.** Measured at 100 px (canvas `measureText`, the
shipped subset):

| Case | Chivo | Arial | Ratio | Resulting `size-adjust` |
|---|---:|---:|---:|---:|
| sentence copy (`Die Sammlung ist das Produkt…`) | 3268.149 | 3095.654 | 1.0557 | **105.57 %** |
| tracked uppercase (`SAMMELWERK · ERSTE AUFLAGE`, 11 px / 600 / 0.14 em) | 212.969 | 220.15 | 0.9672 | **96.72 %** |

Chivo's caps are *narrower* than Arial's while its sentence copy is *wider*. One face
therefore cannot serve both: with `Chivo Fallback` alone the centred eyebrow line moved
7.95 px (CLS 0.000121) because a centred line's start moves by half the advance change.
The fix ships two `local()` faces — `Chivo Fallback` (body, 105.57 %) and
`Chivo Label Fallback` (tracked labels, 96.72 %), selected by the `fonts.body` and
`fonts.label` tokens — each with the same `94 / 25` hhea division:

| Face | `size-adjust` | `ascent-override` | `descent-override` | `line-gap-override` |
|---|---:|---:|---:|---:|
| `Chivo Fallback` | 105.57 % | 89.04 % | 23.68 % | 0 % |
| `Chivo Label Fallback` | 96.72 % | 97.19 % | 25.85 % | 0 % |

Arial is the base because `local("Arial")` resolves to Arial on Windows/macOS and to
Liberation Sans on Linux, which is advance-compatible with Arial (same 1854/434/67 hhea
and identical advances). Both faces are `local()`-only: **zero new bytes**, and the font
budget gate is unchanged.

The `.eyebrow` is the only surface that needed `fonts.label`; every other tracked label
sits in a left-anchored box, where an advance change moves nothing.

### What now fails if #81 returns

| Gate | Where | Catches |
|---|---|---|
| `tests/unit/chivo-fallback.test.ts` | Vitest `unit` (enforced chain) | a fallback that downloads bytes; a fallback behind `system-ui` in the stack; a `size-adjust` edited without re-deriving the overrides; a `swap` removed; the label face losing its narrower ratio |
| `tests/e2e/lcp.spec.ts` | Playwright | CLS ≠ 0 at 390 × 844 and 1280 × 720 (forced late swap); a fallback whose line box, baseline or advance stops matching Chivo on Chromium *and* WebKit |

The e2e measurement now forces the swap (holds the font until the first frame paints).
That is the point: the pre-fix spec reported `0.0006` on one run and `0` on the next
because the font sometimes won the race — a gate that passes without the fix is not a gate.

## #127 — Linux: which faces resolve, and the two defects the argument hid

> **Branch**: `fix/127-linux-chivo` · **Base**: `e11ed22` · **Owner**: `performance-analyst`
> · **Cross-check**: `cs-devops-engineer`. Method: `ubuntu-latest` (GitHub runner image,
> FreeType), Playwright Chromium 159 against the built artifact served by `vite preview`,
> plus a face probe that injects the shipped descriptors and measures with `FontFace` /
> Range rects. Every number below is from `.github/workflows/diagnose-fonts.yml`, which
> ran on the branch and is deleted in the fix commit.

### What `local()` resolves

| Probe | ubuntu-latest | Windows |
|---|---|---|
| `fc-match Arial` | `LiberationSans-Regular.ttf` "Liberation Sans" | Arial |
| `fc-match Georgia` | `DejaVuSerif.ttf` "DejaVu Serif" (fontconfig alias) | Georgia |
| `local("Arial")` in Chromium | **NetworkError** | resolves |
| `local("Liberation Sans")` | resolves | NetworkError |
| `local("Georgia")` | **NetworkError** | resolves |
| `local("Times New Roman")` | **NetworkError** | resolves |
| `local("Liberation Serif")` | resolves | NetworkError |

`fonts-liberation` and `fonts-dejavu-core` are already on the runner. Chromium's
`local()` matches a family/PostScript name and does **not** apply fontconfig's alias
rules: `fc-match Arial` printing Liberation Sans does not make `local("Arial")` resolve.
`Chivo Fallback` survived through its second candidate; `Ultra Fallback` did not — its
face was in the `error` state (`document.fonts.check('400 52px "Ultra Fallback"')` was
`false`), so the family fell through to the generic `serif`.

### Defect 1 — the Ultra fallback was dead on Linux (the CLS)

First paint of the wordmark:

| At 52 px (`Elsa the Explorer`) | Ultra | `Ultra Fallback` (error) → generic serif |
|---|---:|---:|
| advance width | 558 px | 360.98 px (DejaVu Serif) |
| line box | 66 px | 59 px |
| baseline | 52 px | 47 px |

On load the centred masthead widened from 441 px to 734 px — one layout-shift entry,
source `HEADER.masthead`, `previousRect.x 422.39` → `currentRect.x 275.95`:
**CLS 0.01175 at 1280 × 720**, and 0.044 in the #126 run at 390 × 844, where the
wordmark wraps. It is not the Chivo face at all, which is why the Chivo metric
assertion and the CLS assertion failed together.

Fix: a second `local()` face for the face Linux actually ships — `Ultra Fallback
Linux`, `local("Liberation Serif")`, `size-adjust: 154.24 %` (measured advances at
100 px: Ultra 1070.75 / Liberation Serif 694.2), `ascent-override: 65.48 %`,
`descent-override: 17.5 %` (Ultra's `101 % / 27 %` divided by 1.5424). It sits after
`Ultra Fallback` and before the generic `serif`, so a host with Georgia still takes
Georgia. One `@font-face` carries one `size-adjust`, which is why this is a second face
and not a third `local()` in the Georgia face: Georgia needs 140.41 %, Liberation Serif
154.24 %. **Zero new bytes**; the font budget is unchanged.

### Defect 2 — FreeType hinting, not the face (the 11 px)

`Chivo Fallback` did resolve on Linux (Liberation Sans, advance-compatible with Arial),
yet the suite measured 11 px (2.56 %) wider. The cause is the rasteriser: FreeType hints
glyph advances onto the pixel grid, so a 5.57 % `size-adjust` does not scale a hinted
width by 5.57 %, and the two faces round differently.

| 400 13 px, the 64-character copy | default (hinted) | `--font-render-hinting=none` |
|---|---:|---:|
| Chivo | 429 px | 424.875 px |
| `Chivo Fallback` | 440 px (**+2.56 %**) | 424.6875 px (**−0.044 %**) |
| Liberation Sans at 100 % | 409 px | 402.4375 px |

Across sizes the unhinted ratio stays inside 0.1 % (11 px: 359.5 / 359.39; 16:
522.91 / 522.41; 26: 849.73 / 849.38; 130: 4248.61 / 4248.31); hinted, it oscillates
around the grid (11: 371 / 377; 13: 429 / 440; 16: 530 / 524; 26: 846 / 844; 130:
4260 / 4236). No single `size-adjust` fits that curve, and 13 px is exactly the body
size, so tuning the ratio would only move the error to another step.

Fix: the Chromium projects launch with `--font-render-hinting=none` — fractional
advances, the mode DirectWrite already uses on Windows; it is a FreeType switch and
WebKit ignores it. **The 0.2 % body tolerance, the 2.5 % label tolerance and the
`< 0.5 px` line-box/baseline assertions are unchanged**; the gate now measures the
metric property instead of the pixel grid. The CLS rows still run in that mode and still
catch a dropped face: Defect 1 measures ≈0.0118 (0.0115–0.0118 across runs) under the same flag.

`Chivo Fallback` / `Chivo Label Fallback` now list `local("Liberation Sans"),
local("Arial")`: the face that resolves on Linux is tried first, and Windows/macOS fall
through to Arial in one lookup.

### After — both platforms

| Measurement (ubuntu-latest) | before | after |
|---|---:|---:|
| `Ultra Fallback` face state | error: `local("Georgia")` and `local("Times New Roman")` reject | unchanged (still correct where Georgia exists) |
| `Ultra Fallback Linux` | absent | loaded (`local("Liberation Serif")` resolves) |
| Wordmark 52 px, fallback advance | 360.98 px (generic serif) | 556.66 px |
| Wordmark 52 px, Ultra advance | 558 px | 556.80 px unhinted |
| Wordmark 52 px, fallback line box | 59 px | 67 px vs Ultra 66 px (1 px; the 0.5 px bound is the Chivo pair, not this face) |
| CLS, 390 × 844 DPR 2 | 0.044 (CI) | **0** unhinted and hinted |
| CLS, 1280 × 720 | 0.01175 | **0** unhinted (the gate); 0.00028 hinted |
| Chivo 400 13 px advance Δ | 11 px (+2.56 %) | 0.19 px (−0.044 %) unhinted |
| Chivo label 600 11 px advance Δ | 5 px (2.27 %, inside the 2.5 % tolerance) | 0.14 px unhinted |

The 0.00028 under hinting is Defect 2 at the display size: the face resolves and the
line box matches, but hinted advances still quantise per glyph (masthead 727 px against
Ultra's 734 px). It is below the 0.005 guardrail and is not a metric defect, so the
audit states it rather than rounding it away; the gate measures the unhinted metric,
where the two faces are 0.14 px apart.

The CI run for this branch
([run 47660541117](https://github.com/m-nti/ElsaTheExplorer/actions/runs/47660541117/job/146116817189),
job `e2e`, head `b3eb2da`, after merging B3) reports **327 passed, 25 skipped,
0 failed in 5.6 min** on ubuntu-latest; the same head passes `verify`,
`verify-windows` and `axe`. Merging B3 (#136) also surfaced two loading-phase
races in `entrance.spec.ts`: a 1.2 s mocked delay expired before the page mounted
under the full suite's load, so a "loading" assertion saw `ready`. The tests now
hold the loading phase with a promise gate (`mockCatalogueHold`) instead of racing
a timer — no assertion changed.

| Gate | Where | Catches |
|---|---|---|
| `tests/unit/ultra-fallback.test.ts` | Vitest `unit` (enforced chain) | a missing Linux serif face; one `size-adjust` reused for two faces with different advances; the Linux face placed after the generic `serif`; Chivo's src order regressing to the alias that does not resolve |
| `tests/e2e/lcp.spec.ts` | Playwright, all four projects | the 0.2 % body / 2.5 % label advance parity, the `< 0.5 px` line box and baseline, and CLS ≠ 0 at 390 × 844 and 1280 × 720 |
| `.github/workflows/ci.yml` job `e2e` | CI, ubuntu-latest | the whole suite on the platform that found both defects; the gate is `enforced` in `.github/gates.json` |

## NOT ASSESSED

- **WebKit CLS.** Safari exposes no `layout-shift` entry type, so `cls === 0` is
  unmeasurable there and those two tests are skipped by name on WebKit. The metric test
  runs on WebKit and carries the claim. WebKit also resolves `local("Arial")` at weight
  600 to the Bold instance: the label advance is then 2 % wide = a 2.2 px centred move,
  below the 3 px threshold Chromium uses before reporting a shift at all.
- **The credit label at 80 → 89 px** that #26 recorded. On this branch's first view the
  credit is not rendered at either acceptance viewport (the stage card was replaced by the
  binder grid in B2), so it could not be re-measured; the body face covers it by ratio.

## NOT ASSESSED — carried over from #26

- **Font substitution on Linux CI.** Closed by the #127 section above: measured on
  `ubuntu-latest` (faces, widths, CLS) and fixed with the `Ultra Fallback Linux` face
  and fractional advances. The picture-sourced assertion (`imageShifts === 0`) stays
  platform-independent.
- **IONOS compression and cold-cache mobile boot** — unchanged from `perf-baseline.md`;
  this ticket does not touch the host.
- **The 62,248 B PHP derivative as an LCP element** — no v2 surface renders a manifest
  photo yet, so the ticket's "174 KB → 62 KB" cannot be reproduced here; the branch proves
  one request, and the gate holds the shape until B3 supplies the real URL.
