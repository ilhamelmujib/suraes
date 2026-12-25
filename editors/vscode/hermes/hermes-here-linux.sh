#!/bin/bash
# suraes-sandbox 2 (written by the suraes extension; a newer one replaces it)
# Run Hermes locked to one folder (HERMES_PROJECT, else the current one) with
# bubblewrap: it writes only there (and in its own state, caches, temp), and sees of the
# home folder only the project and the tools it needs. The macOS one is sandbox.sb.
# Usage: hermes-here [hermes args...]
PROJECT="${HERMES_PROJECT:-$PWD}"
PROJECT="$(cd "$PROJECT" && pwd -P)" || exit 1
H="$(cd "$HOME" && pwd -P)" || exit 1

# A folder that holds the home folder or the system would open what the sandbox closes.
case "$PROJECT/" in
  //|/run/*|/proc/*|/sys/*|/dev/*|/etc/*|/usr/*) refused=1 ;;
esac
case "$H/" in "$PROJECT"/?*) refused=1 ;; esac
if [ -n "$refused" ]; then
  echo "hermes-here: $PROJECT is too wide for Hermes. Open the folder of one project." >&2
  exit 1
fi
if ! command -v bwrap >/dev/null; then
  echo "hermes-here: bubblewrap (bwrap) is not installed. Run \"suraes: Set Up Hermes\"." >&2
  exit 1
fi

# A Hermes gateway outside a sandbox would run this session's commands unconfined: refuse
# until it is gone. One in a process namespace of its own is an earlier hermes-here, for
# another folder: it is stopped.
mine="$(readlink /proc/self/ns/pid)"
unconfined=""
other=""
for f in $(grep -la 'hermes_cli' /proc/[0-9]*/cmdline 2>/dev/null); do
  pid="${f#/proc/}"
  pid="${pid%/cmdline}"
  case "$(tr '\0' ' ' 2>/dev/null <"$f")" in *hermes_cli.main*"gateway run"*) ;; *) continue ;; esac
  ns="$(readlink "/proc/$pid/ns/pid" 2>/dev/null)" || continue
  if [ "$ns" = "$mine" ]; then unconfined="$unconfined $pid"; else other="$other $pid"; fi
done
if [ -n "$unconfined" ]; then
  echo "hermes-here: a Hermes gateway is running outside the sandbox (pid$unconfined)." >&2
  echo "Close other Hermes windows (or run: hermes gateway stop) and try again." >&2
  exit 1
fi
if [ -n "$other" ]; then
  echo "hermes-here: stopping the Hermes of another folder (pid$other)." >&2
  # shellcheck disable=SC2086
  kill $other 2>/dev/null
  sleep 1
fi

# Hermes's own write guard at the same folder (and its state).
export HERMES_WRITE_SAFE_ROOT="$PROJECT:$H/.hermes"

# The whole system read-only, without the ways out of a sandbox: /run holds the sockets of
# the session bus, systemd, Docker and Podman; /tmp those of X11 and ssh-agent.
args=(
  --ro-bind / /
  --dev /dev
  --proc /proc
  --tmpfs /tmp
  --tmpfs /var/tmp
  --tmpfs /run
  --unshare-pid
  --unshare-ipc
  --die-with-parent
)
for v in DBUS_SESSION_BUS_ADDRESS XDG_RUNTIME_DIR DISPLAY WAYLAND_DISPLAY XAUTHORITY \
  SSH_AUTH_SOCK DOCKER_HOST CONTAINER_HOST WSL_INTEROP; do
  args+=(--unsetenv "$v")
done
# other disks
for d in /mnt /media; do [ -d "$d" ] && args+=(--tmpfs "$d"); done
# names still resolve: resolv.conf is often a link into /run
resolv="$(readlink -f /etc/resolv.conf)"
case "$resolv" in /run/*|/mnt/*) [ -e "$resolv" ] && args+=(--ro-bind "$resolv" "$resolv") ;; esac
# (NixOS keeps its programs there)
args+=(--ro-bind-try /run/current-system /run/current-system)

# Of the home folder nothing, except these.
args+=(--tmpfs "$H")
for p in .local/bin .local/lib .local/share/uv .local/share/fnm .local/share/pnpm \
  .local/share/mise .config/git .config/pip .config/uv .config/fish .nvm .volta .fnm .asdf \
  .sdkman .bun .deno .rbenv .pyenv .cargo .rustup .suraes go fvm \
  .gitconfig .profile .bashrc .bash_profile .zshrc .zprofile .zshenv; do
  [ -e "$H/$p" ] && args+=(--ro-bind "$H/$p" "$H/$p")
done
for p in .hermes .cache .npm .gradle .konan; do
  mkdir -p "$H/$p"
  args+=(--bind "$H/$p" "$H/$p")
done
# Secrets stay closed inside allowed folders.
for p in .cargo/credentials .cargo/credentials.toml; do
  [ -e "$H/$p" ] && args+=(--ro-bind /dev/null "$H/$p")
done
args+=(--bind "$PROJECT" "$PROJECT")
# This script runs outside the sandbox: from inside it cannot be changed.
args+=(--ro-bind "$H/.hermes/hermes-here.sh" "$H/.hermes/hermes-here.sh")
# What is left of the home folder and of other disks is empty and in memory: writing there
# fails, instead of being lost at the end.
[ "$PROJECT" = "$H" ] || args+=(--remount-ro "$H")
for d in /mnt /media; do [ -d "$d" ] && args+=(--remount-ro "$d"); done
args+=(--chdir "$PROJECT")
# A program must not type into the terminal behind it (kernels from 6.2 can forbid it).
if [ ! -t 0 ] || [ "$(cat /proc/sys/dev/tty/legacy_tiocsti 2>/dev/null)" != 0 ]; then
  args+=(--new-session)
fi

# --cli: classic REPL, runs tools in this (sandboxed) process, not in a background gateway.
# `hermes-here acp` (editors: the suraes chat panel) runs the ACP server instead.
if [ "$1" != acp ]; then set -- --cli "$@"; fi
exec bwrap "${args[@]}" -- "$H/.local/bin/hermes" "$@"
