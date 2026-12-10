#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
: "${CHROMIUM_BIN:?Set CHROMIUM_BIN to a local Chromium executable.}"
bin=$(command -v -- "$CHROMIUM_BIN")
profile=$(mktemp -d "${TMPDIR:-/tmp}/access-guard-chromium.XXXXXX")
flags=()
# Only for an isolated test executor with no OS browser sandbox available.
if [[ ${E2E_ISOLATED_NO_SANDBOX:-0} == 1 ]]; then flags+=(--no-sandbox); fi
"$bin" "${flags[@]}" --headless=new --disable-dev-shm-usage --disable-background-networking \
  --no-proxy-server --no-first-run --remote-debugging-address=127.0.0.1 \
  --remote-debugging-port=0 --user-data-dir="$profile" \
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1' about:blank > "$profile/chromium.log" 2>&1 &
pid=$!
cleanup() {
  kill "$pid" 2>/dev/null || true
  wait "$pid" 2>/dev/null || true
  rm -rf -- "$profile"
}
trap cleanup EXIT
for ((i=0;i<75;i++)); do
  if test -s "$profile/DevToolsActivePort"; then break; fi
  if ! kill -0 "$pid" 2>/dev/null; then break; fi
  sleep 0.1
done
test -s "$profile/DevToolsActivePort" || { cat "$profile/chromium.log" >&2; exit 3; }
mapfile -t cdp < "$profile/DevToolsActivePort"
export ACCESS_GUARD_CDP="ws://127.0.0.1:${cdp[0]}${cdp[1]}"
node_modules/.bin/e2e run "$@"
