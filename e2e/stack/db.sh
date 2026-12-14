#!/usr/bin/env bash
# Builds the local end-to-end database: Supabase stub + all migrations + fixtures.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=kurinji_e2e
export PGHOST="${PGHOST:-/tmp}" PGPORT="${PGPORT:-54329}" PGUSER="${PGUSER:-postgres}"
psql -q -d postgres -c "drop database if exists $DB with (force)" -c "drop role if exists authenticator" -c "create database $DB"
run() { PGOPTIONS="-c client_min_messages=warning" psql -q -X -v ON_ERROR_STOP=1 -d "$DB" -f "$1" > /dev/null; }
run supabase/tests/00_supabase_stub.sql
for f in supabase/migrations/*.sql; do run "$f"; done
run e2e/stack/seed.sql
echo "e2e database ready"
