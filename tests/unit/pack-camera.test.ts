import { expect, it } from "vitest";
import { CAMERA, cameraCss, cameraFrame, focusScale, photoCentreY } from "$lib/domain/pack-camera";

/** The 144 px card of the 2 × 2 at a 390 × 420 stage (§5.1). */
const CARD = { x: 12, y: 8, width: 144, height: 144 / 0.7 };
const STAGE = { width: 390, height: 420 };

it("puts the photo-window centre on 50% / 42% at the mobile focus scale", () => {
  // Independent arithmetic from the rendered geometry: the face padding is
  // 0.588em against the 4cqw root, so it is 3.38688 px at 144 px — not 8 px —
  // the plate's inner height excludes both paddings, and the photo band starts
  // one 0.9 % gutter below the header.
  const pad = 0.588 * 4 * 0.01 * 144;
  const inner = CARD.height - 2 * pad;
  expect(pad).toBeCloseTo(3.38688, 5);
  expect(pad + (0.155 + 0.009 + 0.2075) * inner).toBeCloseTo(77.29329, 4);
  expect(photoCentreY(CARD)).toBeCloseTo(77.29329, 4);
  expect(photoCentreY({ width: 340, height: 340 / 0.7 })).toBeCloseTo(182.49803, 4);

  const frame = cameraFrame(STAGE, CARD);
  expect(frame.scale).toBeCloseTo(2.00417, 4);
  expect(frame.tx + frame.scale * (CARD.x + CARD.width / 2)).toBeCloseTo(195, 5);
  // 77.29329 is the literal pinned above, not a second call to photoCentreY.
  expect(frame.ty + frame.scale * (CARD.y + 77.29329)).toBeCloseTo(176.4, 3);
  // A centred world plane (the tall-phone 2 × 2) offsets the transform origin.
  const shifted = cameraFrame(STAGE, CARD, frame.scale, { x: 20, y: 10 });
  expect(shifted.tx + 20 + shifted.scale * (CARD.x + CARD.width / 2)).toBeCloseTo(195, 5);
  expect(shifted.ty + 10 + shifted.scale * (CARD.y + 77.29329)).toBeCloseTo(176.4, 3);
  expect(cameraCss(frame)["--cam-scale"]).toBe(frame.scale.toFixed(4));
});

it("derives the row scale and clamps at both ends", () => {
  expect(focusScale({ width: 1100, height: 420 }, 239)).toBeCloseTo(1.3004, 3);
  expect(focusScale({ width: 100, height: 100 }, 10)).toBe(CAMERA.max);
  expect(focusScale({ width: 2000, height: 1000 }, 2000)).toBe(CAMERA.min);
});
