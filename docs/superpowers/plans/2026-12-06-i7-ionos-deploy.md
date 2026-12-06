# I7 — IONOS deploy script Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Add `scripts/deploy-ionos.sh`, a reproducible build-stage-confirm-upload script that ships only the freshly built `dist/` artefact plus two versioned server files, under a strict host-key check and a typed confirmation.

**Architecture:** One POSIX `sh` script owns the whole release path: `npm run build`, stage into `release/<version>-<hash>/`, print the manifest and the exact lftp command plan, then — only with `--upload`, a safe `~/.netrc`, a verified host key and the typed remote directory — run `lftp` against `ehren-elsa-v2`. Credential hygiene stays in the committed checker (`docs/cross-machine/ionos/check.sh`) so there is one implementation, not two.

**Tech Stack:** POSIX `sh`, `lftp` 4.9 (SFTP through `ssh`), `git`, `node`/`npm`, Vitest 5 (node environment) spawning the real script in a hermetic fixture repository.

**Spec:** `docs/adr/ADR-0007-release-deploy.md` §1–§4, §6 · ticket #62 · `docs/cross-machine/ionos/README.md` §2–§6 · `AGENTS.md` (agent-owned PR lifecycle, canon).

**Closes:** #62 · **Branch:** `feat/ionos-deploy-script` · **Base:** `origin/main` `0564e99`

## Global Constraints

- The script never runs a real upload in this change. A deploy is a stop condition; tests replace `lftp` with a recorder that only logs its arguments.
- Ticket #62 scope is exact: stage **only** `dist/` plus `photos.php` and `photos/.htaccess`. Root `.htaccess`, `robots.txt`, `photos.json` and the `photos/.cache/` skeleton are ADR-0007 §1 step 0 files and are not copied here.
- Never write, replace or delete anything under `photos/`; the only allowed path there is the deny file `photos/.htaccess`.
- No remote delete in any path: no `mirror -e`, no `--delete`, no `rm`/`mrm`/`mdelete`, no `put -E`. The plan is scanned before it is executed.
- Host key: `sftp:auto-confirm no` and `StrictHostKeyChecking=yes`; the host must resolve through `ssh-keygen -F` against `~/.ssh/known_hosts`. Missing or unknown host key fails closed.
- Credentials: `~/.netrc` only, never printed; missing or unsafe fails closed. Windows has no POSIX mode, so the committed ACL check stays authoritative there.
- Remote target is the constant `ehren-elsa-v2`; the v1 `ehren-elsa` directory is refused by construction and by guard.
- #22 (host capabilities) is owner-blocked. The script assumes the ADR-0007 §6 host contract (lftp, sftp over ssh, POSIX sh, node/npm) and says so in its header; it probes nothing and installs nothing.
- Canon: no `!` in any line, no water content, no collection renaming. The script and plan are English; the site copy is untouched.
- Gates: `sh -n` clean; `shellcheck` only if present (it is not installed on this host); the new test lives in the existing `tests/unit` project, so no `gates.json`/`ci.yml` change and no new gate to keep in sync.

## Review Focus

- **A build that writes into `photos/`.** `dist/photos/` is runtime data, not an artefact; staging it would upload originals. The script refuses before it creates a stage, and the test fails the build on exactly that directory.
- **An upload from the checkout instead of the stage.** A `lcd` that names the repository (or any path outside `release/`) ships `node_modules` and v1 leftovers. The test reads the emitted plan and asserts the single `lcd` is the staged directory and every `put` source exists under it.
- **The typed confirmation accepting the v1 directory.** Typing `ehren-elsa` must not upload; only the exact new directory is accepted.
- **A host key that is missing but the upload proceeds anyway.** `StrictHostKeyChecking=yes` is only real if the host is present in `known_hosts`; the test removes the file and asserts no lftp invocation.
- **A host key check that silently degrades when `ssh-keygen` is absent.** The script fails closed rather than skipping the check, because a skipped check is the old `auto-confirm` behaviour with a new name.
- **An unsafe credential file treated as safe on Windows.** The POSIX mode test is skipped there with a named reason; the ACL path is exercised on the owner's platform.

---

### Task 1: Credential checker accepts an explicit path

**Files:**
- Modify: `docs/cross-machine/ionos/check.sh`
- Modify: `docs/cross-machine/ionos/check.ps1`
- Modify: `docs/cross-machine/ionos/README.md`

**Interfaces:**
- Produces: `check.sh` reads `${NETRC:-$HOME/.netrc}` and exits non-zero on missing/unsafe; `check.ps1 -Path <file>` performs the same check on an explicit file. Task 2 calls `check.sh` with `NETRC` set, so the deploy script never re-implements credential policy.

- [x] **Step 1: Make the POSIX check path-aware**

`check.sh`: replace the hard-coded `netrc="$HOME/.netrc"` with `netrc=${NETRC:-${HOME:-}/.netrc}`; on the MSYS branch, convert the path with `cygpath -w` and pass `-Path` to `check.ps1`.

- [x] **Step 2: Make the Windows check path-aware**

`check.ps1`: add `param([string]$Path = (Join-Path $env:USERPROFILE '.netrc'))` as the first statement after the comment header; use `$Path` everywhere `$netrc` was used.

- [x] **Step 3: Document the parameter**

One sentence in `docs/cross-machine/ionos/README.md` §5: both checks take `NETRC=<path>` (POSIX) / `-Path` (Windows), which the deploy script uses to check the exact file it read.

- [x] **Step 4: Verify the POSIX path by hand**

Run: `sh -n docs/cross-machine/ionos/check.sh`
Expected: exit 0. Then `HOME=<empty temp dir> sh docs/cross-machine/ionos/check.sh` exits non-zero and names the missing file.

### Task 2: The deploy script and its guards

**Files:**
- Create: `scripts/deploy-ionos.sh`
- Modify: `.gitignore` (`release/`)

**Interfaces:**
- Produces: `scripts/deploy-ionos.sh [--dry-run|--upload|--help]`; dry run is the default. It prints `deploy-ionos: staged <n> files in release/<version>-<hash>` followed by `  <bytes>  <path>` rows and the lftp plan. Upload mode prompts `Type ehren-elsa-v2 to upload:` and reads one line from stdin.

- [x] **Step 1: Write the script skeleton with the refusal helpers**

Root resolution from `$0`, `set -eu`, `say`/`fail`/`usage`, the argument loop, and the constants `REMOTE_DIR=ehren-elsa-v2` / `V1_REMOTE_DIR=ehren-elsa`. The header states the ADR-0007 contract, the #22 assumption and the #62 scope boundary.

- [x] **Step 2: Implement build, stage and manifest**

Upload preflight first (credentials, host, known_hosts, lftp) so it fails before a 30-second build; then `npm run build`, `dist/index.html` presence, `dist/photos` refusal, `git rev-parse --short=12 HEAD`, `package.json` version, `-dirty` suffix, stage under `release/`, copy `dist/.`, `photos.php`, `photos/.htaccess`, rebuild the stage when present, reject symlinks and any path outside the allowlist, print sorted sizes.

- [x] **Step 3: Generate and self-check the upload plan**

Emit strict settings, `open`, `mkdir -p -f <dir>` per parent, `cd ehren-elsa-v2`, one `lcd <stage>`, then `put -o "<rel>" "<rel>"` in ADR order: `photos.php`, `photos/.htaccess`, `assets/`, `fonts/` + `icons/`, other directories, root metadata, `sw.js`, `index.html` last. Scan the generated plan for forbidden tokens (`rm`, `mrm`, `mdelete`, `--delete`, `mirror -e`, `put -E`, `auto-confirm yes`) and for a missing `StrictHostKeyChecking=yes`.

- [x] **Step 4: Implement the typed confirmation and the upload**

Print the plan, prompt, compare exactly with `ehren-elsa-v2`, and only then run the resolved `lftp`/`lftp.cmd` binary with `-f <plan>`. Any mismatch exits non-zero without invoking lftp.

- [x] **Step 5: Verify syntax and dry run by hand**

Run: `sh -n scripts/deploy-ionos.sh` and `sh scripts/deploy-ionos.sh`.
Expected: exit 0; the second prints the file list and the plan and performs no network I/O.

### Task 3: Guard tests

**Files:**
- Create: `tests/unit/deploy-ionos.test.ts`

**Interfaces:**
- Consumes: `findPosixShell`, `gitEnv`, `makeRepo` from `tests/unit/support/git-fixture.ts`; the real `scripts/deploy-ionos.sh`, `docs/cross-machine/ionos/check.sh` and `check.ps1` copied into the fixture.
- Produces: one Vitest suite in the existing `unit` project; every case skips with a named reason when no POSIX shell exists.

- [x] **Step 1: Build the hermetic fixture**

A temporary git repository with `package.json` (version only), `photos.php`, `photos/.htaccess`, `.gitignore` (`dist/`, `release/`, `.fixture-home/`), the copied deploy script and credential checker. A recorded `npm` (POSIX script, or `npm.cmd` on Windows) logs `run build` and writes a release-shaped `dist/` — plus `dist/photos/` under `FIXTURE_BUILD=photos`; the real npm directories are removed from that child's PATH so the recorder is the only npm. `HOME`/`USERPROFILE` point at `.fixture-home`; `DEPLOY_NETRC`/`DEPLOY_KNOWN_HOSTS` are explicit; a fake `lftp` records its arguments and copies the plan.

- [x] **Step 2: Write the failing guard tests**

Dry run stages and prints the exact list with no lftp call; the same dry run twice yields the same list; `dist/photos/` is refused; `ehren-elsa` and a wrong line are refused before lftp; the exact directory uploads through the recorder; the plan has one `lcd` under `release/`, ordered puts with `index.html` last, strict host-key settings, no delete token, no other `photos/` path and no password echo; a missing `known_hosts`, an unknown host and a missing/unsafe `~/.netrc` all fail closed.

- [x] **Step 3: Run the suite to verify it fails**

Run: `npx vitest run tests/unit/deploy-ionos.test.ts --project unit`
Expected: FAIL — the script does not exist (Task 2 already created it: run this step before Task 2 lands, or expect the assertions written against a stub to fail).

- [x] **Step 4: Run the suite against the implementation**

Run: `npx vitest run tests/unit/deploy-ionos.test.ts --project unit`
Expected: PASS.

### Task 4: Gates, evidence and the PR

**Files:**
- Modify: `docs/superpowers/plans/2026-12-06-i7-ionos-deploy.md` (tick the steps)
- Modify: `knip.json` (`icacls` is a Windows-only test binary)
- Modify: `eslint.config.js`, `jscpd.json` (the generated `release/` stage is build output)
- Modify: `tests/unit/ci-gates.test.ts` (two spawn-heavy cases get a 30 s hang guard, as the canon project already does)

- [x] **Step 1: Run lint and typecheck**

Run: `npm run lint` and `npm run check:ts`
Expected: exit 0. The only JS change is the test file.

- [x] **Step 2: Run the local gate set**

Run: `npm run verify`
Expected: the last line names the enforced gate count and the run exits 0.

- [x] **Step 3: Capture the dry-run evidence**

Run: `sh -n scripts/deploy-ionos.sh` and `sh scripts/deploy-ionos.sh` on the real tree; paste both outputs into the PR body. No credentials are needed for a dry run and no network call is made.

- [x] **Step 4: Commit and open the PR**

```bash
git add scripts/deploy-ionos.sh tests/unit/deploy-ionos.test.ts docs/cross-machine/ionos/check.sh docs/cross-machine/ionos/check.ps1 docs/cross-machine/ionos/README.md docs/superpowers/plans/2026-12-06-i7-ionos-deploy.md .gitignore
git commit -m "feat(deploy): staged IONOS deploy with strict host key and typed confirm (#62)"
git push -u origin feat/ionos-deploy-script
gh pr create --title "feat(deploy): staged IONOS deploy with strict host key and typed confirm (#62)" --body "Closes #62"
```

## Self-review

- **Spec coverage:** staged build (§1), ordered upload (§2), strict host key and netrc-only credentials (ticket scope), typed confirmation (acceptance 2), no remote delete (acceptance 5), photos refusal (§1 data rule), dry run with no network (acceptance 1). No real upload is run.
- **Step scan:** every step names a command and the output that means it passed; no step says "handle edge cases".
- **Type consistency:** one stage-path variable, one plan file, one remote constant; the test reads the same `lcd` line the script emits.
- **Review Focus:** each of the six lines has a test in Task 3.
- **Proportion:** the plan is shorter than the script it specifies; no function body is transcribed.
