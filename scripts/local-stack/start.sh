#!/usr/bin/env bash
# LOCAL DEVELOPMENT ONLY: starts Postgres, Supabase Auth, PostgREST and the gateway, then applies every migration from zero.
# Usage: scripts/local-stack/start.sh   (re-running it recreates the local database)
set -euo pipefail
export LC_ALL=C.UTF-8
ROOT=$(cd "$(dirname "$0")/../.." && pwd); S=${KC_STACK_DIR:-/opt/kc-stack}; PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}
AUTH_V=2.180.0; REST_V=13.0.7
JWT_SECRET=local-development-jwt-secret-at-least-32-chars
mkdir -p "$S"/{auth,rest,files}
[ -x "$S/auth/auth" ] || curl -sfL "https://github.com/supabase/auth/releases/download/v$AUTH_V/auth-v$AUTH_V-x86.tar.gz" | tar xz -C "$S/auth"
[ -x "$S/rest/postgrest" ] || curl -sfL "https://github.com/PostgREST/postgrest/releases/download/v$REST_V/postgrest-v$REST_V-linux-static-x86-64.tar.xz" | tar xJ -C "$S/rest"
for f in "$S"/*.pid; do [ -f "$f" ] && kill "$(cat "$f")" 2>/dev/null || true; rm -f "$f"; done
for _ in $(seq 40); do curl -s -o /dev/null http://127.0.0.1:9999/health || break; sleep .1; done
as_pg() { if [ "$(id -u)" = 0 ]; then setpriv --reuid=postgres --regid=postgres --clear-groups "$@"; else "$@"; fi; }
if [ ! -d "$S/pg" ]; then mkdir "$S/pg"; [ "$(id -u)" = 0 ] && chown postgres "$S/pg"; as_pg "$PGBIN/initdb" -D "$S/pg" -U postgres -A trust >/dev/null; fi
as_pg "$PGBIN/pg_ctl" -D "$S/pg" status >/dev/null 2>&1 || as_pg "$PGBIN/pg_ctl" -D "$S/pg" -o "-p 54322 -k /tmp -c fsync=off" -l /tmp/kc-pg.log -w start >/dev/null
P="psql -h /tmp -p 54322 -U postgres -v ON_ERROR_STOP=1 -q"
export PGOPTIONS="-c client_min_messages=warning"
$P -c "drop database if exists kurinji with (force)" -c "create database kurinji"
$P -d kurinji -f "$ROOT/scripts/local-stack/bootstrap.sql"
export GOTRUE_DB_DRIVER=postgres DATABASE_URL="postgres://supabase_auth_admin:local@127.0.0.1:54322/kurinji" GOTRUE_DB_NAMESPACE=auth \
 GOTRUE_SITE_URL=http://localhost:3000 API_EXTERNAL_URL=http://127.0.0.1:54321/auth/v1 GOTRUE_API_HOST=127.0.0.1 PORT=9999 \
 GOTRUE_JWT_SECRET=$JWT_SECRET GOTRUE_JWT_AUD=authenticated GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated GOTRUE_JWT_ADMIN_ROLES=service_role GOTRUE_JWT_EXP=3600 \
 GOTRUE_DISABLE_SIGNUP=false GOTRUE_MAILER_AUTOCONFIRM=true GOTRUE_EXTERNAL_PHONE_ENABLED=true GOTRUE_SMS_AUTOCONFIRM=false \
 GOTRUE_SMS_PROVIDER=twilio GOTRUE_SMS_TWILIO_ACCOUNT_SID=x GOTRUE_SMS_TWILIO_AUTH_TOKEN=x GOTRUE_SMS_TWILIO_MESSAGE_SERVICE_SID=x \
 GOTRUE_SMS_TEST_OTP="919000000001:123456,919000000002:123456" GOTRUE_SMS_TEST_OTP_VALID_UNTIL=2099-01-01T00:00:00Z GOTRUE_LOG_LEVEL=error \
 GOTRUE_RATE_LIMIT_ANONYMOUS_USERS=1000 GOTRUE_DB_MIGRATIONS_PATH="$S/auth/migrations"
(cd "$S/auth" && ./auth migrate >/tmp/kc-auth-migrate.log 2>&1) || { tail -5 /tmp/kc-auth-migrate.log; exit 1; }
$P -d kurinji -f "$ROOT/scripts/local-stack/auth-helpers.sql"
$P -d kurinji -f "$ROOT/supabase/setup/catalogue.sql"
for m in "$ROOT"/supabase/migrations/*.sql; do $P -d kurinji -f "$m" >/dev/null || { echo "FAILED: $m"; exit 1; }; done
(cd "$S/auth"; nohup ./auth serve >/tmp/kc-auth.log 2>&1 & echo $! >"$S/auth.pid")
PGRST_DB_URI="postgres://authenticator:local@127.0.0.1:54322/kurinji" PGRST_DB_SCHEMAS=public,storage PGRST_DB_ANON_ROLE=anon PGRST_JWT_SECRET=$JWT_SECRET PGRST_SERVER_PORT=3001 PGRST_LOG_LEVEL=error \
 nohup "$S/rest/postgrest" >/tmp/kc-rest.log 2>&1 & echo $! >"$S/rest.pid"
PORT=54321 FILES="$S/files" nohup node "$ROOT/scripts/local-stack/gateway.mjs" >/tmp/kc-gateway.log 2>&1 & echo $! >"$S/gateway.pid"
node -e '
const c=require("crypto"),b=o=>Buffer.from(JSON.stringify(o)).toString("base64url"),s=process.argv[1];
const t=r=>{const p=b({alg:"HS256",typ:"JWT"})+"."+b({role:r,iss:"local",exp:4102444800});return p+"."+c.createHmac("sha256",s).update(p).digest("base64url")};
require("fs").writeFileSync(process.argv[2],`NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${t("anon")}\nSUPABASE_SERVICE_ROLE_KEY=${t("service_role")}\nRAZORPAY_KEY_ID=rzp_test_local\nRAZORPAY_KEY_SECRET=local_secret\nRAZORPAY_WEBHOOK_SECRET=local_webhook\nRAZORPAY_API_BASE=http://127.0.0.1:54321/razorpay/v1\nCRON_SECRET=local_cron\nNEXT_PUBLIC_SITE_URL=http://localhost:3000\n`)' "$JWT_SECRET" "$S/env.local"
for _ in $(seq 40); do curl -sf http://127.0.0.1:54321/auth/v1/health >/dev/null && curl -sf http://127.0.0.1:54321/rest/v1/ >/dev/null && break; sleep .25; done
echo "Local stack ready. Copy $S/env.local to .env.local to use it."
