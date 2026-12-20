/**
 * Gate 9: bundle bytes, the build identity, the image ledger and fixture parity.
 * Fixtures are generated in a temp directory so a case can be as large, stale or
 * drifted as the assertion needs.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

const REPO = fileURLToPath(new URL("../..", import.meta.url));
const SCRIPT = join(REPO, "scripts/budget-check.mjs");
const BUDGETS = join(REPO, "tests/fixtures/image-budgets.json");

const roots: string[] = [];

interface BuildOptions {
  readonly js?: { file: string; gzip: number }[];
  readonly css?: { file: string; gzip: number }[];
  readonly version?: string;
  readonly reportHash?: string;
  readonly source?: string;
  readonly budgets?: string;
}

function write(path: string, body: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, body);
}

function fixture(options: BuildOptions = {}): { dist: string; size: string; budgets: string } {
  const root = mkdtempSync(join(tmpdir(), "elsa-budget-"));
  roots.push(root);
  const dist = join(root, "dist");
  const version = options.version ?? "abc123";
  write(join(dist, "index.html"), `<!doctype html><html data-version="${version}"><body></body></html>`);
  for (const chunk of options.js ?? [{ file: "assets/index-abc.js", gzip: 61_000 }]) {
    write(join(dist, chunk.file), options.source ?? "console.log(1);");
  }
  for (const chunk of options.css ?? []) write(join(dist, chunk.file), "body{}");
  const size = join(root, "size.json");
  writeFileSync(
    size,
    JSON.stringify({
      buildHash: options.reportHash ?? version,
      chunks: [...(options.js ?? [{ file: "assets/index-abc.js", gzip: 61_000 }]), ...(options.css ?? [])],
    }),
  );
  const budgets = join(root, "image-budgets.json");
  writeFileSync(budgets, options.budgets ?? readFileSync(BUDGETS, "utf8"));
  return { dist, size, budgets };
}

function run(input: { dist: string; size: string; budgets: string }) {
  return spawnSync(process.execPath, [SCRIPT, input.dist, input.size, input.budgets], {
    encoding: "utf8",
  });
}

afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

describe("budget check", () => {
  it("passes the target warning and reports both totals", () => {
    const result = run(fixture());
    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(/JS 61000 \/ 100000 B/);
    expect(result.stderr).toMatch(/over the 60000 B target/);
  });

  it("fails an over-cap JS chunk naming the file and the number", () => {
    const result = run(
      fixture({ js: [{ file: "assets/big-chunk.js", gzip: 101_000 }] }),
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/JS gzip 101000 B over 100000 B \(assets\/big-chunk\.js\)/);
  });

  it("fails a CSS bundle over 30 000 B", () => {
    const result = run(fixture({ css: [{ file: "assets/index.css", gzip: 30_001 }] }));
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/CSS gzip 30001 B over 30000 B/);
  });

  it("fails a stale report whose build hash differs from data-version", () => {
    const result = run(fixture({ version: "abc123", reportHash: "def456" }));
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/size\.json buildHash def456 does not match data-version abc123/);
  });

  it("fails a shipped original reference and names the file", () => {
    const result = run(
      fixture({ source: 'const src = "/photos/elsa-01.jpg";' }),
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/original photo reference in .*index-abc\.js: \/photos\/elsa-01\.jpg/);
  });

  it("fails a drifted image-budget fixture", () => {
    const drifted = JSON.parse(readFileSync(BUDGETS, "utf8"));
    drifted.renditions.tile.jpeg += 1;
    const result = run(fixture({ budgets: JSON.stringify(drifted) }));
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/has drifted from LIMITS/);
  });
});
