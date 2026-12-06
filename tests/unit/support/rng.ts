/**
 * Deterministic test randomness (test-plan §2.2, rule 2).
 *
 * Every draw test injects `mulberry32`; a failure can be replayed from the seed
 * printed in the assertion message. No test calls `Math.random`.
 */

export interface FixturePhoto {
  readonly id: string;
  readonly rarityOverride?: string | null;
}

/** Mulberry32 — 32-bit seeded PRNG returning floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Frozen fixture photos with stable ids: `elsa-01`, `elsa-02`, … */
export function photoFixture(
  count: number,
  override: (index: number) => string | null = () => null,
): readonly FixturePhoto[] {
  return Object.freeze(
    Array.from({ length: count }, (_, index) =>
      Object.freeze({
        id: `elsa-${String(index + 1).padStart(2, "0")}`,
        rarityOverride: override(index),
      }),
    ),
  );
}

/** The first `count` ids of a fixture, as a seen-set. */
export function seenFirst(photos: readonly FixturePhoto[], count: number): ReadonlySet<string> {
  return new Set(photos.slice(0, count).map((photo) => photo.id));
}
