#!/usr/bin/env bash
# Designmate setup for macOS. Checks Node, then runs the setup core.
# Usage: ./setup.sh [--check] [--uninstall] [--force] [--yes]
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
NODE_BIN="${DESIGNMATE_NODE:-node}"
NODE_URL="https://nodejs.org/en/download"

MODE="install"
FORCE=""
YES=0
for arg in ${1+"$@"}; do
  case "$arg" in
    --check) MODE="check" ;;
    --uninstall) MODE="uninstall" ;;
    --force) FORCE="--force" ;;
    --yes) YES=1 ;;
    *)
      echo "[error] Unknown option: $arg"
      echo "Usage: ./setup.sh [--check] [--uninstall] [--force] [--yes]"
      exit 1
      ;;
  esac
done

if [ "$(uname -s)" != "Darwin" ]; then
  echo "[warn] This is not macOS. Designmate is tested on macOS and Windows. Continuing."
fi

# Offer to install Node with brew, only when a person is at the keyboard.
offer_node_install() {
  if [ -t 0 ] && command -v brew >/dev/null 2>&1; then
    local answer="n"
    if [ "$YES" = 1 ]; then
      answer="y"
    else
      printf 'Install Node now with "brew install node"? [y/N] '
      read -r answer || answer="n"
    fi
    case "$answer" in
      y|Y|yes|YES)
        echo "Running: brew install node"
        brew install node || { echo "[error] brew could not install Node."; exit 1; }
        echo "[done] Node is installed. Open a new terminal and run ./setup.sh again."
        exit 1
        ;;
    esac
  fi
  echo "Install Node 20.19 or newer (or 22.12 or newer) from $NODE_URL"
  echo "Then open a new terminal and run ./setup.sh again."
  exit 1
}

if ! command -v "$NODE_BIN" >/dev/null 2>&1 && [ ! -x "$NODE_BIN" ]; then
  echo "[missing] Node is not installed."
  offer_node_install
fi

VERSION="$("$NODE_BIN" --version 2>/dev/null || true)"
VERSION="${VERSION#v}"
MAJOR="${VERSION%%.*}"
REST="${VERSION#*.}"
MINOR="${REST%%.*}"
case "$MAJOR$MINOR" in
  ''|*[!0-9]*) MAJOR=0; MINOR=0 ;;
esac

OK=0
if [ "$MAJOR" -eq 20 ] && [ "$MINOR" -ge 19 ]; then OK=1; fi
if [ "$MAJOR" -eq 22 ] && [ "$MINOR" -ge 12 ]; then OK=1; fi
if [ "$MAJOR" -gt 22 ]; then OK=1; fi

if [ "$OK" != 1 ]; then
  echo "[wrong] Node ${VERSION:-unknown} is not supported. Designmate needs Node 20.19 or newer, or 22.12 or newer."
  offer_node_install
fi

if [ "$MODE" = "check" ]; then FORCE=""; fi  # --force does not apply to check
echo "Running: node scripts/setup.mjs $MODE${FORCE:+ $FORCE}"
# Node's fetch ignores proxy variables unless this is set. Never override the user's value.
if [ -z "${NODE_USE_ENV_PROXY+x}" ] && { [ -n "${HTTPS_PROXY:-}" ] || [ -n "${https_proxy:-}" ] || [ -n "${HTTP_PROXY:-}" ] || [ -n "${http_proxy:-}" ]; }; then
  export NODE_USE_ENV_PROXY=1
fi
set +e
if [ -n "$FORCE" ]; then
  "$NODE_BIN" "$ROOT/scripts/setup.mjs" "$MODE" "$FORCE"
else
  "$NODE_BIN" "$ROOT/scripts/setup.mjs" "$MODE"
fi
exit $?
