#!/usr/bin/env node
/**
 * Gate 10b — the manifest and its icons (E-PWA-10, docs/test-plan.md §8.1).
 *
 * The same fields `src/lib/pwa/web-manifest.ts` declares, re-asserted on the
 * artefact the build writes, plus a real decode of every icon so a 0-byte or
 * wrongly sized PNG cannot pass on its filename alone.
 *
 * Usage: node scripts/manifest-check.mjs <dir>
 */
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import sharp from "sharp";

const FIELD = "#111017";

const errors = [];

function fail(message) {
  errors.push(message);
}

function checkString(manifest, field, expected) {
  if (manifest[field] !== expected) fail(`${field} must equal ${expected}`);
}

const dir = resolve(process.argv[2] ?? "dist");
const manifestPath = join(dir, "manifest.webmanifest");
if (!existsSync(manifestPath)) {
  console.error(`manifest-check: ${manifestPath} is missing`);
  process.exit(1);
}

let manifest;
try {
  manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
} catch {
  console.error(`manifest-check: ${manifestPath} is not valid JSON`);
  process.exit(1);
}

checkString(manifest, "name", "Elsa the Explorer");
if (typeof manifest.short_name !== "string" || manifest.short_name.length === 0) {
  fail("short_name is missing");
}
checkString(manifest, "id", "/");
checkString(manifest, "start_url", "/");
checkString(manifest, "scope", "/");
checkString(manifest, "display", "standalone");
checkString(manifest, "lang", "de");
checkString(manifest, "dir", "ltr");
checkString(manifest, "theme_color", FIELD);
checkString(manifest, "background_color", FIELD);
if ("prefer_related_applications" in manifest) {
  fail("prefer_related_applications is forbidden");
}
if (JSON.stringify(manifest.launch_handler) !== JSON.stringify({ client_mode: "navigate-existing" })) {
  fail('launch_handler must be {"client_mode":"navigate-existing"}');
}

const icons = Array.isArray(manifest.icons) ? manifest.icons : [];
if (icons.length !== 3) fail(`manifest must declare exactly 3 icons, found ${icons.length}`);

const required = [
  ["192x192", "any", "192"],
  ["512x512", "any", "512"],
  ["512x512", "maskable", "512"],
];
for (const [sizes, purpose, edge] of required) {
  const icon = icons.find(
    (entry) => entry.sizes === sizes && (entry.purpose ?? "any") === purpose,
  );
  if (icon === undefined) {
    fail(purpose === "maskable" ? "maskable icon is missing" : `${sizes} ${purpose} icon is missing`);
    continue;
  }
  const file = icon.src?.startsWith("/") ? join(dir, icon.src) : null;
  if (file === null || !existsSync(file)) {
    fail(`icon ${icon.src ?? "(no src)"} does not resolve on disk`);
    continue;
  }
  if (icon.type !== "image/png") fail(`icon ${icon.src} must be image/png`);
  const metadata = await sharp(file).metadata();
  if (metadata.width !== Number(edge) || metadata.height !== Number(edge)) {
    fail(`icon ${icon.src} decodes to ${metadata.width}x${metadata.height}, declared ${sizes}`);
  }
}

const apple = join(dir, "icons/apple-touch-icon-180.png");
if (!existsSync(apple)) {
  fail("icons/apple-touch-icon-180.png is missing");
} else {
  const metadata = await sharp(apple).metadata();
  if (metadata.width !== 180 || metadata.height !== 180) {
    fail(`apple-touch-icon-180.png decodes to ${metadata.width}x${metadata.height}`);
  }
}

if (errors.length > 0) {
  for (const error of errors) console.error(`manifest-check: ${error}`);
  process.exit(1);
}

console.log(
  `manifest-check: ok — ${manifest.name}, 3 manifest icons + apple-touch, theme ${manifest.theme_color}`,
);
