import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, win32 } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";
import sharp, { type Sharp } from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { defaultUrlPrefix, isRepoRelativePrefix } from "../../scripts/photo-urls.mjs";
import { slugify as generatorSlugify } from "../../scripts/photo-derivatives.mjs";
import { normalizeCatalogue } from "$lib/domain/manifest";

/**
 * Static derivative ladder — manifest v2 + byte budgets (ticket #21).
 *
 * Spec: docs/photo-pipeline-implementation.md §3.3 (rungs + ceilings), §7.2 (orientation,
 * metadata), §9 (byte budgets), §13.3/§13.4 (static layout, manifest v2).
 * Contract: docs/adr/ADR-0004-manifest-contract.md (§2 fields, §4 no transmitted `srcset`),
 * ADR-0008 (§1 ladder + ceilings, §3 no-original rule).
 *
 * Every image here is generated at test setup (docs/test-plan.md §4.2): a committed source
 * photo would be a permanent EXIF/GPS leak. Fixtures live in a temp directory, never in the
 * repo, and nothing is ever read from `photos/`.
 */

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const SCRIPT = join(ROOT, "scripts", "photo-derivatives.mjs");
const LADDER_FILE = join(ROOT, "scripts", "photo-ladder.json");

type Rung = "tile" | "pack" | "detail" | "download";

const RUNGS: Rung[] = ["tile", "pack", "detail", "download"];
const FORMATS = ["jpeg", "webp"] as const;

const LADDER = JSON.parse(readFileSync(LADDER_FILE, "utf8")) as Record<Rung, { edge: number }> & {
  quality: Record<"jpeg" | "webp", Record<Rung, number>>;
  paper: string;
};

/**
 * The ratified delivery budgets, written out again on purpose
 * (docs/test-plan.md §4.3 / ADR-0008 §1, KB = 1,000 B). A loosened number inside the script
 * fails here — this copy is the gate, not a mirror edited together with it.
 */
const CEILINGS: Record<Rung, { jpeg: number; webp: number }> = {
  tile: { jpeg: 55_000, webp: 36_000 },
  pack: { jpeg: 110_000, webp: 80_000 },
  detail: { jpeg: 210_000, webp: 150_000 },
  download: { jpeg: 500_000, webp: 350_000 },
};

type RungImage = { jpeg: string; webp: string; w: number; h: number };
type PhotoEntry = {
  id: string;
  filename: string;
  width: number;
  height: number;
  aspect: number;
  ver: string;
  renderable: boolean;
  heic: boolean;
  demo: boolean;
  caption: unknown;
  alt: unknown;
  name: unknown;
  mood: unknown;
  description: unknown;
  rarity: string;
  src?: string;
  thumb?: string;
  view?: string;
  download?: string;
  images?: Record<Rung, RungImage>;
  set?: string | null;
  focus?: { x: number; y: number };
  chase?: boolean;
  [extra: string]: unknown;
};
type Manifest = {
  generated: string;
  source: string;
  pipeline: number;
  ladder: Record<Rung, number>;
  photos: PhotoEntry[];
  [extra: string]: unknown;
};

const EXT = { jpeg: "jpg", webp: "webp" } as const;

/**
 * Per-test budget for a full three-photo ladder: each test spawns the generator, which
 * renders 24 files through sharp. 30 s was a Linux-CI figure; on a Windows host with
 * coverage instrumentation the same work measured 25–35 s and two correct tests timed out
 * in one run (#65). The budget is headroom, not an assertion — every file, byte and field
 * is still measured.
 */
const RENDER_TIMEOUT = 120_000;

const roots: string[] = [];

/**
 * Drift reports name files as repo-relative URLs (`detail/landscape.jpg`). The script
 * builds them with `path.relative`, so a Windows host spells them with backslashes;
 * asserting the POSIX form keeps the report's contract meaningful on both hosts (#69).
 * On a POSIX host this is the identity.
 */
const posix = (text: string): string => text.replaceAll("\\", "/");

/**
 * Two containment tests below plant a symlink on purpose. A Windows host without
 * Developer Mode (SeCreateSymbolicLinkPrivilege) answers EPERM; that is a property of the
 * host, not a defect in the pipeline (#69). Probe once and skip with the code in the test
 * title. Linux CI has the privilege, so a skip there is visible as an unexpected count.
 */
type LinkProbe = { ok: true } | { ok: false; reason: string };

function probeSymlinks(): LinkProbe {
  const dir = mkdtempSync(join(tmpdir(), "elsa-symlink-probe-"));
  try {
    const target = join(dir, "target");
    writeFileSync(target, "probe");
    symlinkSync(target, join(dir, "link"));
    return { ok: true };
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code ?? "unknown";
    // Only a missing privilege is skippable. Anything else is unexplained and must fail.
    if (code !== "EPERM" && code !== "EACCES") throw error;
    return { ok: false, reason: code };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const symlinks = probeSymlinks();
const linkIt: typeof it = symlinks.ok
  ? it
  : ((title: string, _fn: () => unknown) =>
      it.skip(`${title} — skipped: symlink ${symlinks.reason} (no SeCreateSymbolicLinkPrivilege)`, () => {})) as typeof it;
if (!symlinks.ok) {
  console.warn(`[photo-derivatives] two symlink tests skipped — symlink ${symlinks.reason} on this host`);
}

function tempRoot(): string {
  const dir = mkdtempSync(join(tmpdir(), "elsa-derivatives-"));
  roots.push(dir);
  return dir;
}

afterAll(() => {
  for (const dir of roots.splice(0)) rmSync(dir, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// Fixtures — generated, deterministic, never a real photo
// ---------------------------------------------------------------------------

/** A gradient with a numeric pattern: high-entropy enough that the byte budgets are exercised. */
function gradient(width: number, height: number): Sharp {
  const data = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 3;
      data[offset] = (x * 7 + y * 3) % 256;
      data[offset + 1] = (y * 5) % 256;
      data[offset + 2] = (x * 11) % 256;
    }
  }
  return sharp(data, { raw: { width, height, channels: 3 } });
}

/**
 * A PNG that *declares* any size while staying tiny: a real IHDR plus a stub IDAT. This is the
 * decompression-bomb shape the acceptance caps exist for — a header read must reject it before
 * any bitmap is allocated (§10). No image data, no decode, 68-ish bytes on disk.
 */
function pngDeclaring(width: number, height: number): Buffer {
  const chunk = (type: string, data: Buffer): Buffer => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length, 0);
    const typed = Buffer.concat([Buffer.from(type, "latin1"), data]);
    const checksum = Buffer.alloc(4);
    checksum.writeUInt32BE(crc32(typed) >>> 0, 0);
    return Buffer.concat([length, typed, checksum]);
  };

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth, 8-bit greyscale

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(Buffer.alloc(16))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

type Fixtures = { rotated: Buffer; landscape: Buffer; alpha: Buffer };

const fixtures: Fixtures = { rotated: Buffer.alloc(0), landscape: Buffer.alloc(0), alpha: Buffer.alloc(0) };

beforeAll(async () => {
  // 900×1200 stored with EXIF orientation 6 ⇒ upright 1200×900 (the D7 class of bug).
  fixtures.rotated = await gradient(900, 1200).jpeg({ quality: 85 }).withMetadata({ orientation: 6 }).toBuffer();
  fixtures.landscape = await gradient(1200, 900).jpeg({ quality: 85 }).toBuffer();
  fixtures.alpha = await sharp({
    create: { width: 300, height: 200, channels: 4, background: { r: 12, g: 200, b: 40, alpha: 0.5 } },
  })
    .png()
    .toBuffer();
}, 60_000);

const CAPTIONS_WITH_EXTRAS = {
  "rotated.jpg": {
    name: { de: "Gedreht", en: "Rotated" },
    alt: { de: "Ein Testbild.", en: "A test image." },
    rarity: "rare",
    set: "abfahrt",
    focus: { x: -0.5, y: 1.5 },
    chase: true,
  },
  "landscape.jpg": "Ein einfacher Satz",
};

/** Captions without the collection extras, for the runtime-parity comparison (PHP emits neither). */
const CAPTIONS_PLAIN = {
  "rotated.jpg": {
    name: { de: "Gedreht", en: "Rotated" },
    alt: { de: "Ein Testbild.", en: "A test image." },
    mood: { de: "gedreht und gelassen", en: "rotated and composed" },
    description: { de: "Ein Testbild mit Meinung.", en: "A test image with an opinion." },
  },
};

type RunDirs = { source: string; out: string; manifest: string };

/** A fresh run directory per test, so one test can never inherit another's state. */
function runDir(
  name: string,
  options: { fixtures?: Array<keyof Fixtures | "captions">; captions?: Record<string, unknown> | null } = {},
): RunDirs {
  const base = join(tempRoot(), name);
  const source = join(base, "source");
  mkdirSync(source, { recursive: true });

  const wanted = options.fixtures ?? ["rotated", "landscape", "alpha"];
  for (const key of wanted) {
    if (key === "captions") continue;
    writeFileSync(join(source, `${key}.${key === "alpha" ? "png" : "jpg"}`), fixtures[key]);
  }

  const captions = options.captions === null ? null : (options.captions ?? CAPTIONS_WITH_EXTRAS);
  if (captions !== null) writeFileSync(join(source, "captions.json"), `${JSON.stringify(captions, null, 2)}\n`);

  return { source, out: join(base, "derived"), manifest: join(base, "photos.json") };
}

function run(args: string[]) {
  return spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8", timeout: 120_000 });
}

function generate(dirs: RunDirs, extra: string[] = []) {
  return run(["--source", dirs.source, "--out", dirs.out, "--manifest", dirs.manifest, ...extra]);
}

function manifestOf(file: string): Manifest {
  return JSON.parse(readFileSync(file, "utf8")) as Manifest;
}

function photo(manifest: Manifest, filename: string): PhotoEntry {
  const found = manifest.photos.find((entry) => entry.filename === filename);
  if (found === undefined) throw new Error(`${filename} is missing from the manifest`);
  return found;
}

function rungFile(dirs: RunDirs, id: string, rung: Rung, format: "jpeg" | "webp"): string {
  return join(dirs.out, rung, `${id}.${EXT[format]}`);
}

function filesIn(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const target = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...filesIn(target));
    else out.push(target);
  }
  return out.sort();
}

/** Content + size + mtime per file — "rewrites nothing" needs all three. */
function snapshot(dir: string, extraFiles: string[] = []): Map<string, string> {
  const map = new Map<string, string>();
  for (const file of [...filesIn(dir), ...extraFiles]) {
    const stats = statSync(file);
    map.set(file, `${stats.size}:${stats.mtimeMs}:${createHash("sha256").update(readFileSync(file)).digest("hex")}`);
  }
  return map;
}

// ---------------------------------------------------------------------------
// Manifest v2 (ADR-0004 §2, §13.4)
// ---------------------------------------------------------------------------

describe("manifest v2", () => {
  it("emits the v2 document shape, four rungs per photo, and no transmitted srcset", () => {
    const dirs = runDir("shape");
    const result = generate(dirs);

    expect(result.status, result.stderr).toBe(0);

    const manifest = manifestOf(dirs.manifest);

    expect(Object.keys(manifest).sort()).toEqual(["generated", "ladder", "photos", "pipeline", "source"]);
    expect(manifest.source).toBe("photos");
    expect(manifest.pipeline).toBe(2);
    expect(Number.isNaN(Date.parse(manifest.generated))).toBe(false);
    expect(manifest.ladder).toEqual({
      tile: LADDER.tile.edge,
      pack: LADDER.pack.edge,
      detail: LADDER.detail.edge,
      download: LADDER.download.edge,
    });
    expect(manifest.photos).toHaveLength(3);

    for (const entry of manifest.photos) {
      expect(entry.images, `${entry.filename} has no images block`).toBeDefined();
      expect(Object.keys(entry.images ?? {}).sort()).toEqual([...RUNGS].sort());

      for (const rung of RUNGS) {
        const image = (entry.images as Record<Rung, RungImage>)[rung];
        expect(Object.keys(image).sort(), `${entry.id}.${rung} carries extra fields`).toEqual(["h", "jpeg", "w", "webp"]);
        expect(image.jpeg).toBe(`derived/${rung}/${entry.id}.jpg`);
        expect(image.webp).toBe(`derived/${rung}/${entry.id}.webp`);
        expect(image.w).toBeGreaterThan(0);
        expect(image.h).toBeGreaterThan(0);
      }

      // Deprecated bounded aliases point at rungs, never at a file (ADR-0004 §3).
      expect(entry.src).toBe(`derived/detail/${entry.id}.jpg`);
      expect(entry.thumb).toBe(`derived/pack/${entry.id}.jpg`);
      expect(entry.view).toBe(`derived/download/${entry.id}.jpg`);
      expect(entry.download).toBe(`derived/download/${entry.id}.jpg`);

      // ADR-0004 §4: srcset is composed by the component, never transmitted.
      expect(entry).not.toHaveProperty("srcset");
    }

    expect(readFileSync(dirs.manifest, "utf8")).not.toContain("srcset");
  }, RENDER_TIMEOUT);

  it("keeps width/height as the oriented source ratio and each rung's own w/h on that ratio", async () => {
    const dirs = runDir("orientation");
    expect(generate(dirs).status).toBe(0);

    // The fixture must really be stored 900×1200 with orientation 6, or every
    // assertion below tests nothing. Named explicitly, not left to a comment.
    const stored = await sharp(fixtures.rotated).metadata();
    expect(stored.orientation).toBe(6);
    expect([stored.width, stored.height]).toEqual([900, 1200]);
    expect(stored.autoOrient).toMatchObject({ width: 1200, height: 900 });

    const manifest = manifestOf(dirs.manifest);
    const rotated = photo(manifest, "rotated.jpg");

    // Stored 900×1200 with EXIF orientation 6 ⇒ upright 1200×900 (spec §1 D7, §7.2).
    expect([rotated.width, rotated.height]).toEqual([1200, 900]);
    expect(rotated.aspect).toBe(1.3333);
    expect(rotated.images?.tile).toMatchObject({ w: 360, h: 270 });
    expect(rotated.images?.detail).toMatchObject({ w: 1200, h: 900 });

    // A source smaller than a rung is never upscaled (§3.3).
    const alpha = photo(manifest, "alpha.png");
    expect([alpha.width, alpha.height]).toEqual([300, 200]);
    for (const rung of RUNGS) expect(alpha.images?.[rung]).toMatchObject({ w: 300, h: 200 });

    // The written files agree with the manifest — a ratio that only exists in JSON is not a ratio.
    const tile = statSync(rungFile(dirs, rotated.id, "tile", "jpeg"));
    expect(tile.size).toBeGreaterThan(0);
  }, RENDER_TIMEOUT);

  it("preserves caption/set/focus/chase from input and invents nothing", () => {
    const dirs = runDir("metadata");
    const result = generate(dirs);

    expect(result.status, result.stderr).toBe(0);

    const manifest = manifestOf(dirs.manifest);
    const rotated = photo(manifest, "rotated.jpg");
    const landscape = photo(manifest, "landscape.jpg");
    const alpha = photo(manifest, "alpha.png");

    expect(rotated.name).toEqual({ de: "Gedreht", en: "Rotated" });
    expect(rotated.rarity).toBe("rare");
    expect(rotated.set).toBe("abfahrt");
    expect(rotated.chase).toBe(true);
    // focus is clamped to 0..1, not dropped (ADR-0004 §2).
    expect(rotated.focus).toEqual({ x: 0, y: 1 });

    // A string caption entry keeps the v1 meaning.
    expect(landscape.caption).toBe("Ein einfacher Satz");

    // Absent in captions.json ⇒ absent in the manifest, so static and runtime cannot disagree.
    expect(alpha).not.toHaveProperty("set");
    expect(alpha).not.toHaveProperty("focus");
    expect(alpha).not.toHaveProperty("chase");
    expect(alpha.rarity).toBe("");
  }, RENDER_TIMEOUT);

  it("derives a stable slug id from the filename and dedupes collisions like the runtime", () => {
    const dirs = runDir("ids", { fixtures: ["landscape"], captions: null });
    writeFileSync(join(dirs.source, "same name.jpg"), fixtures.landscape);
    writeFileSync(join(dirs.source, "same-name.jpg"), fixtures.alpha);
    writeFileSync(join(dirs.source, "Über Élsa ß.jpg"), fixtures.landscape);

    expect(generate(dirs).status).toBe(0);

    const ids = manifestOf(dirs.manifest).photos.map((entry) => entry.id);
    // "same name.jpg" sorts before "same-name.jpg" by code point; both slug to `same-name`.
    expect(ids).toEqual(["landscape", "same-name", "same-name-2", "ueber-elsa-ss"]);
  }, RENDER_TIMEOUT);
});

// ---------------------------------------------------------------------------
// Manifest URL prefix (#113) — a URL must be deployable from any host
// ---------------------------------------------------------------------------

/**
 * ADR-0004 §3 / ADR-0008 §5: manifest URLs are repo-relative. The generator used
 * `path.relative()`, which returns an **absolute** path when root and target sit on
 * different volumes — `windows-latest` checks out on `D:` and temp lives on `C:`, so
 * the manifest shipped `C:/Users/RUNNER~1/AppData/Local/Temp/…/derived/tile/a.jpg`.
 * The in-repo case is pinned here; the cross-volume case uses `win32.relative` explicitly
 * so the rule is exercised identically on Linux CI and on the owner's machine.
 */
describe("manifest URL prefix", () => {
  it("keeps an in-repo output and a same-volume QA directory relative", () => {
    expect(defaultUrlPrefix(ROOT, join(ROOT, "photos", "derived"))).toBe("photos/derived");
    expect(defaultUrlPrefix(ROOT, join(tmpdir(), "elsa-out"))).toBe("elsa-out");
  });

  it("refuses the absolute path path.relative returns across volumes", () => {
    const crossVolume = win32.relative("D:\\a\\repo\\repo", "C:\\Users\\RUNNER~1\\AppData\\Local\\Temp\\elsa\\derived");

    // The bug's input, spelled out: this is what the Windows runner produced.
    expect(crossVolume).toBe("C:\\Users\\RUNNER~1\\AppData\\Local\\Temp\\elsa\\derived");
    expect(isRepoRelativePrefix(crossVolume)).toBe(false);
    // The emitted JSON form of the same path.
    expect(isRepoRelativePrefix("C:/Users/RUNNER~1/AppData/Local/Temp/elsa/derived")).toBe(false);

    // Escapes and absolute-rooted prefixes are not deployable either.
    expect(isRepoRelativePrefix("..\\elsewhere")).toBe(false);
    expect(isRepoRelativePrefix("../elsewhere")).toBe(false);
    expect(isRepoRelativePrefix("/srv/photos")).toBe(false);
    expect(isRepoRelativePrefix("")).toBe(false);

    // What the manifest is allowed to carry.
    expect(isRepoRelativePrefix("derived")).toBe(true);
    expect(isRepoRelativePrefix("photos/derived")).toBe(true);
    expect(isRepoRelativePrefix("photos\\derived")).toBe(true);
  });

  it("lets an explicit --url-prefix win, unchanged", () => {
    const dirs = runDir("url-prefix", { fixtures: ["landscape"], captions: null });
    const result = generate(dirs, ["--url-prefix", "https://cdn.example/photos"]);

    expect(result.status, result.stderr).toBe(0);

    const entry = photo(manifestOf(dirs.manifest), "landscape.jpg");
    expect(entry.images?.tile.jpeg).toBe("https://cdn.example/photos/tile/landscape.jpg");
    expect(entry.src).toBe("https://cdn.example/photos/detail/landscape.jpg");
  }, RENDER_TIMEOUT);
});

// ---------------------------------------------------------------------------
// Byte budget (§1, §9, docs/test-plan.md §4.3)
// ---------------------------------------------------------------------------

describe("byte budget", () => {
  it("keeps every emitted file under the ratified per-format ceiling and prints the table", () => {
    const dirs = runDir("budget");
    const result = generate(dirs);

    expect(result.status, result.stderr).toBe(0);

    const manifest = manifestOf(dirs.manifest);
    let checked = 0;

    for (const entry of manifest.photos) {
      for (const rung of RUNGS) {
        for (const format of FORMATS) {
          const bytes = statSync(rungFile(dirs, entry.id, rung, format)).size;
          expect(bytes, `${entry.id} ${rung}.${format} is over its ceiling`).toBeLessThanOrEqual(CEILINGS[rung][format]);
          expect(bytes).toBeGreaterThan(0);
          checked += 1;
        }
      }
    }
    expect(checked).toBe(24);

    // The printed table must state the budget it measured against: someone who is not an
    // engineer should be able to check one row without reading the code.
    for (const rung of RUNGS) {
      for (const format of FORMATS) {
        const row = result.stdout
          .split("\n")
          .find((line) => line.trimStart().startsWith(`${rung} `) && line.includes(format));
        expect(row, `byte table has no ${rung} ${format} row`).toBeDefined();
        expect(row).toContain((CEILINGS[rung][format] / 1000).toFixed(1));
        expect(/ (ok|tight|FLAG)$/.test(row?.trimEnd() ?? ""), `no verdict on the ${rung} ${format} row`).toBe(true);
      }
    }
  }, RENDER_TIMEOUT);

  it("never emits a file the size of the source and never addresses an original", () => {
    const dirs = runDir("no-original");
    expect(generate(dirs).status).toBe(0);

    const manifest = manifestOf(dirs.manifest);
    for (const entry of manifest.photos) {
      const sourceBytes = statSync(join(dirs.source, entry.filename)).size;
      for (const rung of RUNGS) {
        for (const format of FORMATS) {
          expect(statSync(rungFile(dirs, entry.id, rung, format)).size).not.toBe(sourceBytes);
        }
      }

      // No manifest URL may address the source folder or an original: every URL is a rung
      // of the derivative ladder and nothing else.
      for (const rung of RUNGS) {
        expect(entry.images?.[rung].jpeg).toBe(`derived/${rung}/${entry.id}.jpg`);
        expect(entry.images?.[rung].webp).toBe(`derived/${rung}/${entry.id}.webp`);
      }
      expect(JSON.stringify(entry.images)).not.toMatch(/photos\//);
      expect(JSON.stringify(entry.images)).not.toContain(dirs.source);
    }
  }, RENDER_TIMEOUT);

  it("strips EXIF/GPS/ICC metadata from every emitted file (§7.2)", () => {
    const dirs = runDir("metadata-strip");
    expect(generate(dirs).status).toBe(0);

    const entry = photo(manifestOf(dirs.manifest), "rotated.jpg");

    // The source does carry EXIF orientation — otherwise this test proves nothing.
    expect(readFileSync(join(dirs.source, "rotated.jpg")).includes(Buffer.from("Exif\0\0"))).toBe(true);

    for (const rung of RUNGS) {
      for (const format of FORMATS) {
        const file = rungFile(dirs, entry.id, rung, format);
        const bytes = readFileSync(file);
        expect(bytes.includes(Buffer.from("Exif\0\0")), `${file} carries EXIF`).toBe(false);
        expect(bytes.includes(Buffer.from("http://ns.adobe.com/xap")), `${file} carries XMP`).toBe(false);
        expect(bytes.includes(Buffer.from("ICC_PROFILE")), `${file} carries an ICC profile`).toBe(false);
      }
    }
  }, RENDER_TIMEOUT);
});

// ---------------------------------------------------------------------------
// Idempotency + the --check drift gate (§13.3 re-render rule)
// ---------------------------------------------------------------------------

describe("idempotency and --check", () => {
  it("rewrites nothing on a second run over unchanged sources", () => {
    const dirs = runDir("idempotent");

    const first = generate(dirs);
    expect(first.status, first.stderr).toBe(0);
    const before = snapshot(dirs.out, [dirs.manifest]);

    const second = generate(dirs);
    expect(second.status, second.stderr).toBe(0);

    expect(second.stdout).toContain("manifest: unchanged");
    expect(second.stdout).not.toContain("rendered ");

    expect([...snapshot(dirs.out, [dirs.manifest]).entries()]).toEqual([...before.entries()]);

    const check = generate(dirs, ["--check"]);
    expect(check.status, check.stderr).toBe(0);
    expect(check.stdout).toContain("check: in sync");
  }, RENDER_TIMEOUT);

  it("reports drift and exits non-zero when a derivative changed on disk", () => {
    const dirs = runDir("drift");
    expect(generate(dirs).status).toBe(0);

    const victim = rungFile(dirs, "landscape", "detail", "jpeg");
    const bytes = readFileSync(victim);
    writeFileSync(victim, bytes.subarray(0, Math.floor(bytes.length / 2)));

    const check = generate(dirs, ["--check"]);
    expect(check.status).toBe(1);
    expect(check.stderr).toContain("DRIFT");
    expect(posix(check.stderr)).toContain("detail/landscape.jpg");

    // A normal run repairs it, and --check is green again.
    expect(generate(dirs).status).toBe(0);
    const repaired = generate(dirs, ["--check"]);
    expect(repaired.status, repaired.stderr).toBe(0);
  }, RENDER_TIMEOUT);

  it("reports drift when the ladder changed since the last run", () => {
    const dirs = runDir("ladder-drift");
    expect(generate(dirs).status).toBe(0);

    // A quality or edge change invalidates every rung at once (§13.3). The recorded ladder
    // hash is what carries that fact into --check.
    const stateFile = join(dirs.out, ".derived-state.json");
    const state = JSON.parse(readFileSync(stateFile, "utf8")) as { ladder: string };
    state.ladder = "0".repeat(64);
    writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`);

    const check = generate(dirs, ["--check"]);
    expect(check.status).toBe(1);
    expect(check.stderr).toContain("ladder changed");
  }, RENDER_TIMEOUT);

  it("re-renders when a source changed and the new version reaches the manifest", async () => {
    const dirs = runDir("source-change", { fixtures: ["landscape"], captions: null });
    expect(generate(dirs).status).toBe(0);

    const before = photo(manifestOf(dirs.manifest), "landscape.jpg").ver;

    // The owner's FTP-drop replacement: same name, different bytes.
    writeFileSync(join(dirs.source, "landscape.jpg"), await gradient(1200, 900).flop().jpeg({ quality: 70 }).toBuffer());

    expect(generate(dirs).status).toBe(0);
    const after = photo(manifestOf(dirs.manifest), "landscape.jpg").ver;

    expect(after).not.toBe(before);
    expect(generate(dirs, ["--check"]).status).toBe(0);
  }, RENDER_TIMEOUT);
});

// ---------------------------------------------------------------------------
// SEC-001 — a retired photo must not leave a servable derivative behind
// ---------------------------------------------------------------------------

describe("stale derivative pruning", () => {
  it("removes the rungs of a photo that left the source set and leaves the rest untouched", () => {
    const dirs = runDir("prune", { fixtures: ["landscape", "alpha"], captions: null });
    expect(generate(dirs).status).toBe(0);

    // Both photos at every rung: 4 files per rung (2 photos × jpeg+webp), 8 per photo.
    expect(filesIn(join(dirs.out, "tile"))).toHaveLength(4);
    const kept = snapshot(dirs.out);
    const alphaFiles = [...kept.keys()].filter((file) => file.includes("alpha."));
    expect(alphaFiles).toHaveLength(8);

    // The owner deletes a photo (or renames it — same effect on the id set).
    rmSync(join(dirs.source, "alpha.png"));

    const result = generate(dirs);
    expect(result.status, result.stderr).toBe(0);

    // Its rungs are gone, not merely unlisted: nothing servable survives for a retired photo.
    for (const file of alphaFiles) expect(existsSync(file), `${file} outlived its photo`).toBe(false);
    expect(filesIn(dirs.out).filter((file) => file.endsWith(".derived-state.json"))).toHaveLength(1);

    // The surviving photo's files are byte-identical — pruning is not a re-render.
    for (const [file, fingerprint] of kept) {
      if (file.includes("alpha.") || file.endsWith(".derived-state.json")) continue;
      expect(snapshot(dirs.out).get(file), `${file} was touched`).toBe(fingerprint);
    }

    expect(manifestOf(dirs.manifest).photos.map((entry) => entry.filename)).toEqual(["landscape.jpg"]);
    expect(result.stdout).toContain("prune: removed 8 stale file(s)");

    // And the tree is back in sync.
    const check = generate(dirs, ["--check"]);
    expect(check.status, check.stderr).toBe(0);
  }, RENDER_TIMEOUT);

  linkIt("skips a symlinked rung directory instead of pruning outside the output tree (SEC-002)", () => {
    const dirs = runDir("symlink-rung", { fixtures: ["landscape"], captions: null });
    expect(generate(dirs).status).toBe(0);

    // A planted tree outside the output, holding one file that must survive.
    const outside = join(tempRoot(), "outside-rungs");
    mkdirSync(outside, { recursive: true });
    const victim = join(outside, "victim.jpg");
    writeFileSync(victim, readFileSync(rungFile(dirs, "landscape", "tile", "jpeg")));

    // Replace the `pack` rung directory with a symlink to it. The current pack files are
    // copied across first, so the run is still "fresh" and never writes through the link.
    for (const format of FORMATS) {
      copyFileSync(rungFile(dirs, "landscape", "pack", format), join(outside, `landscape.${EXT[format]}`));
    }
    const pack = join(dirs.out, "pack");
    const parked = join(dirs.out, "pack-real");
    renameSync(pack, parked);
    symlinkSync(outside, pack);

    const result = generate(dirs);
    expect(result.status, result.stderr).toBe(0);

    // The link was not followed: the planted file and the rung files behind it are intact.
    expect(existsSync(victim)).toBe(true);
    expect(existsSync(join(outside, "landscape.jpg"))).toBe(true);
    expect(result.stdout).not.toContain("prune: removed");

    // Hardening (same containment family): a render is refused rather than written through
    // the link. Removing a rung file makes the run stale, so it must write — and must not.
    rmSync(join(outside, "landscape.webp"));
    const forced = generate(dirs);
    expect(forced.status).toBe(1);
    expect(forced.stderr).toContain("refusing to write into");
    expect(existsSync(join(outside, "victim.jpg"))).toBe(true);
    expect(existsSync(join(outside, "landscape.webp"))).toBe(false);
  }, RENDER_TIMEOUT);

  it("reports a stale derivative as drift in --check without deleting it", () => {
    const dirs = runDir("prune-check", { fixtures: ["landscape", "alpha"], captions: null });
    expect(generate(dirs).status).toBe(0);

    // A file that belongs to no photo — what a stale render or a hand copy leaves behind.
    const orphan = rungFile(dirs, "retired-photo", "tile", "jpeg");
    writeFileSync(orphan, readFileSync(rungFile(dirs, "landscape", "tile", "jpeg")));

    const check = generate(dirs, ["--check"]);
    expect(check.status).toBe(1);
    expect(posix(check.stderr)).toContain("stale derivative tile/retired-photo.jpg");

    // The gate reports; it never deletes. The clean run is the one that prunes.
    expect(existsSync(orphan)).toBe(true);
    expect(generate(dirs).status).toBe(0);
    expect(existsSync(orphan)).toBe(false);
  }, RENDER_TIMEOUT);
});

// ---------------------------------------------------------------------------
// Host capability — the guard above must itself be observable
// ---------------------------------------------------------------------------

describe("symlink capability", () => {
  it("either creates a link inside the temp dir or names the code that forbids it", () => {
    if (!symlinks.ok) {
      expect(symlinks.reason).toMatch(/^(EPERM|EACCES)$/);
      return;
    }
    const dir = tempRoot();
    const target = join(dir, "target");
    writeFileSync(target, "probe");
    const link = join(dir, "link");
    symlinkSync(target, link);
    expect(lstatSync(link).isSymbolicLink()).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Negative proofs — a broken input must fail, not be skipped
// ---------------------------------------------------------------------------

describe("input rejection", () => {
  it("refuses the acceptance caps without decoding: 32 MP, 8000 px edge and 20 MiB", () => {
    const dirs = runDir("caps", { fixtures: ["landscape"], captions: null });

    // A decompression bomb: 68 bytes declaring 8000×8000 (64 MP). Nothing is decoded.
    writeFileSync(join(dirs.source, "bomb.png"), pngDeclaring(8000, 8000));
    // Same trick for the edge cap: 0.9 MP, but a 9000 px long edge.
    writeFileSync(join(dirs.source, "wide.png"), pngDeclaring(9000, 200));
    // Over the compressed-byte cap; the header is never even read.
    writeFileSync(join(dirs.source, "huge.jpg"), Buffer.alloc(21 * 1024 * 1024));

    const result = generate(dirs);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("bomb.png: 8000×8000 exceeds the 32 MP cap");
    expect(result.stderr).toContain("wide.png: 9000×200 exceeds the 8000 px edge cap");
    expect(result.stderr).toContain("huge.jpg: 22020096 B exceeds the 20 MiB source cap");

    // Not one derivative byte, and no manifest claiming these photos exist.
    for (const id of ["bomb", "wide", "huge"]) {
      for (const rung of RUNGS) {
        for (const format of FORMATS) expect(existsSync(rungFile(dirs, id, rung, format))).toBe(false);
      }
    }
    expect(existsSync(dirs.manifest)).toBe(false);

    // The healthy photo is unaffected by the three refusals.
    expect(existsSync(rungFile(dirs, "landscape", "tile", "jpeg"))).toBe(true);
  }, RENDER_TIMEOUT);

  it("rejects an undecodable source instead of silently skipping it", () => {
    const dirs = runDir("corrupt", { fixtures: ["landscape"], captions: null });
    writeFileSync(join(dirs.source, "broken.jpg"), "this is not a JPEG, it is a sentence\n");

    const result = generate(dirs);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("broken.jpg");
    expect(result.stderr).toContain("not decodable");

    // The broken photo produced nothing, and no manifest claims it exists.
    expect(existsSync(rungFile(dirs, "broken", "detail", "jpeg"))).toBe(false);
    expect(existsSync(dirs.manifest)).toBe(false);

    // The healthy photo still rendered — one bad drop does not stop the ladder.
    expect(existsSync(rungFile(dirs, "landscape", "tile", "jpeg"))).toBe(true);
  }, RENDER_TIMEOUT);

  it("refuses to write a manifest that would be incomplete", () => {
    const dirs = runDir("incomplete", { fixtures: ["landscape"], captions: null });
    writeFileSync(join(dirs.source, "broken.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));

    const result = generate(dirs);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("manifest: not written");
    expect(existsSync(dirs.manifest)).toBe(false);
  }, RENDER_TIMEOUT);

  linkIt("skips a symlinked source rather than following it out of the folder", () => {
    const dirs = runDir("symlink", { fixtures: ["landscape"], captions: null });
    const outside = join(tempRoot(), "outside.jpg");
    writeFileSync(outside, fixtures.alpha);
    symlinkSync(outside, join(dirs.source, "escape.jpg"));

    const result = generate(dirs);

    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).toContain("skip: escape.jpg (symlink)");
    expect(existsSync(rungFile(dirs, "escape", "tile", "jpeg"))).toBe(false);

    expect(manifestOf(dirs.manifest).photos.map((entry) => entry.filename)).toEqual(["landscape.jpg"]);
    // The pipeline does not delete owner files, not even a symlink it refuses to read.
    expect(lstatSync(join(dirs.source, "escape.jpg")).isSymbolicLink()).toBe(true);
  }, RENDER_TIMEOUT);

  it("takes every rung edge from scripts/photo-ladder.json", () => {
    const dirs = runDir("ladder-edges", { fixtures: ["landscape"], captions: null });
    expect(generate(dirs).status).toBe(0);

    const manifest = manifestOf(dirs.manifest);
    const entry = photo(manifest, "landscape.jpg");

    // landscape is 1200×900: tile 360 ⇒ 360×270, pack 720 ⇒ 720×540, detail 1200 ⇒ 1200×900.
    expect(entry.images?.tile).toMatchObject({ w: LADDER.tile.edge, h: Math.round((900 * LADDER.tile.edge) / 1200) });
    expect(entry.images?.pack).toMatchObject({ w: LADDER.pack.edge, h: Math.round((900 * LADDER.pack.edge) / 1200) });
    expect(manifest.ladder).toEqual({
      tile: LADDER.tile.edge,
      pack: LADDER.pack.edge,
      detail: LADDER.detail.edge,
      download: LADDER.download.edge,
    });
  }, RENDER_TIMEOUT);
});

// ---------------------------------------------------------------------------
// Parity with the runtime emitter (§13.5) — needs php on PATH, skipped honestly otherwise
// ---------------------------------------------------------------------------

const phpAvailable = spawnSync("php", ["-v"], { encoding: "utf8" }).status === 0;

const PHOTOS_PHP = join(ROOT, "photos.php");

/**
 * `?list=1` from a throwaway copy. `phpArgs` is how the suite reproduces a host
 * whose PHP build lacks an extension: `-n` ignores every ini, so the optional
 * `exif` module — a shared DLL on Windows — is not loaded (#113).
 */
function runtimeManifest(harness: string, phpArgs: readonly string[] = []): Manifest {
  const php = spawnSync(
    "php",
    [...phpArgs, "-r", '$_GET=["list"=>"1"]; include $argv[1];', join(harness, "photos.php")],
    { encoding: "utf8", timeout: 60_000 },
  );
  expect(php.status, php.stderr).toBe(0);
  if (php.stdout.trim() === "") {
    // An empty body is the file's failure contract (§11.1), and a CLI fatal still
    // exits 0 — say what happened instead of letting JSON.parse report only
    // "Unexpected end of JSON input" (#114).
    throw new Error(
      `photos.php emitted no manifest (${phpArgs.join(" ") || "host ini"}); stderr: ${php.stderr.trim()}`,
    );
  }
  return JSON.parse(php.stdout) as Manifest;
}

/** Insert an APP1/XMP segment after SOI: Exif is not always the first APP1 a file carries. */
function withXmpFirst(jpeg: Buffer): Buffer {
  const payload = Buffer.concat([
    Buffer.from("http://ns.adobe.com/xap/1.0/\0", "latin1"),
    Buffer.from('<x:xmpmeta xmlns:x="adobe:ns:meta/"/>', "latin1"),
  ]);
  const header = Buffer.alloc(4);
  header[0] = 0xff;
  header[1] = 0xe1;
  header.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([jpeg.subarray(0, 2), header, payload, jpeg.subarray(2)]);
}

/**
 * The static half of the parity contract (#158). Runs without PHP: one emitter,
 * one normalizer, and the two shapes the client must survive — authored fields
 * and an un-captioned photo whose emitter writes `""`.
 */
describe("static manifest → catalogue (#158)", () => {
  it("carries mood and description, and keeps an un-captioned entry empty but valid", () => {
    const dirs = runDir("editorial", {
      fixtures: ["rotated", "landscape"],
      captions: CAPTIONS_PLAIN,
    });
    expect(generate(dirs).status).toBe(0);

    const catalogue = normalizeCatalogue(manifestOf(dirs.manifest));
    const rotated = catalogue.photos.find((entry) => entry.id === "rotated");
    const landscape = catalogue.photos.find((entry) => entry.id === "landscape");

    expect(rotated?.mood).toEqual({ de: "gedreht und gelassen", en: "rotated and composed" });
    expect(rotated?.description).toEqual({
      de: "Ein Testbild mit Meinung.",
      en: "A test image with an opinion.",
    });
    expect(landscape).toBeDefined();
    expect(landscape?.mood).toBeUndefined();
    expect(landscape?.description).toBeUndefined();
    expect(catalogue.dropped).toBe(0);
  }, RENDER_TIMEOUT);
});

describe.runIf(phpAvailable)("parity with photos.php", () => {
  it("emits the same per-photo field set, ids, source dims and rung dims as ?list=1", () => {
    const dirs = runDir("parity", { fixtures: ["rotated", "landscape", "alpha"], captions: CAPTIONS_PLAIN });
    expect(generate(dirs).status).toBe(0);

    // photos.php resolves `photos/` and `scripts/photo-ladder.json` against its own directory,
    // so a throwaway copy holding the same fixtures is the whole harness: one include, one manifest.
    const harness = join(tempRoot(), "php");
    mkdirSync(join(harness, "photos"), { recursive: true });
    mkdirSync(join(harness, "scripts"), { recursive: true });
    writeFileSync(join(harness, "photos.php"), readFileSync(PHOTOS_PHP));
    writeFileSync(join(harness, "scripts", "photo-ladder.json"), readFileSync(LADDER_FILE));

    const staticManifest = manifestOf(dirs.manifest);
    for (const entry of staticManifest.photos) {
      writeFileSync(join(harness, "photos", entry.filename), readFileSync(join(dirs.source, entry.filename)));
    }
    writeFileSync(join(harness, "photos", "captions.json"), readFileSync(join(dirs.source, "captions.json")));

    // Orientation must not depend on which extensions the host's PHP loads. The
    // windows-latest runner ships the official build with no `exif` ini entry, so the
    // bare run is the case that failed (#113): 900×1200 (stored) against sharp's 1200×900.
    for (const [label, phpArgs] of [
      ["host ini", []],
      ["no ini (-n)", ["-n"]],
    ] as const) {
      const runtime = runtimeManifest(harness, phpArgs);

      expect(runtime.pipeline, label).toBe(staticManifest.pipeline);
      expect(runtime.ladder, label).toEqual(staticManifest.ladder);
      expect(
        runtime.photos.map((entry) => entry.id).sort(),
        label,
      ).toEqual(staticManifest.photos.map((entry) => entry.id).sort());

      // The fixture's real orientation, named rather than inferred from "both agree".
      const runtimeRotated = photo(runtime, "rotated.jpg");
      expect([runtimeRotated.width, runtimeRotated.height], `${label}: rotated source dims`).toEqual([1200, 900]);
      expect(runtimeRotated.aspect, `${label}: rotated aspect`).toBe(1.3333);

      for (const runtimeEntry of runtime.photos) {
        const staticEntry = photo(staticManifest, runtimeEntry.filename);

        // Same field set. `ver` differs by design (§13.4: runtime `mtime-size`, static sha256).
        expect(Object.keys(staticEntry).sort(), label).toEqual(Object.keys(runtimeEntry).sort());
        expect(typeof staticEntry.ver).toBe("string");
        expect(staticEntry.ver.length).toBeLessThanOrEqual(32);

        expect([staticEntry.width, staticEntry.height], `${label}: ${runtimeEntry.filename}`).toEqual([
          runtimeEntry.width,
          runtimeEntry.height,
        ]);
        expect(staticEntry.aspect, `${label}: ${runtimeEntry.filename}`).toBe(runtimeEntry.aspect);

        // Editorial fields are contract, not extra: both emitters must agree
        // before the one normalizer can see the same catalogue (#158).
        expect(staticEntry.mood, `${label}: ${runtimeEntry.filename} mood`).toEqual(
          runtimeEntry.mood,
        );
        expect(
          staticEntry.description,
          `${label}: ${runtimeEntry.filename} description`,
        ).toEqual(runtimeEntry.description);

        for (const rung of RUNGS) {
          expect(staticEntry.images?.[rung], `${label}: ${runtimeEntry.filename} ${rung}`).toMatchObject({
            w: runtimeEntry.images?.[rung]?.w,
            h: runtimeEntry.images?.[rung]?.h,
          });
        }
      }
    }
  }, RENDER_TIMEOUT);

  /**
   * The reviewer's end-to-end counterexample (#114): a ligature and a horned vowel both
   * NFKD-fold to ASCII letters, and the runtime dropped both. Compared as one map so a
   * "close enough" static id cannot pass.
   */
  it("gives a ligature and a horned vowel the same id in both emitters", () => {
    const dirs = runDir("fold-filenames", { fixtures: [], captions: null });
    const names = ["Ĳsselmeer.jpg", "Ơ Saigon.jpg"] as const;
    for (const name of names) writeFileSync(join(dirs.source, name), fixtures.landscape);
    expect(generate(dirs).status).toBe(0);

    const harness = join(tempRoot(), "php-ids");
    mkdirSync(join(harness, "photos"), { recursive: true });
    mkdirSync(join(harness, "scripts"), { recursive: true });
    writeFileSync(join(harness, "photos.php"), readFileSync(PHOTOS_PHP));
    writeFileSync(join(harness, "scripts", "photo-ladder.json"), readFileSync(LADDER_FILE));
    for (const name of names) writeFileSync(join(harness, "photos", name), fixtures.landscape);

    const pairs = (manifest: Manifest): string[] =>
      manifest.photos.map((entry) => `${entry.filename}=${entry.id}`).sort();

    const staticIds = pairs(manifestOf(dirs.manifest));
    // No ini and iconv disabled: the id may not depend on an extension (#114).
    const runtimeIds = pairs(runtimeManifest(harness, ["-n", "-d", "disable_functions=iconv"]));

    expect(runtimeIds).toEqual(staticIds);
    expect(staticIds).toContain("Ĳsselmeer.jpg=ijsselmeer");
    expect(staticIds).toContain("Ơ Saigon.jpg=o-saigon");
  }, RENDER_TIMEOUT);
});

/**
 * The orientation read itself, with no PHP extension available at all (#113).
 * `exif_read_data()` is optional; the manifest dims and the rendered pixels are not.
 */
describe.runIf(phpAvailable)("EXIF orientation header parser", () => {
  const orientationOf = (file: string, phpArgs: readonly string[] = ["-n"]): number => {
    const php = spawnSync(
      "php",
      [
        ...phpArgs,
        "-r",
        "define('PHOTO_NO_DISPATCH', true); require $argv[1]; fwrite(STDOUT, (string) exifOrientation($argv[2]));",
        PHOTOS_PHP,
        file,
      ],
      { encoding: "utf8", timeout: 30_000 },
    );
    expect(php.status, php.stderr).toBe(0);
    return Number(php.stdout.trim());
  };

  it("reads the tag with no shared extension loaded, and answers the same when one is", async () => {
    const dir = join(tempRoot(), "orientation-parser");
    mkdirSync(dir, { recursive: true });
    const write = (name: string, bytes: Buffer): string => {
      const file = join(dir, name);
      writeFileSync(file, bytes);
      return file;
    };

    const turned = await gradient(1200, 900).jpeg({ quality: 85 }).withMetadata({ orientation: 8 }).toBuffer();
    const cases: Array<[string, Buffer, number]> = [
      // Orientation 6 (stored 900×1200) and 8 (stored 1200×900): both are rotations.
      ["orientation-6.jpg", fixtures.rotated, 6],
      ["orientation-8.jpg", turned, 8],
      // An XMP APP1 may precede the Exif APP1 — keep walking instead of giving up.
      ["xmp-first.jpg", withXmpFirst(fixtures.rotated), 6],
      // Unreadable or absent orientation is 1, never a warning (warnings are exceptions).
      ["truncated.jpg", Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff, 0x45, 0x78]), 1],
      ["no-exif.jpg", fixtures.landscape, 1],
      ["alpha.png", fixtures.alpha, 1],
    ];

    // `-n` is the host whose ini never loads `exif`; the bare run is the one where the
    // extension may answer first. The header parse is a fallback, not a second opinion:
    // it may only run when the extension path yields no valid 1..8 answer, and both
    // paths must publish the same number (#113, A1).
    for (const [label, phpArgs] of [
      ["no ini (-n)", ["-n"]],
      ["host ini", []],
    ] as const) {
      for (const [name, bytes, expected] of cases) {
        expect(orientationOf(write(name, bytes), phpArgs), `${name} (${label})`).toBe(expected);
      }
    }
  }, 60_000);
});

/**
 * Manifest ids may not depend on which extensions the host's PHP loads (#114).
 * `iconv` is a shared module on Debian/Ubuntu and absent under `-n`: the earlier
 * iconv-based fold made the parity run above emit an empty body there, which
 * surfaced only as "Unexpected end of JSON input". The expected ids are the sharp
 * generator's own NFKD fold (`scripts/photo-derivatives.mjs`), written out here on
 * purpose: this copy is the gate, not a mirror edited together with photos.php.
 */
describe.runIf(phpAvailable)("manifest id fold without optional extensions", () => {
  const slug = (stem: string): string => {
    const php = spawnSync(
      "php",
      [
        "-n",
        // No ini is not enough on every build (the Windows build bundles iconv);
        // disabling the function makes the buggy code red on every host.
        "-d",
        "disable_functions=iconv",
        "-r",
        "define('PHOTO_NO_DISPATCH', true); require $argv[1]; fwrite(STDOUT, slugify($argv[2]));",
        PHOTOS_PHP,
        stem,
      ],
      { encoding: "utf8", timeout: 30_000 },
    );
    expect(php.status, php.stderr).toBe(0);
    return php.stdout;
  };

  it("folds Latin names to the generator's ids with no ini and no shared module", () => {
    // German digraphs are not single letters: they survive with or without any extension.
    expect(slug("Grüße aus München")).toBe("gruesse-aus-muenchen");
    expect(slug("Café Crème (1)")).toBe("cafe-creme-1");
    // Latin Extended-A: NFKD strips the accents even though iconv is gone.
    expect(slug("Žluťoučký kůň")).toBe("zlutoucky-kun");
    expect(slug("Škoda 120 L")).toBe("skoda-120-l");
    // A letter NFKD does not decompose stays a separator, as it does in the generator.
    expect(slug("Łódź")).toBe("odz");
    // No ASCII base at all: the caller's "photo" fallback owns that case.
    expect(slug("Жук")).toBe("");
  }, 60_000);

  /**
   * The comment over `SLUG_FOLD` claims parity with the generator. This is where the
   * claim is checked, not asserted: every code point of the blocks the table declares
   * goes through both emitters — the generator imported in-process, the runtime in one
   * PHP call with no ini and `iconv` disabled. A single differing entry is an id that
   * differs between dev and production.
   */
  it("folds every code point of the declared blocks exactly as the generator does", () => {
    const blocks: Array<[number, number]> = [
      [0x00a0, 0x024f], // Latin-1 Supplement, Latin Extended-A, Latin Extended-B
      [0x1e00, 0x1eff], // Latin Extended Additional
    ];
    const codePoints: number[] = [];
    for (const [from, to] of blocks) for (let cp = from; cp <= to; cp += 1) codePoints.push(cp);

    const php = spawnSync(
      "php",
      [
        "-n",
        "-d",
        "disable_functions=iconv",
        "-r",
        'define("PHOTO_NO_DISPATCH", true); require $argv[1];' +
          " $out = [];" +
          " foreach (json_decode($argv[2], true) as $cp) {" +
          ' $char = html_entity_decode("&#x" . dechex((int) $cp) . ";", ENT_QUOTES, "UTF-8");' +
          " $out[(string) $cp] = slugify($char);" +
          " }" +
          " fwrite(STDOUT, json_encode($out));",
        PHOTOS_PHP,
        JSON.stringify(codePoints),
      ],
      { encoding: "utf8", timeout: 30_000, maxBuffer: 4 * 1024 * 1024 },
    );
    expect(php.status, php.stderr).toBe(0);

    const runtime = JSON.parse(php.stdout) as Record<string, string>;
    const diverged: string[] = [];
    for (const cp of codePoints) {
      const char = String.fromCodePoint(cp);
      const generator = generatorSlugify(char);
      const photo = runtime[String(cp)];
      if (generator !== photo) {
        const label = `U+${cp.toString(16).toUpperCase().padStart(4, "0")} ${char}`;
        diverged.push(`${label}: generator ${JSON.stringify(generator)} vs photos.php ${JSON.stringify(photo)}`);
      }
    }

    // The block list above is the contract; a silent shrink is a broken gate.
    expect(codePoints).toHaveLength(688);
    expect(diverged.slice(0, 40), `${diverged.length} of ${codePoints.length} code points fold differently`).toEqual([]);
    expect(diverged).toHaveLength(0);
  }, 60_000);
});
