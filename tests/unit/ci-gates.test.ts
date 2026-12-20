import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const script = fileURLToPath(new URL("../../scripts/ci-gates.mjs", import.meta.url));
const repo = fileURLToPath(new URL("../..", import.meta.url));

type Fixture = {
  gates?: unknown;
  scripts?: Record<string, string>;
  workflow?: string;
};

const dirs: string[] = [];

function fixture({ gates, scripts = { canon: "node canon.mjs" }, workflow }: Fixture): string {
  const dir = mkdtempSync(join(tmpdir(), "ci-gates-"));
  dirs.push(dir);
  mkdirSync(join(dir, ".github", "workflows"), { recursive: true });
  writeFileSync(
    join(dir, ".github", "gates.json"),
    JSON.stringify(gates ?? { enforced: [{ id: "canon", script: "canon" }], pending: [] }),
  );
  writeFileSync(join(dir, "package.json"), JSON.stringify({ scripts }));
  writeFileSync(
    join(dir, ".github", "workflows", "ci.yml"),
    workflow ?? "steps:\n  - run: npm run canon\n",
  );
  return dir;
}

function run(root: string) {
  return spawnSync(process.execPath, [script, root], { encoding: "utf8" });
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("gate manifest", () => {
  it("passes when every enforced gate has a script and a CI step", () => {
    const result = run(fixture({}));
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("1 enforced (canon)");
  });

  it("fails when a declared script was deleted", () => {
    const result = run(fixture({ scripts: {}, workflow: "steps:\n  - run: npm run canon\n" }));
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('no script "canon"');
  });

  it("fails when the CI step is missing", () => {
    const result = run(fixture({ workflow: "steps:\n  - run: echo skipped\n" }));
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("has no bare");
  });

  it("fails on --if-present, the original false-green", () => {
    const result = run(fixture({ workflow: "steps:\n  - run: npm run --if-present canon\n" }));
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("--if-present");
  });

  // Both cases spawn the gate once per value. Five seconds is the unit default and
  // is not enough on a Windows host while twenty suites run in parallel (the canon
  // project sets the same guard for the same reason); a hang still fails the test.
  it("fails on continue-on-error, in any casing or expression form", () => {
    for (const value of ["true", "True", "${{ true }}", "true # flaky until #24"]) {
      const result = run(
        fixture({
          workflow: `steps:\n  - run: npm run canon\n    continue-on-error: ${value}\n`,
        }),
      );
      expect(result.status, value).toBe(1);
      expect(result.stderr).toContain("continue-on-error");
    }
  }, 30_000);

  it("fails when a gate step is gated on `if: false`, in any casing", () => {
    for (const value of ["false", "False", "${{ false }}", "false # disabled"]) {
      const result = run(
        fixture({ workflow: `steps:\n  - run: npm run canon\n    if: ${value}\n` }),
      );
      expect(result.status, value).toBe(1);
      expect(result.stderr).toContain("if: false");
    }
  }, 30_000);

  it("fails on `|| exit 0`", () => {
    const result = run(
      fixture({ workflow: "steps:\n  - run: npm run canon || exit 0\n" }),
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("exit 0");
  });

  it("fails on `|| :` even with a redirect before it", () => {
    const result = run(
      fixture({ workflow: "steps:\n  - run: npm run canon 2>/dev/null || :\n" }),
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("|| true");
  });

  it("does not accept a step whose name mentions the gate", () => {
    const result = run(
      fixture({ workflow: "steps:\n  - name: npm run canon\n    run: echo skipped\n" }),
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("has no bare");
  });

  it("fails when a gate is piped through a redirect and tee", () => {
    const result = run(
      fixture({ workflow: "steps:\n  - run: npm run canon 2>&1 | tee canon.log\n" }),
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("pipes a gate");
  });

  it("fails when a gate is piped through another command", () => {
    const result = run(
      fixture({ workflow: "steps:\n  - run: npm run canon | tee canon.log\n" }),
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("pipes a gate");
  });

  it("fails when a CI step names a script that does not exist", () => {
    const result = run(
      fixture({ workflow: "steps:\n  - run: npm run canon\n  - run: npm run ghost\n" }),
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('ci.yml runs "npm run ghost" but package.json has no script "ghost"');
  });

  it("fails when a pending gate names no issue", () => {
    const result = run(
      fixture({
        gates: { enforced: [{ id: "canon", script: "canon" }], pending: [{ id: "pwa" }] },
      }),
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("must name an open issue");
  });

  it("fails when a gate is both enforced and pending", () => {
    const result = run(
      fixture({
        gates: {
          enforced: [{ id: "canon", script: "canon" }],
          pending: [{ id: "canon", issue: 1 }],
        },
      }),
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("both enforced and pending");
  });
});

describe("this repository's manifest", () => {
  const manifest = JSON.parse(readFileSync(join(repo, ".github", "gates.json"), "utf8")) as {
    enforced: { id: string; script: string }[];
  };

  // #105 + #99: both gates passed transitively (canon-self-test / test:unit) for a
  // while, which is enforcement nobody can name in the Actions UI. Pinning the ids
  // here means deleting the entry — not only the step — turns a test red.
  it("declares art bible parity and the font budget as enforced named gates", () => {
    expect(manifest.enforced).toEqual(
      expect.arrayContaining([
        { id: "bible-tokens-parity", script: "gate:parity" },
        { id: "font-budget", script: "gate:fonts" },
      ]),
    );
  });

  it("backs every declared gate with a bare ci.yml step on the real tree", () => {
    const result = run(repo);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("bible-tokens-parity");
    expect(result.stdout).toContain("font-budget");
  });
});
