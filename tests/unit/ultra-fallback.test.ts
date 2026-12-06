/**
 * #127 — the Ultra fallback is only metric-matched where Georgia exists.
 *
 * `Ultra Fallback` (#26) is `local("Georgia"), local("Times New Roman")` at
 * `size-adjust: 140.41 %`. On ubuntu-latest neither face resolves (`fc-match
 * Georgia` → DejaVu Serif; `local("Georgia")` fails in Chromium because it does
 * not go through fontconfig aliases), so the face is dropped and the wordmark
 * first paints in the generic serif: 360.98 px wide against Ultra's 558 px at
 * 52 px, and a 59 px line box against 66 px. The swap then moves the centred
 * masthead 146 px — CLS 0.0118 at 1280 × 720, 0.044 in CI at 390 × 844.
 *
 * The gate pins the platform ladder:
 *
 * 1. A Linux face exists, is `local()`-only (zero new bytes) and resolves to the
 *    face Linux actually ships: `local("Liberation Serif")`.
 * 2. It sits after `Ultra Fallback` and before the generic `serif`, so a host
 *    with Georgia still uses Georgia.
 * 3. Its overrides are derived from the same hhea (101 % / 27 %, line gap 0)
 *    against *its own* `size-adjust`. Georgia's 140.41 % cannot serve
 *    Liberation Serif: it is 154.24 % narrower than Ultra (measured advances at
 *    100 px: Ultra 1070.75 / Liberation Serif 694.2), and one `@font-face`
 *    carries one `size-adjust`. A shared face would have to be wrong on one of
 *    the two platforms.
 */
import { describe, expect, it } from "vitest";
import config from "../../panda.config";
import { tokens } from "../../design/tokens/tokens";

const faces = config.globalFontface as unknown as Record<string, Record<string, string>>;
const georgia = faces["Ultra Fallback"];
const linux = faces["Ultra Fallback Linux"];
const print = tokens.fonts.print.value as string;

/** Ultra's hhea at 1000 upem: 1010 / -270, line gap 0 → 101 % / 27 %. */
const ULTRA_ASCENT = 101;
const ULTRA_DESCENT = 27;

describe("Ultra fallback (#26, Linux face #127)", () => {
  it("declares a Linux serif fallback that downloads nothing", () => {
    expect(linux).toBeDefined();
    expect(linux?.src).toBe('local("Liberation Serif")');
    expect(linux?.src).not.toContain("url(");
    expect(linux?.fontDisplay).toBe("swap");
    expect(linux?.fontWeight).toBe("400");
    expect(linux?.lineGapOverride).toBe("0%");
  });

  it("puts the Linux face after Georgia and before the generic serif", () => {
    const stack = print.split(",").map((family) => family.trim());
    expect(stack).toEqual(["\"Ultra\"", "\"Ultra Fallback\"", "\"Ultra Fallback Linux\"", "Georgia", "serif"]);
  });

  it("derives the Linux overrides from Ultra's hhea and Liberation Serif's advance ratio", () => {
    const sizeAdjust = Number.parseFloat(linux?.sizeAdjust ?? "");
    // 1070.75 / 694.2 = 154.24 %; Georgia's 140.41 % is 9.8 % too small and
    // would leave the wordmark 63 px narrower on a Linux first paint.
    expect(sizeAdjust).toBeCloseTo(154.24, 2);
    expect((Number.parseFloat(linux?.ascentOverride ?? "") * sizeAdjust) / 100).toBeCloseTo(ULTRA_ASCENT, 1);
    expect((Number.parseFloat(linux?.descentOverride ?? "") * sizeAdjust) / 100).toBeCloseTo(ULTRA_DESCENT, 1);
  });

  it("keeps the Georgia face and its ratio for hosts that have Georgia", () => {
    expect(georgia?.src).toBe('local("Georgia"), local("Times New Roman")');
    expect(Number.parseFloat(georgia?.sizeAdjust ?? "")).toBeCloseTo(140.41, 2);
    expect(georgia?.ascentOverride).toBe("71.9%");
    expect(georgia?.descentOverride).toBe("19.2%");
  });

  it("resolves the Chivo fallbacks on Linux without changing the metric promise", () => {
    // Chromium's `local()` does not honour fontconfig aliases: `local("Arial")`
    // rejects on ubuntu-latest even though `fc-match Arial` prints Liberation
    // Sans. Listing the face that resolves first removes a failed lookup on
    // Linux and falls through to Arial on Windows/macOS.
    for (const name of ["Chivo Fallback", "Chivo Label Fallback"]) {
      const src = faces[name]?.src ?? "";
      expect(src.startsWith('local("Liberation Sans"), local("Arial")')).toBe(true);
      expect(src).not.toContain("url(");
    }
  });
});
