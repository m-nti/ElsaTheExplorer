/**
 * E-PWA-10: the manifest and its icons, re-asserted on a directory and decoded
 * with sharp. Fixtures are generated in a temp directory so a broken variant
 * cannot drift from the clean one.
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const REPO = fileURLToPath(new URL("../..", import.meta.url));
const CHECK = join(REPO, "scripts/manifest-check.mjs");

const roots: string[] = [];
let base = "";

const ICON_FILES = [
  "icon-192.png",
  "icon-512.png",
  "icon-512-maskable.png",
  "apple-touch-icon-180.png",
] as const;

const BASE_MANIFEST = {
  id: "/",
  name: "Elsa the Explorer",
  short_name: "Elsa",
  start_url: "/",
  scope: "/",
  display: "standalone",
  lang: "de",
  dir: "ltr",
  theme_color: "#111017",
  background_color: "#111017",
  launch_handler: { client_mode: "navigate-existing" },
  icons: [
    { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    { src: "/icons/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
};

function variant(name: string, mutate: (manifest: typeof BASE_MANIFEST) => unknown): string {
  const dir = mkdtempSync(join(tmpdir(), `elsa-manifest-${name}-`));
  roots.push(dir);
  mkdirSync(join(dir, "icons"), { recursive: true });
  for (const file of ICON_FILES) copyFileSync(join(base, "icons", file), join(dir, "icons", file));
  const manifest = structuredClone(BASE_MANIFEST);
  writeFileSync(
    join(dir, "manifest.webmanifest"),
    JSON.stringify(mutate(manifest) ?? manifest),
  );
  return dir;
}

function run(dir: string) {
  return spawnSync(process.execPath, [CHECK, dir], { encoding: "utf8" });
}

beforeAll(async () => {
  base = mkdtempSync(join(tmpdir(), "elsa-manifest-base-"));
  roots.push(base);
  mkdirSync(join(base, "icons"), { recursive: true });
  for (const file of ICON_FILES) copyFileSync(join(REPO, "public/icons", file), join(base, "icons", file));
});

afterAll(() => {
  for (const dir of roots) rmSync(dir, { recursive: true, force: true });
});

describe("manifest checker", () => {
  it("renders all four icon files at their declared size", async () => {
    const sizes = {
      "icon-192.png": 192,
      "icon-512.png": 512,
      "icon-512-maskable.png": 512,
      "apple-touch-icon-180.png": 180,
    } as const;
    for (const [file, edge] of Object.entries(sizes)) {
      expect((await sharp(join(REPO, "public/icons", file)).metadata()).width).toBe(edge);
    }
  });

  it("keeps the maskable safe zone: the outer edge is the field colour", async () => {
    const { data } = await sharp(join(REPO, "public/icons/icon-512-maskable.png"))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect([data[0], data[1], data[2]]).toEqual([0x11, 0x10, 0x17]);
  });

  it("accepts the clean fixture manifest and only three icons", () => {
    const dir = variant("clean", () => undefined);
    const result = run(dir);
    expect(result.status).toBe(0);
    expect(JSON.parse(readFileSync(join(dir, "manifest.webmanifest"), "utf8")).icons).toHaveLength(3);
  });

  it.each([
    [
      "wrong-theme",
      (manifest: typeof BASE_MANIFEST) => {
        manifest.theme_color = "#ffffff";
      },
      /theme_color must equal #111017/,
    ],
    [
      "no-maskable",
      (manifest: typeof BASE_MANIFEST) => {
        manifest.icons = manifest.icons.filter((icon) => icon.purpose !== "maskable");
      },
      /maskable icon is missing/,
    ],
    [
      "related-app",
      (manifest: typeof BASE_MANIFEST) =>
        Object.assign(manifest, { prefer_related_applications: true }),
      /prefer_related_applications is forbidden/,
    ],
  ])("fails the %s fixture with a named reason", (name, mutate, message) => {
    const dir = variant(name, mutate);
    const result = run(dir);
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(message);
  });

  it("fails an icon that does not decode at its declared size", async () => {
    const dir = variant("small-icon", () => undefined);
    await sharp(join(dir, "icons/icon-192.png")).resize(96, 96).toFile(join(dir, "icons/icon-192-bad.png"));
    copyFileSync(join(dir, "icons/icon-192-bad.png"), join(dir, "icons/icon-192.png"));
    const result = run(dir);
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/declared 192x192/);
  });
});
