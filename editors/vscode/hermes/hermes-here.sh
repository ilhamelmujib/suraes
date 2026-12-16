#!/bin/sh
# suraes-sandbox 1 (written by the suraes extension; a newer one replaces it)
# Run Hermes locked to one folder (HERMES_PROJECT, else the current one) with a
# macOS sandbox: it writes only there (and in its own state, caches, temp).
# Usage: hermes-here [hermes args...]
PROJECT="${HERMES_PROJECT:-$PWD}"
PROJECT="$(cd "$PROJECT" && pwd -P)" || exit 1
HOME_REAL="$(cd "$HOME" && pwd -P)"
cd "$PROJECT" || exit 1
# A Hermes gateway started outside the sandbox (by a plain `hermes`) would run
# this session's commands unconfined: refuse until it is gone.
unconfined=""
other=""
for pid in $(pgrep -f 'hermes_cli.main.*gateway run'); do
  # sandbox_check(pid) == 1: that gateway runs inside a sandbox (an earlier hermes-here).
  "$HOME_REAL/.hermes/tools/"python-*/bin/python3 -c '
import ctypes, sys
f = ctypes.CDLL(None).sandbox_check
f.restype = ctypes.c_int
f.argtypes = [ctypes.c_int, ctypes.c_char_p, ctypes.c_int]
sys.exit(0 if f(int(sys.argv[1]), None, 0) == 1 else 1)' "$pid" || { unconfined="$unconfined $pid"; continue; }
  # A sandboxed gateway of another folder would run this session in that folder's sandbox.
  root=$(ps eww -o command= -p "$pid" | tr ' ' '\n' | sed -n 's/^HERMES_WRITE_SAFE_ROOT=//p' | head -1)
  [ "$root" = "$PROJECT:$HOME_REAL/.hermes" ] || other="$other $pid"
done
if [ -z "$unconfined" ] && [ -n "$other" ]; then
  echo "hermes-here: stopping the Hermes of another folder (pid$other)." >&2
  "$HOME_REAL/.local/bin/hermes" gateway stop </dev/null >/dev/null 2>&1
  for i in 1 2 3 4 5 6 7 8 9 10; do pgrep -f 'hermes_cli.main.*gateway run' >/dev/null || break; sleep 1; done
fi
if [ -n "$unconfined" ]; then
  echo "hermes-here: a Hermes gateway is running outside the sandbox (pid$unconfined)." >&2
  echo "Close other Hermes windows (or run: hermes gateway stop) and try again." >&2
  exit 1
fi
# Point Hermes's own write guard at the same folder (and its state dir).
# launchctl stand-in (the real one is blocked by the sandbox).
export PATH="$HOME_REAL/.hermes/sandbox-bin:$PATH"
export HERMES_WRITE_SAFE_ROOT="$PROJECT:$HOME_REAL/.hermes"
# --cli: classic REPL, runs tools in this (sandboxed) process, not in the
# background gateway that launchd starts outside the sandbox.
# `hermes-here acp` (editors: the suraes chat panel) runs the ACP server instead.
if [ "$1" = acp ]; then set -- "$@"; else set -- --cli "$@"; fi
exec sandbox-exec -f "${HERMES_SANDBOX_PROFILE:-$HOME_REAL/.hermes/sandbox.sb}" \
  -D HOME="$HOME_REAL" -D PROJECT="$PROJECT" \
  "$HOME_REAL/.local/bin/hermes" "$@"
