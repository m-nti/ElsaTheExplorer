/**
 * The two card-scale values the camera shares with the token sheet (#15).
 *
 * The face padding is `0.588em` against the card's `4cqw` em root, so in px it
 * is proportional to the card's **width** — 8 px at the 340 px reference,
 * 3.38688 px at 144 px. The camera needs the same two numbers to solve the
 * photo-window centre; keeping them here means the token sheet and the camera
 * cannot drift, and the emitted CSS strings stay exactly `"0.588em"` / `"4cqw"`.
 */
export const CARD_GEOMETRY = Object.freeze({
  /** `cardScale["space-2"]`'s em value; the card face's padding. */
  facePaddingEm: 0.588,
  /** `sizes["card-root"]`'s container query width, in `cqw`. */
  rootCqw: 4,
});
