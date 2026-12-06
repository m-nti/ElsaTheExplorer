#!/usr/bin/env node
/**
 * Render the four install icons from `public/favicon.svg`.
 *
 * They are build inputs, not output: committed once so a checkout can build
 * offline and the manifest checker has something to decode. The maskable icon
 * keeps its content inside the 80 % safe zone on the `#111017` field, so an
 * Android launcher's crop never clips the mark.
 *
 * Usage: npm run pwa:icons
 */
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const OUT = "public/icons";
mkdirSync(OUT, { recursive: true });
const SVG = readFileSync("public/favicon.svg");
const FIELD = "#111017";

async function render(edge, file) {
  await sharp(SVG, { density: 384 }).resize(edge, edge).png().toFile(join(OUT, file));
  console.log(`pwa-icons: ${file} ${edge}x${edge}`);
}

async function renderMaskable(edge, file) {
  const inner = Math.round(edge * 0.8);
  const content = await sharp(SVG, { density: 384 }).resize(inner, inner).png().toBuffer();
  await sharp({
    create: { width: edge, height: edge, channels: 4, background: FIELD },
  })
    .composite([{ input: content, gravity: "center" }])
    .png()
    .toFile(join(OUT, file));
  console.log(`pwa-icons: ${file} ${edge}x${edge} maskable (80 % safe zone on ${FIELD})`);
}

await render(192, "icon-192.png");
await render(512, "icon-512.png");
await renderMaskable(512, "icon-512-maskable.png");
await render(180, "apple-touch-icon-180.png");
