/**
 * Gate 10a: the precache and worker byte budgets, the build identity, and the
 * precache manifest's completeness (docs/test-plan.md §8.1 gate 10).
 *
 * Fixtures are generated in a temp directory: the over-budget cases need
 * incompressible bytes, and committing half a megabyte of noise to prove a byte
 * gate would be worse than generating it.
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

const REPO = fileURLToPath(new URL("../..", import.meta.url));
const GATE = join(REPO, "scripts/pwa-gate.mjs");

const roots: string[] = [];

/** Incompressible content: a byte budget is only proved by bytes that stay bytes. */
function pseudoRandom(bytes: number): string {
  return randomBytes(bytes).toString("base64");
}

interface BuildOptions {
  readonly version?: string | null;
  readonly cacheHash?: string;
  readonly urls?: readonly string[];
  readonly swBytes?: number;
  readonly assetBytes?: number;
  readonly missingUrl?: string;
}

function makeBuild(options: BuildOptions = {}): string {
  const dir = mkdtempSync(join(tmpdir(), "elsa-pwa-gate-"));
  roots.push(dir);
  mkdirSync(join(dir, "assets"), { recursive: true });

  const version = options.version === undefined ? "abc123" : options.version;
  const html =
    version === null
      ? "<!doctype html><html lang=\"de\"><body></body></html>"
      : `<!doctype html><html lang="de" data-version="${version}"><body></body></html>`;
  writeFileSync(join(dir, "index.html"), html);

  const urls = options.urls ?? ["index.html", "assets/app-abc123.js"];
  const manifestUrls = [...urls, ...(options.missingUrl ? [options.missingUrl] : [])];
  for (const url of urls) {
    if (url === "index.html") continue;
    mkdirSync(join(dir, url.split("/").slice(0, -1).join("/")), { recursive: true });
    writeFileSync(join(dir, url), pseudoRandom(options.assetBytes ?? 200));
  }

  const manifest = manifestUrls.map((url) => `{"revision":null,"url":"${url}"}`).join(",");
  const cacheName = `elsa-precache-${options.cacheHash ?? version ?? "abc123"}`;
  const filler = options.swBytes ? pseudoRandom(options.swBytes) : "";
  writeFileSync(
    join(dir, "sw.js"),
    `const CACHE="${cacheName}";const MANIFEST=[${manifest}];/*${filler}*/`,
  );
  return dir;
}

function run(dir: string) {
  return spawnSync(process.execPath, [GATE, dir], { encoding: "utf8" });
}

afterAll(() => {
  for (const dir of roots) rmSync(dir, { recursive: true, force: true });
});

describe("pwa byte gate", () => {
  it.each([
    ["over-precache", /precache \d+ B over 409600/, () => makeBuild({ assetBytes: 700_000 })],
    ["over-worker", /sw\.js \d+ B over 25600/, () => makeBuild({ swBytes: 90_000 })],
    ["no-sw", /dist\/sw\.js is missing/, () => makeBuild({ urls: ["index.html"] })],
    ["no-version", /data-version is missing/, () => makeBuild({ version: null })],
  ])("fails %s with a named reason", (_name, message, build) => {
    const dir = build();
    if (_name === "no-sw") rmSync(join(dir, "sw.js"));
    const result = run(dir);
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(message);
  });

  it("passes a clean build and prints both byte figures", () => {
    const result = run(makeBuild());
    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(/precache \d+ \/ 409600/);
    expect(result.stdout).toMatch(/sw\.js \d+ \/ 25600/);
  });

  it("fails when the precache name and data-version disagree", () => {
    const result = run(makeBuild({ version: "abc123", cacheHash: "def456" }));
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/precache name .* does not match data-version/);
  });

  it("fails when a precached URL is not on disk", () => {
    const result = run(makeBuild({ missingUrl: "assets/missing.js" }));
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/precache names a file that is not in the build: assets\/missing\.js/);
  });

  it("fails when sw.js names a URL that escapes the build root", () => {
    const result = run(makeBuild({ urls: ["index.html", "../outside.js"] }));
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/unsafe precache path/);
  });
});
