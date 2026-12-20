# I4b Deploy Runbook Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close #129 — attach `elsa.marceldoering.net` to the webspace instead of the IONOS parking IP, deploy the root `.htaccess` deny so `/photos/<original>` and `/photos/.cache/` stop returning 200, ship the v2 build with `photos.php`, `robots.txt` and `photos.json`, and verify every contract with a curl whose expected result is written down before it runs.

**Architecture:** Two halves that meet at one artefact. The **owner half** is a numbered panel checklist (domain, DNS, webspace destination, SSL) with a verify command after each step; no agent can click it, and none should. The **repo half** extends the existing `scripts/deploy-ionos.sh` stage to include the six versioned server files in ADR-0007's step 0, then uploads the built `dist/` in the ratified order. The verification half is a curl matrix that treats every mismatch as a stop, and the rollback half is a one-re-upload of the archived previous artefact. `photos/` is runtime data and is never in a release.

**Tech Stack:** IONOS Cloud panel and DNS, SFTP through `lftp` 4.9 (POSIX `sh`), Node 26 and npm 11 for the build, `curl` 8 for verification, Vitest 5.1.1 for the deploy-script guards.

**Spec:** `docs/adr/ADR-0007-release-deploy.md` §1–§6, `docs/adr/ADR-0009-pwa.md` §3 and §7, `docs/audits/ionos-host-verification.md` (the measured host), `docs/cross-machine/ionos/README.md` §2–§6, `docs/superpowers/plans/2026-12-06-i7-ionos-deploy.md` (the script this plan extends), `docs/test-plan.md` §7.3 E-ORG-05…10, ticket #129.

## Global Constraints

- **A real upload is a stop condition.** Task 3 begins only after the owner has said go for the first deploy. No test, script or agent uploads as a side effect.
- **`photos/` is never written, replaced or deleted.** The only path under it that a release may touch is `photos/.htaccess`. The deploy script's `dist/photos` refusal stays.
- **No remote delete in any path:** no `mirror -e`, `--delete`, `rm`, `mrm` or `mdelete`. A rollback re-uploads; it never removes.
- **Order is load-bearing (ADR-0007 §2):** step 0 server files, then `assets/`, then `fonts/` + `icons/` + `manifest.webmanifest`, then `sw.js`, then `index.html` last.
- **Credentials stay in `~/.netrc`,** never printed, never in a command line or the repo. Host key stays `StrictHostKeyChecking=yes`; a missing or unknown key fails closed.
- **`curl.exe` on Windows.** PowerShell aliases `curl` to `Invoke-WebRequest`; every command below is `curl.exe` so the status code and header checks mean what they say.
- **Numbers are the ratified ones:** detail JPEG ≤ 210,000 B, pack ≤ 110,000 B, tile ≤ 55,000 B, download ≤ 500,000 B, `?view=` is a 302 to `?download=`, `size=orig` and `size=800` are 400, a 60 MP source is 413.
- **A gate that cannot run is named, not skipped.** If B8 has not landed, the `sw.js` and manifest checks are marked `NOT ASSESSED — B8 not merged` and the deploy still records them as outstanding.

## Review Focus

- **A 200 on an original after the deploy.** The deny rewrite is the whole ticket and the v1 host measurably failed it. Pinned by Task 4's `/photos/IMG_0018.jpeg` and `/photos/.cache/` checks, both of which must be 403 or 404.
- **A domain that still answers from parking.** DNS can take hours, and a deploy against the parking IP looks like a successful upload that nobody can see. Pinned by Task 2's `nslookup` against two resolvers before and after the attach, and by the `--resolve` probe that addresses the webspace directly.
- **An `.htaccess` that is staged but not uploaded, or uploaded but not parsed.** A dotfile can be skipped by a glob, and a syntax error in `RewriteRule` yields a 500 that reads as "the site is down". Pinned by Task 1's staging test (the file is in the plan and the stage) and Task 4's header check (`X-Content-Type-Options` present on `/`, which comes from the same file).
- **A rollback that rebuilds instead of re-uploading.** Rebuilding under pressure can produce different bytes from the ones that worked, and a `CACHE_SCHEMA` bump can empty caches. Pinned by Task 5's rehearsal against the archived stage and the explicit "no build" rule.
- **A deploy that creates a second docroot under the nested path.** The v1 root is `…/htdocs/kunden/homepages/…/htdocs/ehren-elsa`; uploading v2 beside it and pointing the domain at the old path serves v1. Pinned by Task 2's destination check (`pwd` plus `ls` plus the `data-version` marker) and by the flat `ehren-elsa-v2` target the script already uses.

---

### Task 0: Preflight — the host, the target and the script's shape

**Files:**
- Create: `docs/build/i4b-deploy-verification.md` (the evidence skeleton)
- Modify: none

**Interfaces:**
- Consumes: `docs/audits/ionos-host-verification.md` (the measured capabilities), `docs/audits/ionos-host-capabilities.json`, and `scripts/deploy-ionos.sh`'s current allowlist.
- Produces: a recorded go/no-go and the exact remote directory. The owner can start Task 2 in parallel; Task 1 waits for B8's deploy-order task if the script does not yet check `sw.js`.

- [ ] **Step 1: Re-read the measured host**

Run:

```bash
Select-String -Path docs/audits/ionos-host-verification.md -Pattern "217.160|PHP|GD|Imagick|Docroot|Direct"
Get-Content docs/audits/ionos-host-capabilities.json
```

Expected: PHP 8.4.28, GD with WebP and AVIF, no Imagick, writable docroot, `photos/.cache` present, and the two findings this ticket closes (parking IP, direct `/photos/<file>` 200). Record the host string `access858061651.webspace-data.io` and the webspace IP `217.160.196.242`.

- [ ] **Step 2: Confirm the deploy target and the script's allowlist**

Run:

```bash
Select-String -Path scripts/deploy-ionos.sh -Pattern "REMOTE_DIR|V1_REMOTE_DIR|photos.php|\.htaccess|robots|photos.json|sw.js"
Select-String -Path tests/unit/deploy-ionos.test.ts -Pattern "photos|htaccess|robots|json|sw.js"
```

Expected: `REMOTE_DIR=ehren-elsa-v2`, `V1_REMOTE_DIR=ehren-elsa`, `photos.php` and `photos/.htaccess` staged, and a `dist/photos` refusal. Root `.htaccess`, `robots.txt` and `photos.json` are **not** staged today — that is Task 1's work. If `sw.js` is absent from the script, B8's Task 21 has not landed: record it and either wait for that task or land Task 1 as a commit B8 rebases onto. Do not create a second deploy script.

- [ ] **Step 3: Record the go/no-go**

Write into `docs/build/i4b-deploy-verification.md`: the host, the target directory, the six server files, the two findings in scope, the B8 status (`sw.js` check present or not), and the owner's first-deploy go (date and channel). A missing go blocks Task 3 only.

---

### Task 1: Stage the six server files, step 0

**Files:**
- Modify: `scripts/deploy-ionos.sh`
- Modify: `tests/unit/deploy-ionos.test.ts`
- Modify: `docs/superpowers/plans/2026-12-06-i7-ionos-deploy.md` (the scope note only)
- Test: `tests/unit/deploy-ionos.test.ts`

**Interfaces:**
- Consumes: `SERVER_FILES` ordering and the existing refusal helpers in `scripts/deploy-ionos.sh`; the hermetic fixture's `fixture`, `run`, `stageDir` and `putPaths` in `tests/unit/deploy-ionos.test.ts`.
- Produces: a constant `SERVER_FILES=".htaccess photos.php photos/.htaccess photos/.cache/.htaccess robots.txt photos.json"` (space-separated, in ADR-0007's order: the root deny first, then the PHP service, then the cache skeleton, then the metadata), a stage that copies each from the repo root to the same relative path, a refusal naming the missing file when one is absent, and a plan whose step-0 puts are those six in that order before `assets/`. The `dist/photos` refusal and the no-delete scan are unchanged.

- [ ] **Step 1: Write the failing tests**

```ts
guardIt("stages the six server files at their repo-relative paths, step 0", () => {
  const fx = fixture();
  const result = run(fx, []);
  expect(result.status).toBe(0);
  const stage = stageDir(fx);
  for (const file of SERVER_FILES) {
    expect(existsSync(join(stage, file)), `${file} staged`).toBe(true);
  }
  const puts = putPaths(result.output);
  expect(puts.slice(0, SERVER_FILES.length)).toEqual(SERVER_FILES);
  expect(puts.at(-1)).toBe("index.html");
});

guardIt("refuses when a server file is missing instead of shipping a partial deny", () => {
  const result = run(fixture({ omit: "photos.json" }), []);
  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain("photos.json is missing");
});
```

`SERVER_FILES` is exported by the script as a space-separated constant; the test reads it into an array. `fixture({ omit })` is the one fixture option this task adds; the other helpers (`fixture`, `run`, `stageDir`, `putPaths`) already exist in `tests/unit/deploy-ionos.test.ts`.

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run --project unit tests/unit/deploy-ionos.test.ts`
Expected: FAIL — `.htaccess`, `robots.txt` and `photos.json` are not in the stage, so the first case's existence checks fail.

- [ ] **Step 3: Implement the allowlist and the order**

Add the six files to the stage copy and to the plan writer before `assets/`, in the order above (ADR-0007 §2 starts step 0 with `.htaccess`). Keep the existing manifest checks (sorted sizes, no symlink, no path outside the allowlist) and add the six to the allowlist. The root `.htaccess` must be named explicitly; a `dist/.` copy will never pick it up, and a `*` glob would skip the dotfile.

- [ ] **Step 4: Run it and verify the real dry run**

Run: `npx vitest run --project unit tests/unit/deploy-ionos.test.ts; sh -n scripts/deploy-ionos.sh; sh scripts/deploy-ionos.sh`
Expected: PASS; the dry run prints the six server files, then assets, then `sw.js`, then `index.html`, and performs no network I/O.

- [ ] **Step 5: Commit**

```bash
git add scripts/deploy-ionos.sh tests/unit/deploy-ionos.test.ts docs/superpowers/plans/2026-12-06-i7-ionos-deploy.md
git commit -m "feat(#129): stage the root deny and the versioned server files, step 0"
```

---

### Task 2: The owner checklist — panel and DNS

**Files:**
- Modify: `docs/build/i4b-deploy-verification.md`
- Modify: none in the repo; this task is human-only

**Interfaces:**
- Consumes: the owner's IONOS login, the domain `elsa.marceldoering.net`, the webspace `access858061651` and the destination directory `ehren-elsa-v2`.
- Produces: a numbered record of each panel action with the command that verified it. The panel labels below are the IONOS Cloud labels at the time of writing; where a label differs, the contract is the effect, and the verify command is authoritative.

- [ ] **Step 1: Confirm the domain and the current DNS**

In IONOS: **Domains & SSL → Domains → elsa.marceldoering.net → DNS**.

Verify:

```powershell
nslookup elsa.marceldoering.net 1.1.1.1
nslookup elsa.marceldoering.net 8.8.8.8
```

Expected before the change: an address in the parking range, recorded by the audit as `217.160.0.154`. Record both resolvers' answers and the TTL. Do not change anything yet.

- [ ] **Step 2: Point the A record at the webspace**

In the same DNS view, delete or edit the parking **A** record for the bare name (and any **AAAA** record that would win on IPv6), and add:

| Type | Host | Value | TTL |
| --- | --- | --- | --- |
| A | `@` (or `elsa`) | `217.160.196.242` | 300 s for the change, raise after verification |

Keep the `www` record only if the owner wants it; if kept, point it at the same value. Do not create a CNAME to the parking host.

Verify (repeat until both resolvers agree; DNS may take up to the record's TTL):

```powershell
nslookup elsa.marceldoering.net 1.1.1.1
nslookup elsa.marceldoering.net 8.8.8.8
```

Expected: `217.160.196.242` from both. If only one resolver has it, wait and repeat; do not proceed to the attach on a split answer.

- [ ] **Step 3: Attach the domain to the webspace with the flat destination**

In IONOS: **Hosting → Webspaces → access858061651 → Domains** (the tab may read **Domain verbinden**). Add `elsa.marceldoering.net` and set its **destination folder** to `ehren-elsa-v2` — the same string the deploy script's `REMOTE_DIR` uses. Do not point it at the nested v1 path `…/htdocs/kunden/homepages/…/htdocs/ehren-elsa`.

Verify with the webspace addressed directly, so a DNS cache cannot lie:

```powershell
curl.exe -sSI --resolve elsa.marceldoering.net:443:217.160.196.242 https://elsa.marceldoering.net/
```

Expected: an HTTP status from the webspace (200, 403 or 404 before the first upload), **not** the parking page's 200 with a parking body. A connection error means the attach has not propagated; wait and repeat.

- [ ] **Step 4: Create the target directory and confirm the SFTP view**

In **Hosting → Webspaces → access858061651 → SFTP/SSH** (or the webspace file manager), create `ehren-elsa-v2` beside the account's `htdocs` entry, not inside `htdocs/kunden/...`.

Verify:

```bash
lftp -f ~/.config/elsa/ionos/connect-test.lftp
```

Expected: the login prints the working directory; `ls` shows `ehren-elsa-v2`; the path contains no `kunden/homepages/.../htdocs/ehren-elsa` segment. Record the exact `pwd` output. If the panel only exposes a destination picker and creates the folder itself, create it through the picker and record the resolved path.

- [ ] **Step 5: Confirm TLS**

Verify:

```powershell
curl.exe -sSI https://elsa.marceldoering.net/ | Select-Object -First 5
```

Expected: an HTTPS response with no certificate warning. If the certificate is still provisioning, record the time and repeat; do not disable verification to make the check pass.

---

### Task 3: Build, stage and upload

**Files:**
- Create: `release/<version>-<hash>/` (git-ignored; the script writes it)
- Modify: `docs/build/i4b-deploy-verification.md`
- Test: the curl matrix in Task 4

**Interfaces:**
- Consumes: Task 1's script, Task 2's destination, a clean `main` at the release commit, and the owner's go.
- Produces: a staged artefact, an upload plan that ends with `index.html`, and a live origin serving the v2 build.

- [ ] **Step 1: Build and dry-run**

Run:

```bash
git status --short
npm ci
npm run build
sh scripts/deploy-ionos.sh
```

Expected: a clean tree; the build writes `dist/`; the dry run prints `deploy-ionos: staged <n> files in release/<version>-<hash>`, the six server files first, `assets/`, `fonts/`, `icons/`, `manifest.webmanifest`, `sw.js`, `index.html` last, and performs no network I/O. Paste the file list into the evidence doc.

- [ ] **Step 2: Prove the stage cannot ship an original**

Run:

```bash
Test-Path release/*/photos
Select-String -Path release/*/sw.js -Pattern '"url"' | Select-Object -First 3
```

Expected: `False` for `release/*/photos`; if `sw.js` exists, every precache URL is an `assets/`, `fonts/`, `icons/` or root file, never `photos/`.

- [ ] **Step 3: Upload step 0 only, then verify the deny before the build**

Run the upload with the script's typed confirmation (`ehren-elsa-v2`). The plan's step 0 is the six server files; if the script uploads the whole plan in one pass, run the plan and then verify immediately — the order inside the plan still puts step 0 first, so a build failure cannot leave the originals public.

Verify:

```powershell
curl.exe -sS -o NUL -w "%{http_code}`n" https://elsa.marceldoering.net/photos/IMG_0018.jpeg
curl.exe -sS -o NUL -w "%{http_code}`n" https://elsa.marceldoering.net/photos/.cache/
```

Expected: `403` or `404` for both. A `200` is the P0 the ticket exists for: stop, do not upload the build, and check that the root `.htaccess` is in the remote root (`lftp` `ls -la`), that `AllowOverride` permits `RewriteEngine`, and that the file's newlines survived the upload (a CRLF `.htaccess` can parse, a truncated one cannot).

- [ ] **Step 4: Upload the build and confirm the switch**

Run the full plan. `index.html` is last, so the origin switches only after every asset is present.

Verify:

```powershell
curl.exe -sS https://elsa.marceldoering.net/ | Select-String -Pattern 'data-version'
curl.exe -sSI https://elsa.marceldoering.net/ | Select-String -Pattern "HTTP/|x-content-type-options|referrer-policy|x-frame-options|x-robots-tag"
```

Expected: one `data-version` marker; `HTTP/2 200`; `x-content-type-options: nosniff`; `referrer-policy: same-origin`; `x-frame-options: SAMEORIGIN`; `x-robots-tag: noindex, nofollow`.

---

### Task 4: The verification matrix

**Files:**
- Modify: `docs/build/i4b-deploy-verification.md`
- Test: the commands below, each with its expected result recorded before it runs

**Interfaces:**
- Consumes: the live origin and the deployed build.
- Produces: one pasted result per row. A row that cannot run names the missing surface (for example `sw.js` before B8) and is `NOT ASSESSED`, never a pass.

- [ ] **Step 1: Run the contract rows**

Run each command and paste the output beside its expected value.

| Check | Command | Expected |
| --- | --- | --- |
| Domain | `nslookup elsa.marceldoering.net 1.1.1.1` | `217.160.196.242` |
| Shell | `curl.exe -sS -o NUL -w "%{http_code}" https://elsa.marceldoering.net/` | `200` |
| Build identity | `curl.exe -sS https://elsa.marceldoering.net/` and search `data-version` | exactly one marker |
| Original denied | `curl.exe -sS -o NUL -w "%{http_code}" https://elsa.marceldoering.net/photos/IMG_0018.jpeg` | `403` or `404` |
| Cache denied | `curl.exe -sS -o NUL -w "%{http_code}" https://elsa.marceldoering.net/photos/.cache/` | `403` or `404` |
| No listing | `curl.exe -sS -o NUL -w "%{http_code}" https://elsa.marceldoering.net/photos/` | `403` or `404` |
| Control file denied | `curl.exe -sS -o NUL -w "%{http_code}" https://elsa.marceldoering.net/.git/config` | `403` or `404` |
| Robots | `curl.exe -sS https://elsa.marceldoering.net/robots.txt` | `Disallow: /` |
| Security headers | `curl.exe -sSI https://elsa.marceldoering.net/` | the four headers above |
| Manifest alive | `curl.exe -sS "https://elsa.marceldoering.net/photos.php?list=1"` | JSON with a `photos` array |
| View redirects | `curl.exe -sSI "https://elsa.marceldoering.net/photos.php?view=IMG_0018.jpeg"` | `302`, `Location` contains `download` |
| Detail ceiling | `curl.exe -sS -o NUL -w "%{http_code} %{size_download}" "https://elsa.marceldoering.net/photos.php?image=IMG_0018.jpeg&size=detail"` | `200`, bytes ≤ `210000` |
| Invalid size | `curl.exe -sSI "https://elsa.marceldoering.net/photos.php?image=IMG_0018.jpeg&size=orig"` | `400` |
| Numeric size | `curl.exe -sSI "https://elsa.marceldoering.net/photos.php?image=IMG_0018.jpeg&size=800"` | `400` |
| Invalid format | `curl.exe -sSI "https://elsa.marceldoering.net/photos.php?image=IMG_0018.jpeg&size=tile&format=gif"` | `400` |
| Oversized source | `curl.exe -sS -o NUL -w "%{http_code}" "https://elsa.marceldoering.net/photos.php?image=stress-60mp.jpg&size=tile"` | `413` |
| Worker revalidates | `curl.exe -sSI https://elsa.marceldoering.net/sw.js` | `cache-control: no-cache, must-revalidate` |
| Manifest type | `curl.exe -sSI https://elsa.marceldoering.net/manifest.webmanifest` | `content-type: application/manifest+json` |

The `sw.js` and manifest rows are B8's surface. If B8 has not merged, write `NOT ASSESSED — B8 not merged (#19)` and keep them as outstanding rows; do not delete them from the table.

- [ ] **Step 2: Prove the detail response is a derivative, not a passthrough**

Run:

```powershell
curl.exe -sS -o NUL -w "%{size_download}`n" "https://elsa.marceldoering.net/photos.php?image=IMG_0018.jpeg&size=detail"
```

Expected: a value at or below 210,000 and **not** equal to the original's byte length. A value near 4 MB is the v1 defect and stops the release.

- [ ] **Step 3: Record the one manual pass**

On a phone, DE and EN: open `/`, open a pack, open a card, save or share, reload. Record the device, the browser and the result. This row is manual by ADR-0007 §5.4; it is not automated and not skipped.

- [ ] **Step 4: Commit the evidence**

```bash
git add docs/build/i4b-deploy-verification.md
git commit -m "docs(#129): live deploy verification for the domain, deny and v2 build"
```

---

### Task 5: Rollback rehearsal and the release record

**Files:**
- Modify: `docs/build/i4b-deploy-verification.md`
- Test: the re-upload against the archived artefact, or a recorded "unexercised" note

**Interfaces:**
- Consumes: the archived `release/<version>-<hash>/` stage from Task 3 and the same ordered plan.
- Produces: a rollback that is a re-upload of tested bytes, never a rebuild, and a record of whether it was rehearsed.

- [ ] **Step 1: Rehearse on the same host**

If a previous artefact exists (`release/` from an earlier release), re-upload it in the ratified order (assets → metadata → `sw.js` → `index.html`) and verify `/` serves its `data-version`. Then re-upload the current artefact and verify the current `data-version`. If no previous artefact exists, perform the first release only and record the rollback as **unexercised — first release**.

- [ ] **Step 2: Write the rollback procedure**

Record the exact sequence: select the archived stage, run the ordered upload with `index.html` last, do not build, do not touch `photos/`, do not delete; after the upload, verify `/`, one deny row, and the `data-version`. Record the trigger list from ADR-0007 §4 (site down, an original served, wrong language or missing copy, install or update broken, a live byte ceiling breached).

- [ ] **Step 3: Close and hand off**

Run:

```bash
gh issue close 129 --comment "Domain attached, deny live, v2 build served. Evidence: docs/build/i4b-deploy-verification.md. Rollback: <rehearsed|unexercised, first release>."
```

Expected: `Closed issue m-nti/ElsaTheExplorer#129`. If any row is `NOT ASSESSED` because B8 has not merged, keep #129 open with that row named, or open a follow-up that owns it; do not close over an unrun gate.

- [ ] **Step 4: Commit**

```bash
git add docs/build/i4b-deploy-verification.md
git commit -m "docs(#129): rollback procedure and release record"
```

---

## Stop conditions

Stop and report, without improvising:

- the owner has not given the first-deploy go;
- `nslookup` still returns the parking address from either resolver;
- the panel's destination is not exactly `ehren-elsa-v2`;
- `/photos/IMG_0018.jpeg` or `/photos/.cache/` returns 200 after step 0;
- the root `.htaccess` is absent remotely, or `/` returns 500 after it is uploaded;
- any curl row in Task 4 differs from its expected value;
- a credential would be printed, or `~/.netrc` is missing or unsafe;
- the upload plan contains a delete token, a second `photos/` path, or `index.html` before `sw.js`;
- the detail response equals the original's byte length;
- `photos/` would be written by the release.

A stop is a finding. Record the failing command and its output in `docs/build/i4b-deploy-verification.md`, file the follow-up if it is not fixable in this change, and do not re-run the upload to "see if it clears".

## Self-review

- **Spec coverage:** ADR-0007 §1 (release unit and server files), §2 (order), §3 (identity), §4 (rollback), §5 (live verification), §6 (manual cadence); ADR-0009 §3 (MIME and worker revalidation); the audit's three findings; the ticket's five acceptance criteria. Task 1 covers the missing deploy files, Task 2 the domain and DNS, Task 3 the build and upload, Task 4 every live assertion, Task 5 the rollback.
- **Step scan:** each owner step has one panel action and one verify command with an expected value; each repo step has a file, a test, a red command, a green command and a commit. No step says "check the site".
- **Type consistency:** `SERVER_FILES`, `REMOTE_DIR`, `ehren-elsa-v2` and the six relative paths are used identically in the script, the tests, the checklist and the verification table.
- **Review Focus:** each line names the task and the command that catches it. The original-served risk is Task 4's deny row; the parking risk is Task 2's two-resolver check; the unparsed `.htaccess` is Task 4's header row; the rebuild-instead-of-rollback risk is Task 5; the second docroot is Task 2's `pwd` check.
- **Proportion:** the plan is longer than the script change because the owner checklist and the curl matrix are the ticket. No upload is performed by the plan itself, and no credential appears.
