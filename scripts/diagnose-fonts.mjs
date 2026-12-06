#!/usr/bin/env node
/**
 * TEMPORARY diagnostics for #127 — delete with the workflow.
 *
 * Measures on the CI platform what the Windows host cannot: which faces
 * `local()` actually resolves to, what the shipped fallback descriptors make of
 * them, how the advance ratio behaves across font sizes, and (against a running
 * preview) which face each element paints in and which node each layout shift
 * moved.
 *
 * Usage: node scripts/diagnose-fonts.mjs [url]
 */
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const url = process.argv[2] ?? "";
const copy = "Die Sammlung ist das Produkt. Elsa ist der Sammlungsmechanismus.";
const eyebrow = "Sammelwerk · Erste Auflage";

const chivo = readFileSync("public/fonts/chivo-latin.woff2").toString("base64");
const ultra = readFileSync("public/fonts/ultra-latin.woff2").toString("base64");

/** The descriptors from panda.config.ts, verbatim. */
const FACES = [
  ["Chivo", `url(data:font/woff2;base64,${chivo}) format("woff2")`, { weight: "400 700" }],
  ["Ultra", `url(data:font/woff2;base64,${ultra}) format("woff2")`, { weight: "400" }],
  [
    "Chivo Fallback",
    'local("Arial"), local("Liberation Sans")',
    { weight: "400 700", sizeAdjust: "105.57%", ascentOverride: "89.04%", descentOverride: "23.68%", lineGapOverride: "0%" },
  ],
  [
    "Chivo Label Fallback",
    'local("Arial"), local("Liberation Sans")',
    { weight: "400 700", sizeAdjust: "96.72%", ascentOverride: "97.19%", descentOverride: "25.85%", lineGapOverride: "0%" },
  ],
  [
    "Ultra Fallback",
    'local("Georgia"), local("Times New Roman")',
    { weight: "400", sizeAdjust: "140.41%", ascentOverride: "71.9%", descentOverride: "19.2%", lineGapOverride: "0%" },
  ],
  [
    "Ultra Fallback Linux",
    'local("Liberation Serif")',
    { weight: "400", sizeAdjust: "154.24%", ascentOverride: "65.48%", descentOverride: "17.5%", lineGapOverride: "0%" },
  ],
  ["Liberation Sans raw (100 %)", 'local("Liberation Sans")', { weight: "400" }],
  ["Liberation Serif raw (100 %)", 'local("Liberation Serif")', { weight: "400" }],
  ["Arial raw (100 %)", 'local("Arial")', { weight: "400" }],
];

const css = FACES.map(([family, src, d]) => {
  return (
    `@font-face{font-family:"${family}";src:${src};font-style:normal;font-display:block;` +
    `font-weight:${d.weight ?? "400"};` +
    (d.sizeAdjust ? `size-adjust:${d.sizeAdjust};` : "") +
    (d.ascentOverride ? `ascent-override:${d.ascentOverride};` : "") +
    (d.descentOverride ? `descent-override:${d.descentOverride};` : "") +
    (d.lineGapOverride ? `line-gap-override:${d.lineGapOverride};` : "") +
    "}"
  );
}).join("");

async function probePage(browser, label) {
  const page = await browser.newPage();
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>${css}</style><body style="margin:0"></body>`);

  const report = await page.evaluate(
    async ({ copy, eyebrow }) => {
      const localFamilies = [
        "Arial",
        "Liberation Sans",
        "Arimo",
        "Helvetica",
        "DejaVu Sans",
        "Noto Sans",
        "Ubuntu",
        "Liberation Serif",
        "DejaVu Serif",
        "Georgia",
        "Times New Roman",
      ];
      const resolved = {};
      for (const family of localFamilies) {
        const face = new FontFace(`probe-${family.replace(/\W+/g, "-")}`, `local("${family}")`);
        try {
          await face.load();
          document.fonts.add(face);
          resolved[family] = true;
        } catch {
          resolved[family] = false;
        }
      }

      const settle = async (spec) => {
        try {
          const faces = await document.fonts.load(spec);
          return faces.map((face) => `${face.family}/${face.status}`).join(",") || "no face";
        } catch (error) {
          return `rejected: ${String(error)}`;
        }
      };
      const loaded = {
        chivo: await settle('400 13px "Chivo"'),
        bodyFallback: await settle('400 13px "Chivo Fallback"'),
        labelFallback: await settle('600 11px "Chivo Label Fallback"'),
        ultra: await settle('400 52px "Ultra"'),
        ultraFallback: await settle('400 52px "Ultra Fallback"'),
        ultraFallbackLinux: await settle('400 52px "Ultra Fallback Linux"'),
      };
      await document.fonts.ready;

      const width = (family, weight, size, text, letterSpacing = "normal", transform = "none") => {
        const host = document.createElement("div");
        host.style.cssText =
          `position:absolute;left:-10000px;top:0;font-family:${family};font-weight:${weight};` +
          `font-size:${size}px;letter-spacing:${letterSpacing};text-transform:${transform};` +
          `line-height:normal;white-space:nowrap`;
        host.textContent = text;
        document.body.appendChild(host);
        const box = host.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(host);
        const measured = range.getBoundingClientRect().width;
        const marker = document.createElement("span");
        marker.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline";
        host.appendChild(marker);
        const baseline = marker.getBoundingClientRect().bottom - box.top;
        host.remove();
        return { lineBox: box.height, baseline, width: measured };
      };

      const sizes = [11, 13, 16, 26, 130];
      const bodyBySize = sizes.map((size) => ({
        size,
        chivo: width('"Chivo"', 400, size, copy).width,
        fallback: width('"Chivo Fallback", sans-serif', 400, size, copy).width,
        liberation: width('"Liberation Sans raw (100 %)", sans-serif', 400, size, copy).width,
      }));

      return {
        localResolved: resolved,
        loaded,
        fontChecks: {
          chivoBody: document.fonts.check('400 13px "Chivo"'),
          fallbackBody: document.fonts.check('400 13px "Chivo Fallback"'),
          fallbackLabel: document.fonts.check('600 11px "Chivo Label Fallback"'),
          ultra: document.fonts.check('400 52px "Ultra"'),
          ultraFallback: document.fonts.check('400 52px "Ultra Fallback"'),
        },
        body13: {
          chivo: width('"Chivo"', 400, 13, copy),
          fallback: width('"Chivo Fallback", sans-serif', 400, 13, copy),
          generic: width("sans-serif", 400, 13, copy),
        },
        label11: {
          chivo: width('"Chivo"', 600, 11, eyebrow, "0.14em", "uppercase"),
          fallback: width('"Chivo Label Fallback", sans-serif', 600, 11, eyebrow, "0.14em", "uppercase"),
        },
        bodyBySize,
        wordmark52: {
          ultra: width('"Ultra"', 400, 52, "Elsa the Explorer"),
          georgiaFallback: width('"Ultra Fallback", Georgia, serif', 400, 52, "Elsa the Explorer"),
          linuxFallback: width('"Ultra Fallback Linux", serif', 400, 52, "Elsa the Explorer"),
          linuxChain: width('"Ultra Fallback", "Ultra Fallback Linux", Georgia, serif', 400, 52, "Elsa the Explorer"),
          generic: width("serif", 400, 52, "Elsa the Explorer"),
        },
      };
    },
    { copy, eyebrow },
  );

  console.log(`=== FACE PROBE (${label}) ===`);
  console.log(JSON.stringify(report, null, 2));
  await page.close();
}

const plain = await chromium.launch();
await probePage(plain, "default renderer");

const unhinted = await chromium.launch({ args: ["--font-render-hinting=none"] });
await probePage(unhinted, "--font-render-hinting=none");

if (url) {
  for (const [label, browser] of [
    ["default renderer", plain],
    ["--font-render-hinting=none", unhinted],
  ]) {
    for (const [width, height, dpr] of [
      [390, 844, 2],
      [1280, 720, 1],
    ]) {
      const live = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dpr });
      await live.addInitScript(() => {
        window.__shifts = [];
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (entry.hadRecentInput) continue;
            window.__shifts.push({
              value: entry.value,
              startTime: entry.startTime,
              sources: (entry.sources ?? []).map((source) => ({
                node: source.node
                  ? `${source.node.nodeName}${source.node.className ? `.${String(source.node.className).split(" ")[0]}` : ""}`
                  : "#text",
                previousRect: source.previousRect,
                currentRect: source.currentRect,
              })),
            });
          }
        }).observe({ type: "layout-shift", buffered: true });
      });
      await live.goto(url, { waitUntil: "load" });
      await live.evaluate(async () => {
        await document.fonts.ready;
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      });
      await live.waitForTimeout(500);

      const shifts = await live.evaluate(() => window.__shifts);
      const total = shifts.reduce((sum, shift) => sum + shift.value, 0);
      console.log(`=== LIVE LAYOUT SHIFTS (${width}x${height}@${dpr}, ${label}) CLS=${total} ===`);
      console.log(JSON.stringify(shifts, null, 2));

      const client = await live.context().newCDPSession(live);
      await client.send("DOM.enable");
      await client.send("CSS.enable");
      const { root } = await client.send("DOM.getDocument");
      const platforms = {};
      for (const selector of [".eyebrow", ".wordmark", ".tagline"]) {
        const { nodeId } = await client.send("DOM.querySelector", { nodeId: root.nodeId, selector });
        if (!nodeId) {
          platforms[selector] = "not found";
          continue;
        }
        const { fonts } = await client.send("CSS.getPlatformFontsForNode", { nodeId });
        platforms[selector] = fonts;
      }
      console.log(`=== PLATFORM FONTS (${width}x${height}, ${label}) ===`);
      console.log(JSON.stringify(platforms, null, 2));
      await live.close();
    }
  }
}

await plain.close();
await unhinted.close();
