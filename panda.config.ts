import { defineConfig } from "@pandacss/dev";
import { cardCssVars, motionCssVars, rarityRecipe, tokens } from "./design/tokens/tokens";

export default defineConfig({
  // Presets stay explicit: base gives the utility conditions, panda gives the
  // default token scales. Our theme layer extends, never silently replaces them.
  presets: ["@pandacss/preset-base", "@pandacss/preset-panda"],
  preflight: true,

  include: ["./src/**/*.{ts,svelte}"],
  exclude: ["./legacy/**", "./node_modules/**", "./dist/**", "./styled-system/**"],

  outdir: "styled-system",

  /**
   * `--elsa-*` is the published token namespace (ADR-0002). Panda prefixes
   * both the custom properties and the generated artifact classes.
   */
  prefix: "elsa",
  cssVarRoot: ":root",

  layers: {
    reset: "reset",
    base: "base",
    tokens: "tokens",
    recipes: "recipes",
    utilities: "utilities",
  },

  theme: {
    tokens,
    recipes: {
      rarity: rarityRecipe,
    },
  },

  globalFontface: {
    Chivo: {
      src: 'url("/fonts/chivo-latin.woff2") format("woff2")',
      fontStyle: "normal",
      fontWeight: "400 700",
      fontDisplay: "swap",
    },
    Ultra: {
      src: 'url("/fonts/ultra-latin.woff2") format("woff2")',
      fontStyle: "normal",
      fontWeight: "400",
      fontDisplay: "swap",
    },
    /**
     * The metric-matched interim face for Ultra (#26). `swap` is the art-bible
     * rule, so the wordmark changes face after first paint; without a face whose
     * width and vertical metrics already match Ultra, that swap moves the block
     * (measured CLS 0.0075-0.0080). Ratios come from measured advances at
     * 100 px: Ultra 1070.75 / Georgia 762.60 = 140.41 %, ascent 101 %, descent
     * 27 %, no line gap. A local serif is the fallback of the fallback.
     */
    "Ultra Fallback": {
      src: 'local("Georgia"), local("Times New Roman")',
      fontStyle: "normal",
      fontWeight: "400",
      fontDisplay: "swap",
      sizeAdjust: "140.41%",
      ascentOverride: "71.9%",
      descentOverride: "19.2%",
      lineGapOverride: "0%",
    },
    /**
     * The same interim face for hosts without Georgia (#127). `local()` does not
     * go through fontconfig aliases: on ubuntu-latest `local("Georgia")` and
     * `local("Times New Roman")` both reject even though `fc-match Georgia`
     * prints DejaVu Serif, so `Ultra Fallback` was dropped and the wordmark
     * first painted 361 px wide against Ultra's 558 px (CLS 0.044 in CI).
     * Liberation Serif is the face Linux ships; it is 154.24 % narrower than
     * Ultra at 100 px (1070.75 / 694.2), and one @font-face carries one
     * `size-adjust`, so it needs its own declaration rather than a third
     * `local()` in the Georgia face. 101 % / 27 % of the adjusted em, as above.
     */
    "Ultra Fallback Linux": {
      src: 'local("Liberation Serif")',
      fontStyle: "normal",
      fontWeight: "400",
      fontDisplay: "swap",
      sizeAdjust: "154.24%",
      ascentOverride: "65.48%",
      descentOverride: "17.5%",
      lineGapOverride: "0%",
    },
    /**
     * The metric-matched interim face for Chivo (#81). `swap` is the art-bible
     * rule, so body text changes face after first paint; without a face whose
     * advances and vertical metrics already match Chivo, that swap moves the
     * tagline and the eyebrow 1 px (measured CLS 0.000565 at 390 x 844 DPR 2).
     * Advance ratio from measured widths at 100 px: Chivo 3268.149 / Arial
     * 3095.654 = 105.57 %. Chivo's hhea is 940 / -250 at 1000 upem with no line
     * gap (94 % / 25 %); the overrides are relative to the adjusted em, so both
     * are divided by 1.0557. Arial is metric-compatible with Liberation Sans,
     * which is what the same `local()` resolves to on Linux. The Linux face is
     * listed first because Chromium's `local()` rejects the alias `Arial` on
     * Linux (measured #127); Windows/macOS fall through to Arial in one lookup.
     */
    "Chivo Fallback": {
      src: 'local("Liberation Sans"), local("Arial")',
      fontStyle: "normal",
      fontWeight: "400 700",
      fontDisplay: "swap",
      sizeAdjust: "105.57%",
      ascentOverride: "89.04%",
      descentOverride: "23.68%",
      lineGapOverride: "0%",
    },
    /**
     * The interim face for tracked uppercase labels (#81). A single size-adjust
     * cannot serve both cases: Chivo's sentence copy is 5.6 % wider than Arial's,
     * its uppercase 3.3 % narrower, and the eyebrow is centred — the centred line
     * moves by half the advance change (measured 7.95 px with `Chivo Fallback`
     * alone, CLS 0.000121). This face matches the rendered eyebrow (11 px, 600,
     * 0.14 em tracking): Chivo 212.97 / Arial 220.15 = 96.72 %. Same hhea
     * division as the body face.
     */
    "Chivo Label Fallback": {
      src: 'local("Liberation Sans"), local("Arial")',
      fontStyle: "normal",
      fontWeight: "400 700",
      fontDisplay: "swap",
      sizeAdjust: "96.72%",
      ascentOverride: "97.19%",
      descentOverride: "25.85%",
      lineGapOverride: "0%",
    },
  },

  globalCss: {
    ":root": {
      ...motionCssVars,
      // The card's one root em scale (#89): published here, beside the motion
      // names, because it is a scale rather than four Panda token groups.
      ...cardCssVars,
    },
  },

  /**
   * All tier variants are safelisted: a rarity must render correctly even when
   * only one card is on screen, and the static artifact is the delivery form.
   * The token gate (`contrastPairs`) is the only place usage is declared.
   */
  staticCss: {
    recipes: {
      rarity: [{ rarity: ["common", "rare", "holo"] }],
    },
  },
});
