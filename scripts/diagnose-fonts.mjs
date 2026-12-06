#!/usr/bin/env node
/**
 * TEMPORARY diagnostics for #127 — delete with the workflow.
 *
 * Measures on the CI platform what the Windows host cannot: which faces
 * `local()` actually resolves to, what the shipped fallback descriptors make of
 * them, and (against a running preview) which face each element paints in and
 * which node each layout shift moved.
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
];

const browser = await chromium.launch();
const page = await browser.newPage();
const css = FACES.map(([family, src, d]) => {
  const descriptor =
    `@font-face{font-family:"${family}";src:${src};font-style:normal;font-display:block;` +
    `font-weight:${d.weight ?? "400"};` +
    (d.sizeAdjust ? `size-adjust:${d.sizeAdjust};` : "") +
    (d.ascentOverride ? `ascent-override:${d.ascentOverride};` : "") +
    (d.descentOverride ? `descent-override:${d.descentOverride};` : "") +
    (d.lineGapOverride ? `line-gap-override:${d.lineGapOverride};` : "") +
    "}";
  return descriptor;
}).join("");

await page.setContent(
  `<!doctype html><meta charset="utf-8"><style>${css}</style><body style="margin:0"></body>`,
);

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
        resolved[family] = { ok: true };
      } catch (error) {
        resolved[family] = { ok: false, error: String(error) };
      }
    }

    /** load() rejects when a matching FontFace is in the error state; that *is* the measurement. */
    const settle = async (spec) => {
      try {
        const faces = await document.fonts.load(spec);
        return faces.map((face) => `${face.family}/${face.status}`);
      } catch (error) {
        return `rejected: ${String(error)}`;
      }
    };

    const loaded = {
      chivoBody: await settle('400 13px "Chivo"'),
      chivoLabel: await settle('600 11px "Chivo"'),
      ultra: await settle('400 52px "Ultra"'),
      bodyFallback: await settle('400 13px "Chivo Fallback"'),
      labelFallback: await settle('600 11px "Chivo Label Fallback"'),
      ultraFallback: await settle('400 52px "Ultra Fallback"'),
    };
    await document.fonts.ready;

    const probe = (family, weight, size, text, letterSpacing = "normal", transform = "none") => {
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
      const width = range.getBoundingClientRect().width;
      const marker = document.createElement("span");
      marker.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline";
      host.appendChild(marker);
      const baseline = marker.getBoundingClientRect().bottom - box.top;
      host.remove();
      return { lineBox: box.height, baseline, width };
    };

    const clicks = await Promise.all([
      document.fonts.load('400 13px "Chivo"').catch(() => []),
      document.fonts.load('400 13px "Chivo Fallback"').catch(() => []),
      document.fonts.load('600 11px "Chivo Label Fallback"').catch(() => []),
      document.fonts.load('400 52px "Ultra Fallback"').catch(() => []),
    ]);
    const clickStatus = clicks.map((faces) => faces.map((face) => `${face.family}/${face.status}`));

    return {
      userAgent: navigator.userAgent,
      localResolved: resolved,
      facesLoaded: loaded,
      clickStatus,
      fontChecks: {
        chivoBody: document.fonts.check('400 13px "Chivo"'),
        fallbackBody: document.fonts.check('400 13px "Chivo Fallback"'),
        fallbackLabel: document.fonts.check('600 11px "Chivo Label Fallback"'),
        ultra: document.fonts.check('400 52px "Ultra"'),
        ultraFallback: document.fonts.check('400 52px "Ultra Fallback"'),
        genericSans: document.fonts.check("400 13px sans-serif"),
      },
      body: {
        chivo: probe('"Chivo"', 400, 13, copy),
        fallback: probe('"Chivo Fallback", sans-serif', 400, 13, copy),
        generic: probe("sans-serif", 400, 13, copy),
      },
      label: {
        chivo: probe('"Chivo"', 600, 11, eyebrow, "0.14em", "uppercase"),
        fallback: probe('"Chivo Label Fallback", sans-serif', 600, 11, eyebrow, "0.14em", "uppercase"),
        generic: probe("sans-serif", 600, 11, eyebrow, "0.14em", "uppercase"),
      },
      wordmark: {
        chivoFallbackStack: probe('"Ultra", "Ultra Fallback", Georgia, serif', 400, 52, "Elsa the Explorer"),
        ultra: probe('"Ultra"', 400, 52, "Elsa the Explorer"),
        fallback: probe('"Ultra Fallback", serif', 400, 52, "Elsa the Explorer"),
        generic: probe("serif", 400, 52, "Elsa the Explorer"),
      },
    };
  },
  { copy, eyebrow },
);

console.log("=== FACE PROBE ===");
console.log(JSON.stringify(report, null, 2));

if (url) {
  const live = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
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
  console.log("=== LIVE LAYOUT SHIFTS (1280x720) ===");
  console.log(JSON.stringify(shifts, null, 2));

  const client = await live.context().newCDPSession(live);
  await client.send("DOM.enable");
  await client.send("CSS.enable");
  const { root } = await client.send("DOM.getDocument");
  const selectors = [".eyebrow", ".wordmark", ".tagline", "#katalog .tile__name", "body"];
  const platforms = {};
  for (const selector of selectors) {
    const { nodeId } = await client.send("DOM.querySelector", { nodeId: root.nodeId, selector });
    if (!nodeId) {
      platforms[selector] = "not found";
      continue;
    }
    const { fonts } = await client.send("CSS.getPlatformFontsForNode", { nodeId });
    const style = await client.send("CSS.getComputedStyleForNode", { nodeId });
    platforms[selector] = {
      fonts,
      family: style.computedStyle.find((entry) => entry.name === "font-family")?.value,
      size: style.computedStyle.find((entry) => entry.name === "font-size")?.value,
    };
  }
  console.log("=== PLATFORM FONTS ACTUALLY USED ===");
  console.log(JSON.stringify(platforms, null, 2));

  const boxes = await live.evaluate(() =>
    [".eyebrow", ".wordmark", ".tagline"].map((selector) => {
      const element = document.querySelector(selector);
      const rect = element?.getBoundingClientRect();
      return { selector, rect: rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null };
    }),
  );
  console.log("=== MASTHEAD BOXES ===");
  console.log(JSON.stringify(boxes, null, 2));
}

await browser.close();
