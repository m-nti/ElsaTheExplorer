#!/usr/bin/env node
/**
 * Gate 10a — the PWA's byte and identity gates (docs/test-plan.md §8.1).
 *
 * Reads the precache manifest Workbox injected into `dist/sw.js`, gzips every
 * file it names, and checks the two hard budgets plus the one identity: the
 * precache cache name must carry the same build hash as `<html data-version>`.
 * A worker that names a file it does not ship is a broken install, so the
 * completeness check fails too.
 *
 * Usage: node scripts/pwa-gate.mjs [distDir]
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const BUDGET = JSON.parse(
  readFileSync(fileURLToPath(new URL("../tests/fixtures/image-budgets.json", import.meta.url)), "utf8"),
);

export function gzipBytes(body) {
  return gzipSync(body, { level: 9 }).length;
}

/** Every `"url":"…"` the injected `__WB_MANIFEST` carries. */
export function readPrecacheManifest(swSource) {
  const urls = [];
  for (const match of swSource.matchAll(/"url"\s*:\s*"([^"]+)"/g)) urls.push(match[1]);
  return urls;
}

export function readPrecacheName(swSource) {
  const match = /elsa-precache-([A-Za-z0-9._-]+)/.exec(swSource);
  return match ? `elsa-precache-${match[1]}` : null;
}

export function readDataVersion(html) {
  const match = /<html[^>]*\bdata-version="([^"]+)"/.exec(html);
  return match ? match[1] : null;
}

export function assertIdentityParity(cacheName, dataVersion) {
  if (cacheName === null) return "sw.js carries no elsa-precache-<hash> name";
  const hash = cacheName.slice("elsa-precache-".length);
  if (hash !== dataVersion) {
    return `precache name ${cacheName} does not match data-version ${dataVersion}`;
  }
  return null;
}

/** Containment: a URL inside the build root only, never `..` or absolute. */
function resolveInside(root, url) {
  if (url.startsWith("/") || url.includes("\\")) return null;
  const file = resolve(root, url);
  if (file !== root && !file.startsWith(`${root}${sep}`)) return null;
  return file;
}

function main() {
  const root = resolve(process.argv[2] ?? "dist");
  const errors = [];
  const swPath = join(root, "sw.js");

  if (!existsSync(swPath) || !statSync(swPath).isFile()) {
    console.error("pwa-gate: dist/sw.js is missing — the build has no service worker");
    return 1;
  }

  const htmlPath = join(root, "index.html");
  const html = existsSync(htmlPath) ? readFileSync(htmlPath, "utf8") : "";
  const dataVersion = readDataVersion(html);
  if (dataVersion === null) errors.push("data-version is missing from dist/index.html");

  const sw = readFileSync(swPath);
  const swSource = sw.toString("utf8");
  const precacheName = readPrecacheName(swSource);
  if (dataVersion !== null) {
    const parity = assertIdentityParity(precacheName, dataVersion);
    if (parity !== null) errors.push(parity);
  }

  const urls = readPrecacheManifest(swSource);
  if (urls.length === 0) errors.push("sw.js carries no precache manifest");

  let precacheTotal = 0;
  for (const url of urls) {
    const file = resolveInside(root, url);
    if (file === null) {
      errors.push(`unsafe precache path: ${url}`);
      continue;
    }
    if (!existsSync(file) || !statSync(file).isFile()) {
      errors.push(`precache names a file that is not in the build: ${url}`);
      continue;
    }
    precacheTotal += gzipBytes(readFileSync(file));
  }

  const workerBytes = gzipBytes(sw);

  for (const error of errors) console.error(`pwa-gate: ${error}`);
  if (precacheTotal > BUDGET.precacheBytes) {
    console.error(`pwa-gate: precache ${precacheTotal} B over ${BUDGET.precacheBytes} B`);
    errors.push("precache");
  }
  if (workerBytes > BUDGET.workerBytes) {
    console.error(`pwa-gate: sw.js ${workerBytes} B over ${BUDGET.workerBytes} B`);
    errors.push("worker");
  }

  if (errors.length > 0) return 1;

  console.log(
    `pwa-gate: precache ${precacheTotal} / ${BUDGET.precacheBytes} B ` +
      `(${urls.length} files) · sw.js ${workerBytes} / ${BUDGET.workerBytes} B · ` +
      `build ${dataVersion}`,
  );
  return 0;
}

if (process.argv[1] !== undefined && process.argv[1].endsWith("pwa-gate.mjs")) {
  process.exit(main());
}
