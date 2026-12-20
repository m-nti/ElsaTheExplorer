#!/usr/bin/env node
/**
 * Gate 9's PWA half — the bundle bytes, the build identity and the image ledger
 * (docs/test-plan.md §8.1).
 *
 * JS ≤ 100 000 B gzip hard cap (60 000 target reported as a warning), CSS
 * ≤ 30 000 B gzip, `reports/size.json` must describe the build it is read
 * beside, and no shipped HTML/JS/CSS may reference a bare `/photos/<original>`.
 * The image-budget fixture must equal `src/lib/pwa/limits.ts` in both
 * directions, so a ceiling can never drift between the gate and the worker.
 *
 * Usage: node scripts/budget-check.mjs [distDir] [sizeJson] [budgets]
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const JS_CAP = 100_000;
const JS_TARGET = 60_000;
const CSS_CAP = 30_000;

export function sumGzip(chunks, extension) {
  return chunks
    .filter((chunk) => extname(chunk.file).toLowerCase() === extension)
    .reduce((sum, chunk) => sum + chunk.gzip, 0);
}

function largest(chunks, extension) {
  return chunks
    .filter((chunk) => extname(chunk.file).toLowerCase() === extension)
    .sort((a, b) => b.gzip - a.gzip)[0];
}

function dataVersion(html) {
  const match = /<html[^>]*\bdata-version="([^"]+)"/.exec(html);
  return match ? match[1] : null;
}

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path, out);
    else if ([".html", ".js", ".css"].includes(extname(entry.name).toLowerCase())) out.push(path);
  }
  return out;
}

const ORIGINAL = /\/photos\/(?!thumbs\/|derived\/|converted\/|\.cache\/)[^"'`\s)]+\.(?:jpe?g|png|webp|avif|heic)/i;

export function findOriginalReferences(distDir) {
  if (!existsSync(distDir)) return [];
  const hits = [];
  for (const file of walk(distDir)) {
    const text = readFileSync(file, "utf8");
    for (const match of text.matchAll(new RegExp(ORIGINAL, "gi"))) {
      hits.push({ file, reference: match[0] });
    }
  }
  return hits;
}

function toFixture(limits) {
  return {
    renditions: limits.renditionBytes,
    slackBytes: limits.slackBytes,
    pools: limits.pools,
    snapshot: { bytes: limits.snapshotBytes, entries: limits.snapshotEntries },
    precacheBytes: limits.precacheBytes,
    workerBytes: limits.workerBytes,
    deviceBytes: limits.deviceBytes,
  };
}

async function main() {
  const distDir = resolve(process.argv[2] ?? join(ROOT, "dist"));
  const sizePath = resolve(process.argv[3] ?? join(ROOT, "reports/size.json"));
  const budgetsPath = resolve(process.argv[4] ?? join(ROOT, "tests/fixtures/image-budgets.json"));

  const errors = [];
  const warnings = [];

  if (!existsSync(sizePath)) {
    console.error(`budget-check: ${sizePath} is missing — run the build first`);
    return 1;
  }
  const report = JSON.parse(readFileSync(sizePath, "utf8"));
  const chunks = Array.isArray(report.chunks) ? report.chunks : [];

  const js = sumGzip(chunks, ".js");
  const css = sumGzip(chunks, ".css");
  const htmlPath = join(distDir, "index.html");
  const version = existsSync(htmlPath) ? dataVersion(readFileSync(htmlPath, "utf8")) : null;

  if (version === null) errors.push("dist/index.html carries no data-version");
  else if (report.buildHash !== version) {
    errors.push(`size.json buildHash ${report.buildHash} does not match data-version ${version} (stale report)`);
  }

  if (js > JS_CAP) {
    errors.push(`JS gzip ${js} B over ${JS_CAP} B (${largest(chunks, ".js")?.file ?? "?"})`);
  } else if (js > JS_TARGET) warnings.push(`JS gzip ${js} B over the ${JS_TARGET} B target`);
  if (css > CSS_CAP) {
    errors.push(`CSS gzip ${css} B over ${CSS_CAP} B (${largest(chunks, ".css")?.file ?? "?"})`);
  }

  for (const hit of findOriginalReferences(distDir)) {
    errors.push(`original photo reference in ${hit.file}: ${hit.reference}`);
  }

  let fetchedLimit = null;
  try {
    fetchedLimit = await import(pathToFileURL(join(ROOT, "src/lib/pwa/limits.ts")).href);
  } catch (error) {
    errors.push(`could not load src/lib/pwa/limits.ts for the parity check: ${String(error)}`);
  }
  if (fetchedLimit !== null) {
    const fixture = JSON.parse(readFileSync(budgetsPath, "utf8"));
    if (JSON.stringify(fixture) !== JSON.stringify(toFixture(fetchedLimit.LIMITS))) {
      errors.push(`${budgetsPath} has drifted from LIMITS (renditions/slack/pools/device)`);
    }
  }

  for (const warning of warnings) console.warn(`budget-check: warning: ${warning}`);
  if (errors.length > 0) {
    for (const error of errors) console.error(`budget-check: ${error}`);
    return 1;
  }
  console.log(
    `budget-check: JS ${js} / ${JS_CAP} B (target ${JS_TARGET}) · CSS ${css} / ${CSS_CAP} B · build ${version}`,
  );
  return 0;
}

const isMain =
  process.argv[1] !== undefined && resolve(process.argv[1]).endsWith("budget-check.mjs");
if (isMain) process.exit(await main());
