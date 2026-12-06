# Q1 Vitest Suite Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement ticket #23's browser-free Vitest suite: pack draw, rarity single-source, storage migration, contrast, i18n parity and copy lint, each with a seeded negative that proves the gate can fail.

**Architecture:** The domain layer gains three pure modules — `pack.ts`, `rarity.ts`, `cardview.ts` — so the draw rules and the v1 copy-bug invariant are testable without a DOM. `persistence.svelte.ts` gains the ADR-0003 read/write/migrate/prune contract beside its existing `wipe()`. Tests live at the contractual paths in `docs/test-plan.md` §5.1–5.6 and seed every randomness.

**Tech Stack:** Svelte 5.59.1, Vite 8.3.8, TypeScript 7.0.2 strict, Vitest 5.1.1, Node 26.

**Spec:** `docs/test-plan.md` §5; `docs/architecture.md` (Rarity / Persistence Schema); `docs/adr/ADR-0003-state-persistence.md`; `docs/adr/ADR-0004-manifest-contract.md`; `design/ux/pack-opening.md` §8/§14; `design/copy/copy-deck.md` §0.3–0.4; ticket #23.

## Global Constraints

- Pack size is exactly **4** (or every photo when the catalogue is smaller) — `design/ux/pack-opening.md`, copy deck §0.3.
- No duplicate photo inside one pack; unseen-first; every photo once per lap; lap flag edge-triggered.
- Rarity is derived from the photo id (`fnv1a(id#rarity) % 100`; rare ≥ 64, holo ≥ 88) or a valid `rarityOverride`; it is never copied into a pack slot. FNV-1a replaces v1's djb2 and therefore changes some tiers — recorded in ADR-0004 A-2.
- Promotion is a pack-scoped `promoted: true` boolean; at most one per pack; only when every drawn card is intrinsically common; presentation rarity is holo.
- Reveal order is ascending presented rarity with the holo/rare climax in slot 3 or 4, never slot 1; ties resolve by the injected rng.
- Every random draw takes an injected `rng` — no unseeded randomness, no wall clock.
- Storage keys are `lucky-elsa.{lang,sound,seen}.v2`; v1 bare values migrate only after the v2 write succeeds; higher envelope versions are never overwritten.
- Tests are deterministic, deep-freeze fixtures, and never touch real `localStorage` or `photos/`.
- Run `npm run lint` and `npm run check:ts` before every commit.

## Review Focus

- A pack that silently repeats a photo when the catalogue is smaller than four.
- A promotion that leaks into the binder (the v1 copy bug), or survives `packs.clear()`.
- A lap boundary announced twice, or a lap counter that resets.
- A migration that deletes v1 before a failed v2 write, losing the collection.
- A forward `v:3` envelope overwritten by the v2 writer.
- Copy that promises an interaction absent from the matrix, carries water vocabulary, or resolves a placeholder differently per language.

---

## Task 1: Seeded random source and pack draw

**Files:**
- Create: `tests/unit/support/rng.ts`
- Create: `tests/unit/pack.draw.test.ts`
- Create: `src/lib/domain/pack.ts`

**Interfaces:**
- Consumes: `intrinsicRarity` / `presentedRarity` from `$lib/domain/rarity` (Task 2).
- Produces:
  ```ts
  export const PACK_SIZE = 4;
  export interface PackSlot { readonly photoId: string; readonly promoted: boolean }
  export interface DrawResult {
    readonly slots: readonly PackSlot[];
    readonly lap: number;
    readonly lapComplete: boolean;
    /** Index into `slots` of the promoted card, or null. */
    readonly promotionSlot: number | null;
  }
  export function drawPack(
    photos: readonly { readonly id: string; readonly rarityOverride?: string | null }[],
    seenIds: Iterable<string>,
    options?: { readonly rng?: () => number; readonly lap?: number },
  ): DrawResult;
  ```

- [ ] **Step 1: Write `tests/unit/support/rng.ts`** with `mulberry32(seed: number): () => number` (returns floats in `[0, 1)`) and a `seededFixture(seed, count)` helper that returns frozen photos `elsa-01…`.
- [ ] **Step 2: Write the failing pack-draw tests** covering U-PACK-01…14: size `min(4, n)` for 0, 1, 2, 3, 4, 5 and 500; 10,000 seeded draws without duplicate ids; every id in the manifest; unseen-first; two-unseen fill; seen-set not mutated; 40-pack full-permutation laps; lap boundary exactly at the last unseen with the next draw on lap N+1; edge-triggered flag; `[]` for empty; determinism for one seed; different orders across 100 seeds; 500 photos × 200 draws under 250 ms.
- [ ] **Step 3: Run `npx vitest run tests/unit/pack.draw.test.ts`** — expected FAIL: cannot resolve `$lib/domain/pack`.
- [ ] **Step 4: Implement `src/lib/domain/pack.ts`** with partial Fisher–Yates sampling, unseen-first fill, lap derivation from the filtered seen count, and promotion/order delegated to Task 2's rarity functions. No input mutation; dedupe ids keeping the first.
- [ ] **Step 5: Run the pack tests** — expect PASS.
- [ ] **Step 6: Commit** `test(#23): pack draw invariants`.

## Task 2: Rarity single source and card views

**Files:**
- Modify: `src/lib/domain/rarity.ts`
- Create: `src/lib/domain/cardview.ts`
- Create: `tests/unit/rarity.test.ts`
- Create: `tests/unit/pack.promotion.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const RARE_THRESHOLD: 64;
  export const HOLO_THRESHOLD: 88;
  export function fnv1a(input: string): number;
  export function rarityFromRoll(roll: number): RarityTier;
  export function intrinsicRarity(photo: { readonly id: string; readonly rarityOverride?: string | null }): RarityTier;
  export function presentedRarity(photo: { readonly id: string; readonly rarityOverride?: string | null }, slot: { readonly promoted: boolean } | null): RarityTier;

  export function binderCardView(photo: RaritySource): { readonly photoId: string; readonly rarity: RarityTier };
  export function packCardView(slot: PackSlot, index: number, photos: readonly RaritySource[]): { readonly photoId: string; readonly index: number; readonly rarity: RarityTier } | null;
  ```
- Consumes: `PackSlot` from `$lib/domain/pack`.

- [ ] **Step 1: Write the failing rarity tests** covering U-RAR-01…17's named cases: pure id+override; 10,000 calls and a module reload agree; roll 63/64/87/88/99; overrides for all three tiers; invalid/empty/null override falls back; presented cases; defensive rare promotion; the binder invariant over every pack draw; no promotion survives `packs.clear()` (binder view ignores slots); frozen record; unchanged photo snapshot after 1,000 draws; slot keys exactly `photoId`/`promoted`; `packCardView` resolves by id; every tier reachable.
- [ ] **Step 2: Write the failing promotion/reveal tests** covering U-PROMO-01…10: exactly one promotion when all common; none when a rare/holo is present; never >1; intrinsic unchanged; one-card common promotes; 10,000-draw uniform promotion across the drawn cards; `promotionSlot` indexes the settled pack; ascending presented-rarity order with the climax in slot 3/4 and never slot 1; two non-commons with the higher last; deterministic tie; permutation preserved.
- [ ] **Step 3: Run both files** — expected FAIL: `intrinsicRarity` is not exported.
- [ ] **Step 4: Implement rarity and card views.**
- [ ] **Step 5: Run the two files plus `pack.draw.test.ts`** — expect PASS.
- [ ] **Step 6: Commit** `feat(#23): rarity single source and pack ordering`.

## Task 3: Storage migration and pruning

**Files:**
- Modify: `src/lib/io/persistence.svelte.ts`
- Modify: `tests/unit/persistence.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type StorageKey = "lang" | "sound" | "seen";
  export const STORAGE_KEYS: Readonly<Record<StorageKey, string>>;
  export const LEGACY_STORAGE_KEYS: Readonly<Record<StorageKey, string>>;
  read<T>(key: StorageKey, parse: (raw: unknown) => T | null): T | null;
  write(key: StorageKey, value: unknown): void;
  migrate(): void;
  pruneSeen(manifestIds: Iterable<string>): number;
  ```
- Consumes: the existing `StorageLike` fake and `wipe()`.

- [ ] **Step 1: Extend `tests/unit/persistence.test.ts`** with failing cases U-PST-01…12: v2 envelope shape; v1 lenient mapping; v2-write-failure keeps v1; idempotent byte-identical storage; corrupt/wrong-type defaults; invalid `seen` entries dropped; `v:3` untouched; unknown keys excluded from reads but cleared by wipe; non-prefixed keys untouched; `pruneSeen` removes absent ids, keeps present ids, clears on an empty manifest, does not resurrect; 500-id round-trip; key register snapshot; unavailable/quota degradation.
- [ ] **Step 2: Run `npx vitest run tests/unit/persistence.test.ts`** — expected FAIL: `read`/`write`/`migrate` are missing.
- [ ] **Step 3: Implement the ADR-0003 contract** in `persistence.svelte.ts`, keeping `wipe()` and `available` semantics. `write` catches storage errors and marks the session unavailable; `migrate` writes then deletes; `pruneSeen` writes only when something was removed; higher envelope versions short-circuit reads and writes.
- [ ] **Step 4: Run the persistence tests** — expect PASS.
- [ ] **Step 5: Commit** `feat(#23): persistence migration and pruning`.

## Task 4: Contrast, i18n parity and copy lint

**Files:**
- Modify: `tests/unit/contrast.test.ts`
- Create: `tests/unit/i18n.test.ts`
- Create: `tests/unit/copy-lint.test.ts`

**Interfaces:**
- Consumes: `DICTIONARIES`, `LOCALES`, `contrastPairs`, `contrastExemptions`.
- Produces (test-local, exported for the seeded control): `auditCopy(dictionary, options): CopyFinding[]` with a `forbiddenInteractions` list and an `allowedShortcuts` list.

- [ ] **Step 1: Add failing contrast cases** U-CON-02/03/04/05/13: every text role ≥ 4.5; every large-text/UI/border role ≥ 3; no duplicate pair ids; no hex/rgb literal in `src/**` outside `design/tokens/` (comments excluded).
- [ ] **Step 2: Write failing i18n parity tests** U-I18N-01…08, 13, 15, 17: recursive key parity; no empty values; placeholder sets equal per key; `format` substitutes and leaves an unknown placeholder raw (documented behavior); every state key exists; brand identical; no water vocabulary; at most one `!`, none in error/destructive/a11y keys; no retired names.
- [ ] **Step 3: Write failing copy-lint tests** U-I18N-09/10/14: every interaction verb in the dictionary maps to a term present in `design/ux/interaction-patterns.md`; the audit rejects a seeded "Drücke R, um von vorn zu beginnen" string; the reset canon rows still match the deck (delegates to the existing `i18n-reset.test.ts` shape).
- [ ] **Step 4: Run the three files** — expected FAIL for the new assertions.
- [ ] **Step 5: Fix only in-scope product copy or test helpers**; do not weaken an assertion to make it pass. Record any out-of-scope finding as an issue.
- [ ] **Step 6: Run `npx vitest run tests/unit/contrast.test.ts tests/unit/i18n.test.ts tests/unit/copy-lint.test.ts`** — expect PASS.
- [ ] **Step 7: Commit** `test(#23): contrast, i18n parity and copy lint`.

## Task 5: Branch gates

- [ ] **Step 1:** `npm run test:unit` — full unit project with coverage.
- [ ] **Step 2:** `npm run lint`.
- [ ] **Step 3:** `npm run check:ts` and `npm run check`.
- [ ] **Step 4:** If a pre-existing failure is unrelated to this branch, name it in the PR and file/confirm a ticket; never mark it green.
- [ ] **Step 5: Commit and push**, open PR `Closes #23`, request `cs-qa-automation-lead`.
