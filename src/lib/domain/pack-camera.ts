/**
 * The solved camera — `pack-opening.md` §5.1 and `motion-sheet.md` §2.
 *
 * The camera is one `translate3d() scale()` on the world plane. It is solved,
 * never tuned: the world point that must land on the stage anchor (50 % / 42 %)
 * is the focused card's **photo-window centre**, and the focus scale falls out
 * of the card width. One geometry batch before the sequence feeds these
 * functions; nothing here reads the DOM.
 */
import { CARD_GEOMETRY } from "../../../design/tokens/card-geometry";
import { CARD_ZONES } from "$lib/domain/card-zones";

export const CAMERA = Object.freeze({
  anchorX: 0.5,
  anchorY: 0.42,
  /** The focused plate fills 74 % of the stage's short edge. */
  fill: 0.74,
  min: 1.25,
  max: 2.4,
});

export interface StageSize {
  readonly width: number;
  readonly height: number;
}

/** `x`/`y` are relative to the world plane's top-left. */
export interface CardRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface CameraFrame {
  readonly tx: number;
  readonly ty: number;
  readonly scale: number;
}

export interface WorldOrigin {
  readonly x: number;
  readonly y: number;
}

/**
 * The photo band as a fraction of the plate's inner height (`CARD_ZONES`).
 *
 * The plate's six bands do not stack directly: `CardFace` distributes the
 * 4.5 % gutters bay as the five 0.9 % row gaps, so the photo band starts one
 * gap below the header. The camera target is the band's centre, therefore
 * `plate + one gap + photo / 2` — not `plate + photo / 2`, which lands 0.9 %
 * of the inner height high and shows up as a rendered offset.
 */
const PLATE_GAP = CARD_ZONES.gutters / 5;
const PHOTO_BAND = (CARD_ZONES.plate + PLATE_GAP + CARD_ZONES.photo / 2) / 100;

/** The face padding in px, derived from the card's width — never a literal. */
function facePadding(cardWidth: number): number {
  return (CARD_GEOMETRY.facePaddingEm * CARD_GEOMETRY.rootCqw * cardWidth) / 100;
}

/** The photo-window centre in card coordinates (origin: the card's top-left). */
export function photoCentreY(card: Pick<CardRect, "width" | "height">): number {
  const pad = facePadding(card.width);
  return pad + PHOTO_BAND * (card.height - 2 * pad);
}

function clamp(min: number, value: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** §5.1: `clamp(1.25, 0.74 * min(stage.w, stage.h) / card.w, 2.40)`. */
export function focusScale(stage: StageSize, cardWidth: number): number {
  const derived = (CAMERA.fill * Math.min(stage.width, stage.height)) / cardWidth;
  return clamp(CAMERA.min, derived, CAMERA.max);
}

export function cameraFrame(
  stage: StageSize,
  card: CardRect,
  scale: number = focusScale(stage, card.width),
  origin: WorldOrigin = { x: 0, y: 0 },
): CameraFrame {
  return {
    tx: CAMERA.anchorX * stage.width - origin.x - scale * (card.x + card.width / 2),
    ty:
      CAMERA.anchorY * stage.height -
      origin.y -
      scale * (card.y + photoCentreY(card)),
    scale,
  };
}

/** The inline custom properties the world plane consumes. */
export function cameraCss(
  frame: CameraFrame,
): Record<"--cam-tx" | "--cam-ty" | "--cam-scale", string> {
  return {
    "--cam-tx": `${frame.tx.toFixed(3)}px`,
    "--cam-ty": `${frame.ty.toFixed(3)}px`,
    "--cam-scale": frame.scale.toFixed(4),
  };
}
