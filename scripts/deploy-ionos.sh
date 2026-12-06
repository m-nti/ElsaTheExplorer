#!/bin/sh
# scripts/deploy-ionos.sh — build, stage and (only after a typed confirmation)
# upload the Elsa the Explorer artefact to the IONOS webspace.
#
# Contract: docs/adr/ADR-0007-release-deploy.md (release unit, ordered upload,
# one-build rollback). Ticket #22 — the host capabilities — is still
# owner-blocked, so this script *assumes* the ADR-0007 §6 host contract instead
# of probing it: POSIX sh, node/npm, git, lftp 4.9+ with sftp through ssh, and
# `~/.ssh/known_hosts` populated out of band. A host that does not match fails
# closed; nothing is installed and nothing is degraded to make it work.
#
# Ticket #62 scope is exact: stage only `dist/` plus `photos.php` and
# `photos/.htaccess`. Root `.htaccess`, `robots.txt`, `photos.json` and the
# `photos/.cache/` skeleton are the rest of ADR-0007 §1 step 0 and are uploaded
# separately; they are deliberately not copied here.
#
# What this script never does:
#   - upload from the source checkout, or into the v1 `ehren-elsa` directory
#   - write, replace or delete anything under `photos/`; the deny file it ships
#     (`photos/.htaccess`) is the single allowed path there
#   - delete a remote file: no `mirror -e`, no `--delete`, no `rm`/`mrm`
#   - read a password from anywhere but `~/.netrc`, or print it
#   - trust an unknown host key, or fall back to `sftp:auto-confirm yes`
#
# Usage:
#   scripts/deploy-ionos.sh            # dry run: build, stage, print list + plan
#   scripts/deploy-ionos.sh --upload   # as above, then type the remote directory
#   scripts/deploy-ionos.sh --help
#
# Dry run performs no network I/O and needs no credentials. Upload mode checks
# `~/.netrc` (mode 600, or the NTFS ACL on Windows) and the host key before the
# build, prints the plan, and uploads only when the typed line is exactly
# `ehren-elsa-v2`.
set -eu

REMOTE_DIR=ehren-elsa-v2
V1_REMOTE_DIR=ehren-elsa

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
ROOT=$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)

usage() {
  cat <<'EOF'
Usage: scripts/deploy-ionos.sh [--dry-run | --upload | --help]

  --dry-run   Build, stage under release/, print the file list and the lftp plan.
              No credentials, no network. This is the default.
  --upload    Do the same, then require typing the remote directory before upload.
  --help      Print this text.

Environment (all optional; production defaults shown):
  DEPLOY_NETRC          default: $HOME/.netrc
  DEPLOY_KNOWN_HOSTS    default: $HOME/.ssh/known_hosts
EOF
}

say() { printf 'deploy-ionos: %s\n' "$*"; }
fail() { printf 'deploy-ionos: %s\n' "$*" >&2; exit 1; }

MODE=dry-run
while [ "$#" -gt 0 ]; do
  case "$1" in
    --upload) MODE=upload ;;
    --dry-run) MODE=dry-run ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; fail "unknown argument: $1" ;;
  esac
  shift
done

[ -f "$ROOT/package.json" ] || fail "no package.json at $ROOT — run this from the repository"
[ -f "$ROOT/photos.php" ] || fail "photos.php is missing from $ROOT"
[ -f "$ROOT/photos/.htaccess" ] || fail "photos/.htaccess is missing from $ROOT"

# The target is a constant, not an option: the v1 directory can never be named.
[ "$REMOTE_DIR" != "$V1_REMOTE_DIR" ] || fail "refusing to deploy into the v1 directory $V1_REMOTE_DIR"
case "$REMOTE_DIR" in
  ""|*/*|.|..) fail "unsafe remote directory: $REMOTE_DIR" ;;
esac

NETRC=${DEPLOY_NETRC:-${HOME:-}/.netrc}
KNOWN_HOSTS=${DEPLOY_KNOWN_HOSTS:-${HOME:-}/.ssh/known_hosts}

# Never print the file; only the machine name, which is not a secret.
netrc_host() {
  [ -f "$NETRC" ] || return 1
  awk '$1 == "machine" { print $2; exit }' "$NETRC"
}

# `command -v` classifies a Windows `.cmd` shim as non-executable on some Git
# Bash installs (MSYS does not map the NTFS ACL to an execute bit), yet running it
# by name works. Existence on PATH is the right test for the shim case.
has_on_path() {
  candidate=$1
  old_ifs=$IFS
  IFS=:
  for dir in $PATH; do
    if [ -n "$dir" ] && [ -f "$dir/$candidate" ]; then
      IFS=$old_ifs
      return 0
    fi
  done
  IFS=$old_ifs
  return 1
}

resolve_lftp() {
  if command -v lftp >/dev/null 2>&1; then
    LFTP_BIN=lftp
  elif has_on_path lftp.cmd; then
    # The documented Windows install is a `.cmd` shim.
    LFTP_BIN=lftp.cmd
  else
    fail "lftp not found — see docs/cross-machine/ionos/README.md"
  fi
}

resolve_npm() {
  if command -v npm >/dev/null 2>&1; then
    NPM_BIN=npm
  elif has_on_path npm.cmd; then
    # Same Windows shim story as lftp.
    NPM_BIN=npm.cmd
  else
    fail "npm not found — the build cannot run"
  fi
}

resolve_npm

# Everything that must be true before a build is worth running.
prepare_upload() {
  HOST=""
  [ -n "${HOME:-}" ] || fail "HOME is unset; ~/.netrc cannot be located"

  NETRC="$NETRC" sh "$ROOT/docs/cross-machine/ionos/check.sh" ||
    fail "credential check failed — nothing was uploaded"

  HOST=$(netrc_host) || fail "no machine entry in $NETRC"
  [ -n "$HOST" ] || fail "no machine entry in $NETRC"
  case "$HOST" in
    *[!A-Za-z0-9._:-]*) fail "unusable host name in $NETRC: $HOST" ;;
  esac

  [ -f "$KNOWN_HOSTS" ] ||
    fail "known_hosts is missing: $KNOWN_HOSTS — add the host key out of band (docs/cross-machine/ionos/README.md §2)"
  command -v ssh-keygen >/dev/null 2>&1 ||
    fail "ssh-keygen is missing; strict host-key checking cannot be verified, so the upload is refused"
  ssh-keygen -F "$HOST" -f "$KNOWN_HOSTS" >/dev/null 2>&1 ||
    fail "host key for $HOST is not in $KNOWN_HOSTS — StrictHostKeyChecking=yes would refuse it"

  resolve_lftp
}

if [ "$MODE" = upload ]; then
  prepare_upload
else
  # A dry run neither needs nor reads a credential file: the plan shows the
  # host's source, not the host, so evidence can be pasted without publishing
  # the owner's webspace name.
  HOST="<machine from ~/.netrc>"
fi

say "build: npm run build"
( cd "$ROOT" && "$NPM_BIN" run build ) || fail "npm run build failed — nothing was staged"
[ -f "$ROOT/dist/index.html" ] || fail "dist/index.html is missing after the build"

# Runtime data is not an artefact. Refuse before creating any stage directory so
# a mistaken build cannot leave uploadable photos on disk either.
[ ! -e "$ROOT/dist/photos" ] ||
  fail "dist/photos/ exists — photos/ is runtime data and never ships (ADR-0007 §1)"
for forbidden in _deploy legacy node_modules src scripts .git; do
  [ ! -e "$ROOT/dist/$forbidden" ] || fail "dist/$forbidden is not a release artefact"
done

VERSION=$(sed -n 's/^[[:space:]]*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$ROOT/package.json" | head -n 1) ||
  fail "cannot read the version from package.json"
[ -n "$VERSION" ] || fail "package.json has no version"
case "$VERSION" in
  *[!0-9A-Za-z.+-]*) fail "unusable version: $VERSION" ;;
esac

HASH=$( cd "$ROOT" && git rev-parse --short=12 HEAD 2>/dev/null ) ||
  fail "not a git repository — the build hash cannot be computed"
[ -n "$HASH" ] || fail "git rev-parse returned no build hash"

DIRTY=""
if [ -n "$( cd "$ROOT" && git status --porcelain )" ]; then
  DIRTY="-dirty"
  say "working tree is dirty — the build hash carries the -dirty suffix (ADR-0007 §3)"
fi

STAGE="$ROOT/release/$VERSION-$HASH$DIRTY"
case "$STAGE" in
  "$ROOT"/release/?*) ;;
  *) fail "refusing an unsafe stage path: $STAGE" ;;
esac
case "$STAGE" in
  */photos|*/photos/*) fail "refusing a stage inside photos/: $STAGE" ;;
esac
[ "$STAGE" != "$ROOT" ] || fail "refusing to stage into the repository root"

rm -rf "$STAGE"
mkdir -p "$STAGE"
cp -R "$ROOT/dist/." "$STAGE/" || fail "copying dist/ into the stage failed"
cp "$ROOT/photos.php" "$STAGE/photos.php" || fail "copying photos.php failed"
mkdir -p "$STAGE/photos"
cp "$ROOT/photos/.htaccess" "$STAGE/photos/.htaccess" || fail "copying photos/.htaccess failed"

WORK=$(mktemp -d "${TMPDIR:-/tmp}/elsa-deploy.XXXXXX") || fail "mktemp failed"
MANIFEST="$WORK/manifest"
PLAN="$WORK/plan.lftp"
cleanup() { rm -rf "$WORK"; }
trap cleanup EXIT HUP INT TERM

if [ -n "$( cd "$STAGE" && find . -type l -print )" ]; then
  fail "the stage contains a symlink; only regular files may ship"
fi
( cd "$STAGE" && find . -type f -print | sed 's|^\./||' | LC_ALL=C sort ) > "$MANIFEST"

while IFS= read -r rel; do
  [ -n "$rel" ] || continue
  case "$rel" in
    photos.php|photos/.htaccess) ;;
    photos/*) fail "refusing to stage $rel — photos/ is runtime data (ADR-0007 §1)" ;;
    assets/*|fonts/*|icons/*) ;;
    .git|.git/*|*/node_modules/*|node_modules/*|*/src/*|src/*|*/scripts/*|scripts/*|legacy/*|_deploy/*|release/*)
      fail "refusing to stage $rel — not a release artefact" ;;
  esac
  if printf '%s' "$rel" | grep -q '["\\]'; then
    fail "refusing a path with a quote or backslash: $rel"
  fi
done < "$MANIFEST"

grep -qx 'index.html' "$MANIFEST" || fail "index.html is missing from the stage"
grep -qx 'photos.php' "$MANIFEST" || fail "photos.php is missing from the stage"
grep -qx 'photos/.htaccess' "$MANIFEST" || fail "photos/.htaccess is missing from the stage"

# PWA completeness (ADR-0009 §3): a deploy without a worker or manifest is not
# an installable app, and a worker that names a file the stage does not carry
# fails its install. Every named URL must exist here, before any upload.
[ -f "$STAGE/sw.js" ] || fail "sw.js is missing from the stage"
[ -f "$STAGE/manifest.webmanifest" ] || fail "manifest.webmanifest is missing from the stage"
[ -d "$STAGE/icons" ] || fail "icons/ is missing from the stage"
grep -o '"url":"[^"]*"' "$STAGE/sw.js" | sed 's/^"url":"//; s/"$//' > "$WORK/precache" || true
[ -s "$WORK/precache" ] || fail "sw.js carries no precache manifest"
while IFS= read -r url; do
  case "$url" in
    /*|*..*|*\\*) fail "unsafe precache path: $url" ;;
  esac
  [ -f "$STAGE/$url" ] || fail "precaches a file that is not in the stage: $url"
done < "$WORK/precache"

COUNT=$(wc -l < "$MANIFEST" | tr -d ' ')
[ "$COUNT" -gt 0 ] || fail "the stage is empty"

say "staged $COUNT files in release/$VERSION-$HASH$DIRTY"
printf '  %10s  %s\n' bytes path
while IFS= read -r rel; do
  size=$(wc -c < "$STAGE/$rel" | tr -d '[:space:]')
  printf '  %10s  %s\n' "$size" "$rel"
done < "$MANIFEST"

# lftp is a native Windows binary under Git Bash; give it a Windows path. On a
# POSIX host cygpath does not exist and the staged path is already correct.
LCD=$STAGE
if command -v cygpath >/dev/null 2>&1; then
  LCD=$(cygpath -w "$STAGE" 2>/dev/null) || LCD=$STAGE
fi

# ADR-0007 §2 order: step 0 files, assets, fonts/icons, other directories,
# root metadata, sw.js, then index.html last. A rank prefix sorts the manifest;
# no upload instruction is written here that could delete a remote file.
ordered_paths() {
  while IFS= read -r rel; do
    case "$rel" in
      photos.php) rank=00 ;;
      photos/.htaccess) rank=01 ;;
      assets/*) rank=02 ;;
      fonts/*) rank=03 ;;
      icons/*) rank=04 ;;
      sw.js) rank=98 ;;
      index.html) rank=99 ;;
      */*) rank=05 ;;
      *) rank=90 ;;
    esac
    printf '%s\t%s\n' "$rank" "$rel"
  done < "$MANIFEST" | LC_ALL=C sort | cut -f2-
}

write_plan() {
  printf 'set sftp:auto-confirm no\n'
  printf 'set sftp:connect-program "ssh -a -x -o BatchMode=yes -o StrictHostKeyChecking=yes"\n'
  printf 'set net:timeout 20\n'
  printf 'set net:max-retries 1\n'
  printf 'set cmd:fail-exit yes\n'
  printf 'open "sftp://%s"\n' "$1"
  printf 'mkdir -p -f "%s"\n' "$REMOTE_DIR"
  printf 'cd "%s"\n' "$REMOTE_DIR"
  printf 'lcd "%s"\n' "$LCD"

  while IFS= read -r rel; do
    case "$rel" in
      */*) printf '%s\n' "${rel%/*}" ;;
    esac
  done < "$MANIFEST" | LC_ALL=C sort -u | while IFS= read -r dir; do
    printf 'mkdir -p -f "%s"\n' "$dir"
  done

  ordered_paths | while IFS= read -r rel; do
    printf 'put -o "%s" "%s"\n' "$rel" "$rel"
  done
  printf 'bye\n'
}

# The plan is generated, then read back before it can run. A guard on the
# generator is not enough: the file that lftp executes is what this checks.
assert_plan_is_additive() {
  plan=$1

  grep -q '^set sftp:auto-confirm no$' "$plan" ||
    fail "plan: sftp:auto-confirm no is missing"
  grep -q 'StrictHostKeyChecking=yes' "$plan" ||
    fail "plan: strict host-key checking is missing"
  if grep -qE 'auto-confirm[[:space:]]+yes' "$plan"; then
    fail "plan: auto-confirm yes is forbidden"
  fi
  if grep -qE '^[[:space:]]*(rm|mrm|mdelete|mdel|rmdir)([[:space:]]|$)' "$plan"; then
    fail "plan: a remote delete command is forbidden in every path"
  fi
  if grep -qE -- '--delete' "$plan"; then
    fail "plan: --delete is forbidden in every path"
  fi
  if grep -qE '(^|[[:space:]])-e([[:space:]]|$)' "$plan"; then
    fail "plan: mirror -e is forbidden in every path"
  fi
  if grep -qE '(^|[[:space:]])-E([[:space:]]|$)' "$plan"; then
    fail "plan: a delete-after-transfer flag is forbidden"
  fi

  lcd_count=$(grep -c '^lcd ' "$plan" || true)
  [ "$lcd_count" = 1 ] || fail "plan: expected exactly one lcd, found $lcd_count"
  grep -qF "lcd \"$LCD\"" "$plan" ||
    fail "plan: lcd does not name the staged artefact"

  if grep -E '^(put|mirror) ' "$plan" | grep 'photos/' | grep -v 'photos/\.htaccess' | grep -q .; then
    fail "plan: a path under photos/ other than the deny file is forbidden"
  fi

  last_put=$(grep '^put ' "$plan" | tail -n 1)
  [ "$last_put" = "put -o \"index.html\" \"index.html\"" ] ||
    fail "plan: index.html must be the last upload (ADR-0007 §2)"
}

write_plan "$HOST" > "$PLAN"
assert_plan_is_additive "$PLAN"

if [ "$MODE" = dry-run ]; then
  say "dry run — no credentials checked, no network I/O"
  say "upload order: assets/ -> fonts/ + icons/ -> manifest.webmanifest -> sw.js -> index.html"
  say "upload plan:"
  cat "$PLAN"
  exit 0
fi

say "upload plan:"
cat "$PLAN"

printf 'Type %s to upload: ' "$REMOTE_DIR"
typed=""
IFS= read -r typed || true
[ "$typed" = "$REMOTE_DIR" ] || fail "confirmation did not match — nothing was uploaded"

say "uploading to $REMOTE_DIR"
"$LFTP_BIN" -f "$PLAN" || fail "lftp failed"
say "upload finished"
