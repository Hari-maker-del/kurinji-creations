#!/usr/bin/env bash
# Starts PostgREST against the local e2e database (binary path from POSTGREST_BIN).
set -euo pipefail
cd "$(dirname "$0")"
SECRET=$(node -e 'import("./env.mjs").then(m => process.stdout.write(m.JWT_SECRET))')
PORT=$(node -e 'import("./env.mjs").then(m => process.stdout.write(String(m.POSTGREST_PORT)))')
export PGRST_DB_URI="postgres://authenticator@/kurinji_e2e?host=${PGHOST:-/tmp}&port=${PGPORT:-54329}"
export PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon PGRST_JWT_SECRET="$SECRET" PGRST_SERVER_PORT="$PORT" PGRST_DB_POOL=10
exec "${POSTGREST_BIN:-/var/tmp/kctools/postgrest}"
