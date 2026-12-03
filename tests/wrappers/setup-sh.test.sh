#!/usr/bin/env bash
# Tests for setup.sh. Uses a fake node; never runs the real setup core.
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
if command -v cygpath >/dev/null 2>&1; then REPO_NATIVE="$(cygpath -m "$REPO")"; else REPO_NATIVE="$REPO"; fi
REAL_NODE="$(command -v node)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
SHIM="$TMP/node-shim"
printf '#!/bin/sh\nexec "%s" "%s/fake-node.mjs" "$@"\n' "$REAL_NODE" "$HERE" > "$SHIM"
chmod +x "$SHIM"

FAILS=0
pass() { echo "PASS $1"; }
fail() { echo "FAIL $1 :: $2"; FAILS=$((FAILS + 1)); }

# run_wrapper <version> <exit> <args...>; sets OUT, CODE, LOG
run_wrapper() {
  local ver="$1" ex="$2"; shift 2
  LOGFILE="$TMP/log.txt"; : > "$LOGFILE"
  OUT="$(FAKE_NODE_VERSION="$ver" FAKE_NODE_EXIT="$ex" FAKE_NODE_LOG="$LOGFILE" DESIGNMATE_NODE="$SHIM" \
    bash "$REPO/setup.sh" ${1+"$@"} < /dev/null 2>&1)"
  CODE=$?
  LOG="$(tr -d '\r' < "$LOGFILE")"
}

# The supported range, word for word as README.md says it ("- Node 20.19 or later ...").
README_NODE="$(grep '^- Node 20\.19 ' "$REPO/README.md" | tr -d '\r')"
if [ -n "$README_NODE" ] && [ "$(printf '%s\n' "$README_NODE" | wc -l | tr -d ' ')" = 1 ]; then
  pass "README states the Node range"; else fail "README states the Node range" "found [$README_NODE]"; fi
NEEDS="Designmate needs ${README_NODE#- }"

for v in v18.20.4 v20.18.1 v21.7.3 v22.11.0; do
  run_wrapper "$v" 0
  if [ "$CODE" = 1 ] && [ -z "$LOG" ] && echo "$OUT" | grep -qF "[wrong] Node ${v#v} is not supported." \
    && echo "$OUT" | grep -qF "$NEEDS" && ! echo "$OUT" | grep -q 'or newer'; then
    pass "rejects $v"; else fail "rejects $v" "code=$CODE log=[$LOG] out=[$OUT]"; fi
done

for v in v20.19.0 v22.12.0 v23.1.0 v24.15.0; do
  run_wrapper "$v" 0
  if [ "$CODE" = 0 ] && [ "$LOG" = "$REPO_NATIVE/scripts/setup.mjs install" ]; then
    pass "accepts $v"; else fail "accepts $v" "code=$CODE log=[$LOG] want=[$REPO_NATIVE/scripts/setup.mjs install]"; fi
done

run_wrapper v24.15.0 0 --check
if [ "$LOG" = "$REPO_NATIVE/scripts/setup.mjs check" ]; then pass "--check"; else fail "--check" "log=[$LOG]"; fi

run_wrapper v24.15.0 0 --uninstall --force --yes
if [ "$LOG" = "$REPO_NATIVE/scripts/setup.mjs uninstall --force" ]; then pass "--uninstall --force --yes"; else fail "--uninstall --force --yes" "log=[$LOG]"; fi

OUT="$(DESIGNMATE_NODE="$TMP/does-not-exist" bash "$REPO/setup.sh" < /dev/null 2>&1)"; CODE=$?
if [ "$CODE" = 1 ] && echo "$OUT" | grep -q 'nodejs.org' && echo "$OUT" | grep -qF "$NEEDS"; then pass "node missing"; else fail "node missing" "code=$CODE out=[$OUT]"; fi

run_wrapper v24.15.0 2
if [ "$CODE" = 2 ]; then pass "exit code passed through"; else fail "exit code passed through" "code=$CODE"; fi

if bash -n "$REPO/setup.sh"; then pass "bash -n"; else fail "bash -n" "syntax error"; fi

# proxy cases: run with a given environment prefix; read what the core saw
proxy_seen() {
  ENVLOG="$TMP/env.txt"; : > "$ENVLOG"
  (
    unset HTTPS_PROXY https_proxy HTTP_PROXY http_proxy NODE_USE_ENV_PROXY
    for kv in ${1+"$@"}; do export "$kv"; done
    FAKE_NODE_VERSION=v24.15.0 FAKE_NODE_ENV_LOG="$ENVLOG" FAKE_NODE_LOG="$TMP/log2.txt" DESIGNMATE_NODE="$SHIM" \
      bash "$REPO/setup.sh" < /dev/null > /dev/null 2>&1
  )
  SEEN="$(tr -d '\r' < "$ENVLOG")"
}
proxy_seen HTTPS_PROXY=http://proxy.invalid:8080
if [ "$SEEN" = "NODE_USE_ENV_PROXY=1" ]; then pass "proxy set -> 1"; else fail "proxy set -> 1" "seen=[$SEEN]"; fi
proxy_seen http_proxy=http://proxy.invalid:8080
if [ "$SEEN" = "NODE_USE_ENV_PROXY=1" ]; then pass "lowercase proxy -> 1"; else fail "lowercase proxy -> 1" "seen=[$SEEN]"; fi
proxy_seen
if [ "$SEEN" = "NODE_USE_ENV_PROXY=unset" ]; then pass "no proxy -> unset"; else fail "no proxy -> unset" "seen=[$SEEN]"; fi
proxy_seen HTTPS_PROXY=http://proxy.invalid:8080 NODE_USE_ENV_PROXY=0
if [ "$SEEN" = "NODE_USE_ENV_PROXY=0" ]; then pass "user value 0 kept"; else fail "user value 0 kept" "seen=[$SEEN]"; fi
if [ -f "$REPO/setup.sh" ] && ! grep -q "$(printf '\r')" "$REPO/setup.sh"; then pass "no CR in setup.sh"; else fail "no CR in setup.sh" "CR found or file missing"; fi

if [ "$FAILS" -ne 0 ]; then echo "$FAILS failed"; exit 1; fi
echo "all passed"
