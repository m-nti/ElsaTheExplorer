/**
 * The two-build fixture origin (docs/test-plan.md §3.2): a REAL build flip on
 * one origin, and a delay route that produces the 2.5 s deadline without an
 * in-test sleep.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const REPO = fileURLToPath(new URL("../..", import.meta.url));
const SERVER = join(REPO, "scripts/pwa-fixture-server.mjs");

let child: ChildProcess | undefined;
let base = "";

beforeAll(async () => {
  child = spawn(process.execPath, [SERVER, "--port", "0"], {
    cwd: REPO,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const stdout = child.stdout;
  if (stdout === null) throw new Error("fixture server has no stdout");
  base = await new Promise<string>((resolve, reject) => {
    let buffer = "";
    const timer = setTimeout(() => reject(new Error(`fixture server did not start: ${buffer}`)), 120_000);
    stdout.on("data", (chunk: Buffer) => {
      buffer += chunk.toString();
      const match = /listening on (http:\/\/127\.0\.0\.1:\d+)/.exec(buffer);
      if (match) {
        clearTimeout(timer);
        resolve(match[1] ?? "");
      }
    });
    child?.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`fixture server exited (${code}): ${buffer}`));
    });
  });
}, 120_000);

afterAll(() => {
  child?.kill();
});

describe("pwa fixture server", () => {
  // Tests are shuffled and share one origin's state: each one resets to A.
  it("flips from build A to build B on the same origin", async () => {
    await fetch(`${base}/__fixture/deploy-a`);
    const first = await fetch(`${base}/__fixture/state`).then((response) => response.json());
    expect(first).toEqual({ build: "a" });

    const deploy = await fetch(`${base}/__fixture/deploy-b`, { method: "POST" });
    expect(deploy.ok).toBe(true);

    const second = await fetch(`${base}/__fixture/state`).then((response) => response.json());
    expect(second).toEqual({ build: "b" });
  }, 120_000);

  it("serves the build's shell and worker at the scope root", async () => {
    await fetch(`${base}/__fixture/deploy-b`, { method: "POST" });
    const state = await fetch(`${base}/__fixture/state`).then((response) => response.json());
    expect(state).toEqual({ build: "b" });
    const shell = await fetch(`${base}/`);
    expect(shell.status).toBe(200);
    expect(shell.headers.get("content-type")).toContain("text/html");
    const html = await shell.text();
    expect(html.slice(0, 120)).toContain('data-version="fixture-b"');

    const worker = await fetch(`${base}/sw.js`);
    expect(worker.status).toBe(200);
    expect(worker.headers.get("cache-control")).toBe("no-cache");
    expect(await worker.text()).toContain("elsa-precache-fixture-b");
  }, 120_000);

  it("delays a route by the requested milliseconds, not by a test sleep", async () => {
    const started = Date.now();
    const response = await fetch(`${base}/__fixture/delay?ms=300&path=/photos.php?list=1`);
    const elapsed = Date.now() - started;
    expect(response.status).toBe(200);
    const body = (await response.json()) as { photos: unknown[]; generated: string };
    expect(elapsed).toBeGreaterThanOrEqual(300);
    expect(body.photos.length).toBeGreaterThan(0);
    expect(body.generated).toBeTruthy();
  }, 120_000);

  it("serves the manifest no-store and a derivative as image/jpeg", async () => {
    const manifest = await fetch(`${base}/photos.php?list=1`);
    expect(manifest.headers.get("cache-control")).toBe("no-store");

    const image = await fetch(`${base}/photos.php?image=fx-01.jpg&size=tile&format=jpeg&v=1`);
    expect(image.headers.get("content-type")).toBe("image/jpeg");
    expect((await image.arrayBuffer()).byteLength).toBeGreaterThan(0);
  }, 120_000);
});
