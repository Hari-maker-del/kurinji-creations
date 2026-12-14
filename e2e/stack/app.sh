#!/usr/bin/env bash
# Builds and serves the storefront against the local e2e stack.
set -euo pipefail
cd "$(dirname "$0")/../.."
eval "$(node -e 'import("./e2e/stack/env.mjs").then(m => { for (const [k, v] of Object.entries(m.appEnv)) console.log(`export ${k}=${JSON.stringify(v)}`); console.log(`export PORT=${m.APP_PORT}`); })')"
export NEXT_DIST_DIR=.next-e2e NEXT_TELEMETRY_DISABLED=1
if [[ "${KC_E2E_SKIP_BUILD:-0}" != "1" ]]; then npx next build > .next-e2e-build.log 2>&1 || { tail -40 .next-e2e-build.log; exit 1; }; fi
exec npx next start -p "$PORT"
