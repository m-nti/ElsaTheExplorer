#!/bin/sh
# Verify credential-file hygiene without reading or printing the password.
set -eu

# The deploy script checks the exact file it read; default to the lftp location.
netrc=${NETRC:-${HOME:-}/.netrc}

case "$(uname -s)" in
  MINGW*|MSYS*|CYGWIN*)
    # NTFS ignores chmod; the ACL is the security boundary, so delegate.
    here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
    ps1=$(cygpath -w "$here/check.ps1" 2>/dev/null || printf '%s' "$here/check.ps1")
    netrc_win=$(cygpath -w "$netrc" 2>/dev/null || printf '%s' "$netrc")
    exec powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$ps1" -Path "$netrc_win"
    ;;
esac

if [ ! -f "$netrc" ]; then
  echo "missing: $netrc" >&2
  echo "copy ~/.config/elsa/ionos/netrc.example to ~/.netrc and fill it locally" >&2
  exit 1
fi

if [ "$(uname)" = "Darwin" ]; then
  mode=$(stat -f '%Lp' "$netrc")
else
  mode=$(stat -c '%a' "$netrc")
fi

if [ "$mode" != "600" ]; then
  echo "unsafe mode $mode on $netrc; expected 600" >&2
  echo "fix with: chmod 600 ~/.netrc" >&2
  exit 1
fi

echo "credential file present with mode 600"
