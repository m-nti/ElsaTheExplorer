/**
 * Guards around `scripts/deploy-ionos.sh` (ticket #62).
 *
 * A deploy is a stop condition, so nothing here uploads: the suite drives the
 * real script inside a hermetic fixture repository and replaces `lftp` with a
 * recorder that only logs its argv and copies the generated plan. What is under
 * test is the decision the script makes before a command would run:
 *
 * 1. **Staged, not the checkout.** The dry run builds into `dist/`, stages
 *    `release/<version>-<hash>/`, prints the exact list, and never invokes
 *    lftp. The upload plan is a fixed artefact with one `lcd` naming that stage.
 * 2. **Photos are data.** A build that emits `dist/photos/` is refused before a
 *    stage exists, and the plan may carry no `photos/` path but the deny file.
 * 3. **The typed confirmation is exact.** `ehren-elsa` (the v1 directory), an
 *    empty line and any other answer exit non-zero without an lftp invocation.
 * 4. **Strict host key and netrc-only credentials.** A missing/unknown host key
 *    and a missing/unsafe `~/.netrc` fail closed, before the build.
 *
 * The fixture copies the real script, `check.sh` and `check.ps1`, so the tests
 * exercise the code that ships and the credential policy that already exists;
 * faking either would test a different deploy.
 */
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import {
  FIXTURE_STEP_TIMEOUT_MS,
  FIXTURE_TEST_BUDGET_MS,
  findPosixShell,
  gitEnv,
  runGit,
  samePath,
} from "./support/git-fixture";

const REPO = fileURLToPath(new URL("../..", import.meta.url));
const DEPLOY = join(REPO, "scripts/deploy-ionos.sh");
const CHECK_SH = join(REPO, "docs/cross-machine/ionos/check.sh");
const CHECK_PS1 = join(REPO, "docs/cross-machine/ionos/check.ps1");

const shell = findPosixShell();
const shellReason = shell === null ? "no POSIX shell (sh or bash) on this host" : null;
const sshKeygen = spawnSync("ssh-keygen", ["-h"], { encoding: "utf8" }).error === undefined;
const uploadReason =
  shellReason ?? (sshKeygen ? null : "ssh-keygen is not installed, so a known_hosts fixture cannot be built");

if (shellReason !== null) console.warn(`[deploy-ionos] guard tests skipped — ${shellReason}`);
else if (!sshKeygen) console.warn(`[deploy-ionos] upload-path tests skipped — ${uploadReason}`);

/**
 * Skip with the reason in the title instead of spawning a command that cannot exist
 * on this host. The title carries it into the report; a silent skip would look like
 * coverage that never ran.
 */
function skipWith(reason: string): typeof it {
  return ((title: string, _fn: () => void, timeout?: number) =>
    it.skip(`${title} — skipped: ${reason}`, () => {}, timeout)) as typeof it;
}

const guardIt: typeof it = shell === null ? skipWith(shellReason ?? "unknown") : it;
const uploadIt: typeof it = uploadReason === null ? it : skipWith(uploadReason);
const posixIt: typeof it = process.platform === "win32" ? skipWith("POSIX mode check") : it;
const windowsIt: typeof it =
  process.platform === "win32" ? it : skipWith("NTFS ACL check");

/**
 * Fixture roots live on an ASCII path on Windows. `Höllenmaschine` is fine for
 * Node, but a path with those bytes crosses `bash → cmd.exe → sh` through the
 * `npm.cmd`/`lftp.cmd` shims and is mangled by the console code page. On a POSIX
 * host `tmpdir()` is already ASCII.
 */
const FIXTURE_BASE = process.platform === "win32" ? "C:\\Users\\Public\\elsa-deploy-tests" : tmpdir();

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** `makeRepo`, with the fixture base above instead of the local `TMP`. */
function makeFixtureRepo(prefix: string): {
  dir: string;
  git: (...args: string[]) => { status: number | null; stdout: string; stderr: string };
} {
  mkdirSync(FIXTURE_BASE, { recursive: true });
  const made = mkdtempSync(join(FIXTURE_BASE, prefix));
  const dir = realpathSync.native(made);
  dirs.push(dir);
  const git = (...args: string[]) => runGit(dir, args);
  git("init", "-q");
  const toplevel = git("rev-parse", "--show-toplevel").stdout.trim();
  if (!samePath(toplevel, dir)) {
    throw new Error(`fixture repo is not hermetic: ${toplevel} !== ${dir}`);
  }
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "test");
  writeFileSync(join(dir, "README"), "fixture\n");
  git("add", ".");
  git("commit", "-qm", "one");
  return { dir, git };
}

/** MSYS tools accept forward slashes; Windows tools (`icacls`) get the native form. */
const posix = (path: string): string => path.replaceAll("\\", "/");

function write(path: string, body: string, mode?: number): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, body);
  if (mode !== undefined) chmodSync(path, mode);
}

interface Fixture {
  readonly dir: string;
  readonly home: string;
  readonly log: string;
  readonly planCopy: string;
  readonly npmLog: string;
}

interface FixtureOptions {
  readonly netrc?: "safe" | "missing" | "unsafe";
  readonly hostKey?: "present" | "missing" | "other";
}

/**
 * A repository shaped like this one, built by a recorder in a second.
 *
 * The fixture supplies an `npm` that records `run build` and writes a
 * release-shaped dist — hashed assets, font/icon directories, a service worker
 * and `index.html`; `FIXTURE_BUILD=photos` adds the directory the script must
 * refuse. A real `npm run build` (the app's Vite build) is the `build` gate's
 * job; here the subject is what the deploy script does *after* the build.
 */
function fixture(options: FixtureOptions = {}): Fixture {
  const { dir, git } = makeFixtureRepo("deploy-ionos-");

  write(
    join(dir, "package.json"),
    `${JSON.stringify({ name: "fixture", version: "2.0.0", private: true }, null, 2)}\n`,
  );
  write(join(dir, "photos.php"), "<?php\n// fixture manifest source\n");
  write(join(dir, "photos/.htaccess"), "# fixture deny file\n");
  write(join(dir, ".gitignore"), "dist/\nrelease/\n.fixture-home/\n");

  write(join(dir, "scripts/deploy-ionos.sh"), readFileSync(DEPLOY, "utf8"));
  write(join(dir, "docs/cross-machine/ionos/check.sh"), readFileSync(CHECK_SH, "utf8"));
  write(join(dir, "docs/cross-machine/ionos/check.ps1"), readFileSync(CHECK_PS1, "utf8"));

  git("add", ".");
  git("commit", "-qm", "fixture");

  // Everything the machine needs to fake — credentials, host key, npm and lftp —
  // lives in one ignored directory, so the fixture tree stays clean.
  const home = join(dir, ".fixture-home");
  const bin = join(home, "bin");
  mkdirSync(bin, { recursive: true });

  const build = join(bin, "build-fixture.sh");
  write(
    build,
    [
      "#!/bin/sh",
      "# The recorded build: enough shape to exercise staging and ordering.",
      'write() { mkdir -p "$(dirname "$1")"; printf "%s" "$2" > "$1"; }',
      'write dist/index.html "<!doctype html><html></html>"',
      'write dist/assets/app-abc123.js "console.log(1);"',
      'write dist/assets/app-abc123.css "body{}"',
      'write dist/fonts/chivo-latin.woff2 "font"',
      'write dist/icons/icon-192.png "icon"',
      'write dist/manifest.webmanifest "{}"',
      'if [ "${FIXTURE_BUILD:-normal}" = sw-missing ]; then :; else',
      '  if [ "${FIXTURE_BUILD:-normal}" = sw-dangling ]; then',
      `    write dist/sw.js 'self.__WB_MANIFEST=[{"url":"assets/missing.js"}]'`,
      '  else',
      `    write dist/sw.js 'self.__WB_MANIFEST=[{"url":"assets/app-abc123.js"},{"url":"index.html"}]'`,
      '  fi',
      'fi',
      'if [ "${FIXTURE_BUILD:-normal}" = photos ]; then write dist/photos/elsa-01.jpg "not-a-real-jpeg"; fi',
      "",
    ].join("\n"),
  );

  const fakeNpm = join(bin, "fake-npm.sh");
  write(
    fakeNpm,
    [
      "#!/bin/sh",
      '# Resolve beside this script: an env var would carry the non-ASCII home',
      '# through two process boundaries, and MSYS mangles it there.',
      'here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)',
      'printf "%s\\n" "$*" >> "$here/npm.log"',
      '[ "$1" = "run" ] && [ "$2" = "build" ] || { echo "fake npm: unexpected $*" >&2; exit 1; }',
      'exec sh "$here/build-fixture.sh"',
      "",
    ].join("\n"),
  );

  if (options.netrc !== "missing") {
    const netrc = join(home, ".netrc");
    write(
      netrc,
      "machine ionos.test\n  login elsa\n  password fixture-not-a-secret\n",
      options.netrc === "unsafe" ? 0o644 : 0o600,
    );
    // A file under C:\Users\Public inherits INTERACTIVE/SERVICE/BATCH; the real
    // check flags that as unsafe. Give the "safe" fixture the ACL the docs give
    // the owner's file.
    if (options.netrc !== "unsafe") restrictNetrc(netrc);
  }

  if (options.hostKey !== "missing") {
    writeKnownHosts(home, options.hostKey === "other" ? "other.test" : "ionos.test");
  }

  const fake = join(bin, "lftp-fake.sh");
  write(
    fake,
    [
      "#!/bin/sh",
      '# The recorder: prove what would have run, without a network.',
      'here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)',
      'printf "%s\\n" "$*" >> "$here/lftp.log"',
      'if [ "$1" = "-f" ] && [ -n "$2" ]; then cp "$2" "$here/plan.copy"; fi',
      "",
    ].join("\n"),
  );

  if (process.platform === "win32") {
    // Git Bash does not resolve a bare `.cmd` name, so the script probes the
    // extension; this shim is the documented Windows install shape.
    const shellPath = shell ?? "sh";
    const shim = (target: string): string =>
      `@echo off\r\n"${shellPath}" "${msysPath(target)}" %*\r\n`;
    write(join(bin, "npm.cmd"), shim(fakeNpm));
    write(join(bin, "lftp.cmd"), shim(fake));
  } else {
    write(join(bin, "npm"), readFileSync(fakeNpm, "utf8"), 0o755);
    write(join(bin, "lftp"), readFileSync(fake, "utf8"), 0o755);
  }

  return {
    dir,
    home,
    log: join(bin, "lftp.log"),
    planCopy: join(bin, "plan.copy"),
    npmLog: join(bin, "npm.log"),
  };
}

function restrictNetrc(path: string): void {
  if (process.platform !== "win32") return;
  const user = process.env.USERNAME ?? "";
  const result = spawnSync(
    "icacls",
    [
      path,
      "/inheritance:r",
      "/grant:r",
      `${user}:(F)`,
      "/grant:r",
      "*S-1-5-18:(F)",
      "/grant:r",
      "*S-1-5-32-544:(F)",
    ],
    { encoding: "utf8" },
  );
  if (result.status !== 0) {
    throw new Error(`could not restrict the fixture netrc ACL: ${result.stderr.trim()}`);
  }
}

/**
 * One key pair per worker: `ssh-keygen` is the slowest part of a fixture and the
 * public key is identical for every `known_hosts` line it writes.
 */
let hostKeyCache: string | null = null;

function fixtureHostKey(): string {
  if (hostKeyCache !== null) return hostKeyCache;
  mkdirSync(FIXTURE_BASE, { recursive: true });
  const dir = mkdtempSync(join(FIXTURE_BASE, "deploy-key-"));
  dirs.push(dir);
  const key = join(dir, "hostkey");
  const made = spawnSync("ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-f", key], {
    encoding: "utf8",
  });
  if (made.status !== 0) throw new Error(`ssh-keygen failed: ${made.stderr.trim()}`);
  hostKeyCache = readFileSync(`${key}.pub`, "utf8").trim();
  return hostKeyCache;
}

function writeKnownHosts(home: string, host: string): void {
  write(join(home, ".ssh/known_hosts"), `${host} ${fixtureHostKey()}\n`);
}

interface RunOptions {
  readonly input?: string;
  readonly env?: Readonly<Record<string, string>>;
}

interface RunResult {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

/**
 * The fixture's `bin` must come first, and the real npm must not be reachable:
 * Git Bash cannot shadow npm with a `.cmd` when a real extensionless `npm` is
 * later on PATH, so those directories are removed for this child only.
 *
 * Name patterns are not enough on a hosted runner: it installs Node under
 * `…\hostedtoolcache\windows\node\<version>\x64`, which matches none of them,
 * so the real npm stayed reachable and every case failed with
 * `npm error Missing script: "build"` (PR #110 run 47640692761). The contract is
 * "no real npm", so test that directly whenever the entries are native paths.
 *
 * The separator is whatever the parent inherited. Under PowerShell it is `;`
 * and entries are native paths; under Git Bash (which is how the pre-push hook
 * runs) it is `:` and entries are MSYS paths, where `C:\...` must become
 * `/c/...` or the drive colon would split the list. Only native entries can be
 * probed with `existsSync`, so MSYS runs keep the name patterns.
 */
function fixturePath(bin: string): string {
  const raw = process.env.PATH ?? "";
  const separator = raw.includes(";") ? ";" : ":";
  const native = separator === ";";
  const entries = raw
    .split(separator)
    .filter((entry) => entry !== "" && !/nodejs|node26|Roaming[\\/]npm/i.test(entry))
    .filter((entry) => !(native && shipsNpm(entry)));
  return [process.platform === "win32" && separator === ":" ? msysPath(bin) : bin, ...entries].join(
    separator,
  );
}

/** A directory that would resolve a real `npm` if it stayed on PATH. */
function shipsNpm(dir: string): boolean {
  return ["npm", "npm.cmd", "npm.ps1"].some((name) => existsSync(join(dir, name)));
}

function msysPath(path: string): string {
  const posixPath = path.replaceAll("\\", "/");
  const drive = /^([A-Za-z]):/.exec(posixPath);
  const letter = drive?.[1];
  return letter === undefined ? posixPath : `/${letter.toLowerCase()}${posixPath.slice(2)}`;
}

function run(fx: Fixture, args: readonly string[], options: RunOptions = {}): RunResult {
  if (shell === null) throw new Error(`no POSIX shell to run the deploy script: ${shellReason}`);
  const env: NodeJS.ProcessEnv = {
    ...gitEnv(),
    HOME: posix(fx.home),
    USERPROFILE: fx.home,
    DEPLOY_NETRC: posix(join(fx.home, ".netrc")),
    DEPLOY_KNOWN_HOSTS: posix(join(fx.home, ".ssh/known_hosts")),
    PATH: fixturePath(join(fx.home, "bin")),
    ...options.env,
  };
  const result = spawnSync(shell, ["scripts/deploy-ionos.sh", ...args], {
    cwd: fx.dir,
    env,
    input: options.input ?? "",
    encoding: "utf8",
    timeout: FIXTURE_STEP_TIMEOUT_MS,
  });
  return { status: result.status, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

function stageDir(fx: Fixture): string {
  const entries = readdirSync(join(fx.dir, "release"));
  const name = entries[0];
  expect(entries, "exactly one stage is produced").toHaveLength(1);
  expect(name, "the stage is named <version>-<hash>").toMatch(/^2\.0\.0-[0-9a-f]{12}(-dirty)?$/);
  return join(fx.dir, "release", name ?? "");
}

/** The staged list as the script printed it: `<bytes>  <path>` rows. */
function printedPaths(output: string): string[] {
  const paths: string[] = [];
  for (const line of output.split("\n")) {
    const match = /^\s+\d+\s{2}(\S.*)$/.exec(line);
    if (match?.[1] !== undefined) paths.push(match[1].trim());
  }
  return paths;
}

function putPaths(plan: string): string[] {
  const paths: string[] = [];
  for (const line of plan.split("\n")) {
    const match = /^put -o "([^"]+)" "[^"]+"$/.exec(line);
    if (match?.[1] !== undefined) paths.push(match[1]);
  }
  return paths;
}

function planLcd(plan: string): string {
  const line = plan.split("\n").find((candidate) => candidate.startsWith("lcd "));
  expect(line, "the plan sets lcd").toBeDefined();
  return (line ?? "").slice(4).replace(/^"|"$/g, "");
}

/**
 * The deploy suite is spawn-bound like the git fixture (#111): one case builds a repo,
 * runs `ssh-keygen`/`icacls`, then drives the real deploy script — sometimes twice. 120 s
 * was below its 8-way full-suite cost, so it uses the fixture's measured budgets: the step
 * deadline for each script run, and the test budget above it.
 */
describe("deploy-ionos guards (#62)", () => {
  guardIt(
    "dry run stages the artefact, prints the exact list and performs no network I/O",
    () => {
      // No credential file and no host key: a dry run must not require either.
      const fx = fixture({ netrc: "missing", hostKey: "missing" });
      const result = run(fx, []);
      const output = `${result.stdout}${result.stderr}`;

      expect(result.status).toBe(0);
      expect(output).toContain("staged");
      expect(output, "the dry run read the owner's host from netrc").not.toContain("ionos.test");
      expect(output).toContain("machine from ~/.netrc");
      for (const path of [
        "index.html",
        "assets/app-abc123.js",
        "assets/app-abc123.css",
        "fonts/chivo-latin.woff2",
        "icons/icon-192.png",
        "manifest.webmanifest",
        "sw.js",
        "photos.php",
        "photos/.htaccess",
      ]) {
        expect(printedPaths(output), `${path} is not in the printed list`).toContain(path);
      }

      // The stage is the release unit, not a copy of the checkout.
      const stage = stageDir(fx);
      for (const forbidden of ["src", "scripts", "node_modules", "legacy", "_deploy", ".git"]) {
        expect(existsSync(join(stage, forbidden)), `${forbidden}/ is in the stage`).toBe(false);
      }
      expect(existsSync(join(stage, "photos/elsa-01.jpg")), "a photo is in the stage").toBe(false);

      // No lftp record: the dry run is not allowed to touch the network.
      expect(existsSync(fx.log), "the dry run invoked lftp").toBe(false);
      // The one build the script is allowed to run was `npm run build`.
      expect(readFileSync(fx.npmLog, "utf8"), "the build command changed").toBe("run build\n");

      // ADR-0009 §3 order: assets, fonts/icons, manifest, sw.js, index.html last.
      expect(output).toContain("upload order:");
      const ordered = [
        "assets/app-abc123.js",
        "fonts/chivo-latin.woff2",
        "icons/icon-192.png",
        "manifest.webmanifest",
        "sw.js",
        "index.html",
      ];
      const planPaths = output
        .split("\n")
        .map((line) => /^put -o "([^"]+)"/.exec(line)?.[1])
        .filter((path): path is string => path !== undefined);
      const positions = ordered.map((path) => planPaths.indexOf(path));
      expect(positions.every((position) => position >= 0)).toBe(true);
      expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    },
    FIXTURE_TEST_BUDGET_MS,
  );

  guardIt(
    "refuses a worker that precaches a file the stage does not carry",
    () => {
      const fx = fixture();
      const result = run(fx, [], { env: { FIXTURE_BUILD: "sw-dangling" } });

      expect(result.status).toBe(1);
      expect(result.stderr).toContain("precaches a file that is not in the stage: assets/missing.js");
    },
    FIXTURE_TEST_BUDGET_MS,
  );

  guardIt(
    "refuses a stage without sw.js",
    () => {
      const fx = fixture();
      const result = run(fx, [], { env: { FIXTURE_BUILD: "sw-missing" } });

      expect(result.status).toBe(1);
      expect(result.stderr).toContain("sw.js is missing from the stage");
    },
    FIXTURE_TEST_BUDGET_MS,
  );

  guardIt(
    "staging is idempotent — the same tree produces the same printed list",
    () => {
      const fx = fixture();
      const first = run(fx, []);
      const second = run(fx, []);

      expect(first.status).toBe(0);
      expect(second.status).toBe(0);
      expect(printedPaths(second.stdout)).toEqual(printedPaths(first.stdout));
    },
    FIXTURE_TEST_BUDGET_MS,
  );

  guardIt(
    "refuses a build that emits dist/photos/ before creating a stage",
    () => {
      const fx = fixture();
      const result = run(fx, [], { env: { FIXTURE_BUILD: "photos" } });

      expect(result.status).toBe(1);
      expect(result.stderr).toContain("photos/");
      expect(existsSync(join(fx.dir, "release")), "a stage was created anyway").toBe(false);
    },
    FIXTURE_TEST_BUDGET_MS,
  );

  uploadIt(
    "refuses the v1 remote directory and any other confirmation without invoking lftp",
    () => {
      const fx = fixture();

      for (const answer of ["ehren-elsa\n", "\n"]) {
        const result = run(fx, ["--upload"], { input: answer });
        expect(result.status, `accepted ${JSON.stringify(answer)}`).toBe(1);
        expect(result.stderr).toContain("confirmation did not match");
      }

      expect(existsSync(fx.log), "lftp ran before the confirmation matched").toBe(false);
    },
    FIXTURE_TEST_BUDGET_MS,
  );

  uploadIt(
    "uploads the staged artefact through the recorder with an ordered, additive plan",
    () => {
      const fx = fixture();
      const result = run(fx, ["--upload"], { input: "ehren-elsa-v2\n" });
      const output = `${result.stdout}${result.stderr}`;

      expect(result.status).toBe(0);
      expect(existsSync(fx.log), "lftp was not invoked with the right confirmation").toBe(true);
      expect(readFileSync(fx.log, "utf8")).toContain("-f");
      expect(output, "the netrc password was echoed").not.toContain("fixture-not-a-secret");

      const plan = readFileSync(fx.planCopy, "utf8");
      const stage = stageDir(fx);

      // Strict host key, never auto-confirmed.
      expect(plan).toContain("set sftp:auto-confirm no");
      expect(plan).toContain("StrictHostKeyChecking=yes");
      expect(plan).toContain('open "sftp://ionos.test"');
      expect(plan).toContain('cd "ehren-elsa-v2"');
      expect(plan).not.toContain('cd "ehren-elsa"');
      expect(plan, "the netrc password reached the plan").not.toContain("fixture-not-a-secret");

      // Staged-only: one lcd, the staged directory, and every put exists there.
      const lcd = planLcd(plan);
      expect(samePath(lcd, stage), `lcd ${lcd} is not the stage ${stage}`).toBe(true);
      const paths = putPaths(plan);
      expect(paths.length, "the plan has no uploads").toBeGreaterThan(0);
      for (const path of paths) {
        expect(existsSync(join(stage, path)), `${path} is not in the stage`).toBe(true);
      }
      expect(paths.filter((path) => path.startsWith("photos/"))).toEqual(["photos/.htaccess"]);

      // ADR-0007 §2 order: step 0, assets, metadata/sw, index.html last.
      expect(paths[0]).toBe("photos.php");
      expect(paths[1]).toBe("photos/.htaccess");
      expect(paths.at(-1)).toBe("index.html");
      const position = (path: string): number => paths.indexOf(path);
      expect(position("assets/app-abc123.js")).toBeLessThan(position("sw.js"));
      expect(position("sw.js")).toBeLessThan(position("index.html"));

      // No remote delete in the executed plan, and no checkout path.
      expect(plan).not.toMatch(/^[ \t]*(rm|mrm|mdelete|mdel|rmdir)([ \t]|$)/m);
      expect(plan).not.toContain("--delete");
      expect(plan).not.toMatch(/(^|[ \t])-e([ \t]|$)/);
      expect(plan).not.toContain("src/");
      expect(plan).not.toContain("node_modules");
    },
    FIXTURE_TEST_BUDGET_MS,
  );

  uploadIt(
    "fails closed when ~/.ssh/known_hosts is missing",
    () => {
      const fx = fixture({ hostKey: "missing" });
      const result = run(fx, ["--upload"], { input: "ehren-elsa-v2\n" });

      expect(result.status).toBe(1);
      expect(result.stderr).toContain("known_hosts");
      expect(existsSync(fx.log), "lftp ran without a verified host key").toBe(false);
    },
    FIXTURE_TEST_BUDGET_MS,
  );

  uploadIt(
    "fails closed when the host is absent from known_hosts",
    () => {
      const fx = fixture({ hostKey: "other" });
      const result = run(fx, ["--upload"], { input: "ehren-elsa-v2\n" });

      expect(result.status).toBe(1);
      expect(result.stderr).toContain("not in");
      expect(existsSync(fx.log), "lftp ran without a verified host key").toBe(false);
    },
    FIXTURE_TEST_BUDGET_MS,
  );

  uploadIt(
    "fails closed when ~/.netrc is missing",
    () => {
      const fx = fixture({ netrc: "missing" });
      const result = run(fx, ["--upload"], { input: "ehren-elsa-v2\n" });

      expect(result.status).toBe(1);
      expect(result.stderr).toContain(".netrc");
      expect(existsSync(fx.log), "lftp ran without a credential file").toBe(false);
    },
    FIXTURE_TEST_BUDGET_MS,
  );

  posixIt(
    "refuses a mode-644 ~/.netrc (POSIX hosts)",
    () => {
      const fx = fixture({ netrc: "unsafe" });
      const result = run(fx, ["--upload"], { input: "ehren-elsa-v2\n" });

      expect(result.status).toBe(1);
      expect(result.stderr).toContain("unsafe mode");
      expect(existsSync(fx.log), "lftp ran with a world-readable credential").toBe(false);
    },
    FIXTURE_TEST_BUDGET_MS,
  );

  windowsIt(
    "refuses a ~/.netrc whose NTFS ACL grants another principal (Windows hosts)",
    () => {
      const fx = fixture();
      const netrc = join(fx.home, ".netrc");
      // BUILTIN\Users, by SID: the identity check in check.ps1 resolves SIDs.
      const grant = spawnSync("icacls", [netrc, "/grant", "*S-1-5-32-545:(R)"], {
        encoding: "utf8",
      });
      expect(grant.status, `icacls failed: ${grant.stderr}`).toBe(0);

      const result = run(fx, ["--upload"], { input: "ehren-elsa-v2\n" });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("unsafe ACL");
      expect(existsSync(fx.log), "lftp ran with a permissive credential ACL").toBe(false);
    },
    FIXTURE_TEST_BUDGET_MS,
  );

  guardIt("the script's executable lines never generate a delete or auto-confirm path", () => {
    const source = readFileSync(DEPLOY, "utf8");
    const executable = source
      .split("\n")
      .filter((line) => !line.trimStart().startsWith("#"))
      .join("\n");

    // The generator itself: no delete command, no mirror at all (it is the
    // delete-capable verb), and no auto-confirmed host key. The dynamic plan
    // assertion above proves the artefact lftp receives obeys the same rule.
    expect(source).toContain("StrictHostKeyChecking=yes");
    expect(source).toContain("ehren-elsa-v2");
    expect(source).toContain("set sftp:auto-confirm no");
    expect(executable).not.toMatch(/^\s*mirror\b/m);
    expect(executable).not.toMatch(/sftp:auto-confirm\s+yes/);
    expect(executable).not.toMatch(/put\s+[^\n]*\s-E(?:\s|$)/m);
    expect(executable).not.toMatch(/put\s+[^\n]*--delete/m);
    // The executed plan is scanned for remote deletes before lftp sees it; the
    // local `rm -rf` of a generated stage is the only removal in the script.
    expect(source).toContain("a remote delete command is forbidden in every path");
  });
});
