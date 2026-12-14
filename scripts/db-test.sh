#!/usr/bin/env bash
# Builds a throw-away database from the migrations and runs the SQL test-suite.
# Requires a local PostgreSQL 15+ server. Never point this at Supabase.
#   PGHOST=/tmp PGPORT=54329 PGUSER=postgres scripts/db-test.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DB="${KC_TEST_DB:-kurinji_test}"
export PGHOST="${PGHOST:-/tmp}" PGPORT="${PGPORT:-54329}" PGUSER="${PGUSER:-postgres}"
psql -q -d postgres -c "drop database if exists $DB" -c "create database $DB"
run() { PGOPTIONS="-c client_min_messages=warning" psql -q -X -v ON_ERROR_STOP=1 -d "$DB" -f "$1" > /dev/null; }
run supabase/tests/00_supabase_stub.sql
for f in supabase/migrations/*.sql; do echo "migrate  $f"; run "$f"; done
# Re-running every migration must be safe (idempotency check).
if [[ "${KC_SKIP_RERUN:-0}" != "1" ]]; then
  for f in supabase/migrations/202611170000_*.sql supabase/migrations/2026121*.sql; do run "$f"; done
  echo "rerun    baseline + new migrations OK (idempotent)"
fi
for f in supabase/tests/[1-9]*.sql; do
  echo "test     $f"
  psql -q -X -t -v ON_ERROR_STOP=1 -d "$DB" -f "$f" 2>&1 | sed -E "s/^psql:[^ ]+ NOTICE:  /  /" | grep -v "^\s*$"; test "${PIPESTATUS[0]}" -eq 0
done
echo "database tests passed"
