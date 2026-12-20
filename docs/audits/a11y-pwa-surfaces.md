# Accessibility audit — PWA surfaces (Standard tier)

> **Date:** 2026-12-06
> **Tier:** Standard (WCAG 2.2 AA), `design/accessibility-requirements.md`
> **Scope:** the three `PwaStatus` rows (offline badge, update offer, install
> offer), the iOS instruction sheet, and the reset dialog's cache action.
> **Evidence:** `tests/e2e/pwa/a11y.spec.ts` in the `pwa` Playwright project.

This is not a conformance claim. It records what was measured on the rendered
surfaces, and names what was not.

## Measured rows

| Row | Surface | Assertion | Result |
| --- | --- | --- | --- |
| E-AXE-11 | Install row, visit 2 | axe (`wcag2a wcag2aa wcag21a wcag21aa wcag22aa`): 0 critical, 0 serious, 0 moderate; install CTA and dismiss are ≥ 44 × 44 CSS px; focus ring ≥ 2 px, offset ≥ 2 px, contrast ≥ 3:1 | PASS |
| E-AXE-12 | Update row, build B waiting | axe clean; `update.ready` announced once through the one `role="status"` region; both controls ≥ 44 px high | PASS |
| E-AXE-13 | Offline badge (warm) | axe clean; the badge is a text label plus a dated line, never colour alone | PASS |
| — | iOS sheet | opens only from the install row's gesture; `Escape` closes it, retires the row, and focus returns to the stable install row | PASS |
| — | Reduced motion | `prefers-reduced-motion: reduce` leaves no `animation`, `transition` or running `getAnimations()` entry on any `[data-pwa-row]` | PASS |
| — | Row insertion | three rows are mounted empty at first paint; the install row's insertion adds **0** layout-shift value attributable to the row (E-PWA-07) | PASS |

## Commands

```sh
ELSA_E2E_PORT=4345 ELSA_PWA_PORT=4346 npx playwright test --project=pwa tests/e2e/pwa/a11y.spec.ts
```

5 tests green on Chromium (the `pwa` project is Chromium-only; WebKit's PWA
contribution is the recorded installability reason in E-PWA-11).

## QA seam used by E-AXE-13

`?pwa=offline` (and `?pwa=offline-stale`) seeds `pwa.offline`, exactly as
`?slice=1` and `?binder=fixture` seed their QA surfaces. It is a test seam for
the surface the manifest loader will write in the offline-copy slice; it does
not change product behaviour without the query.

## NOT ASSESSED

| Item | Why |
| --- | --- |
| Screen-reader pass (NVDA, VoiceOver) on the three rows | Needs a real assistive-technology session; a DOM/axe pass is not one |
| Forced-colors mode | Not exercised by this suite; the component uses tokens with explicit colours |
| iOS assistive technology (VoiceOver on Safari) | Needs a device; the sheet's focus behaviour is covered only in Chromium with an iOS user agent |
| EN rows in a rendered context | Both languages ship and the dictionary test pins parity; the axe rows run in `de-DE` only |
| ESC/backdrop on the cache action's armed state | The reset dialog's native close path is covered by the existing reset suite; the armed state is dismissed by its own cancel control |
