#!/usr/bin/env bash
# Integration tests only. The server binds a private Unix socket in a new directory.
set -euo pipefail
export PATH="$(pg_config --bindir):$PATH"
export PGHOST="$(mktemp -d /tmp/raz-auth.XXXXXXXX)"
initdb -D "$PGHOST/db" -A trust -E UTF8 --no-locale >/dev/null
pg_ctl -D "$PGHOST/db" -l "$PGHOST/log" -o "-k $PGHOST -c listen_addresses=''" start
trap 'pg_ctl -D "$PGHOST/db" stop' EXIT
createdb auth_test
export DATABASE_URL="postgresql://$(id -un)@localhost:5432/auth_test?host=$PGHOST"
export APP_DATABASE_URL="postgresql://razona_runtime@localhost:5432/auth_test?host=$PGHOST"
export WEB_ORIGIN=http://localhost:3390 PORT=3391 NODE_ENV=test
export SMTP_URL='' GOOGLE_CLIENT_ID=test-client GOOGLE_CLIENT_SECRET=test-secret MAIL_DIR="$PGHOST/mail"
npm run db:generate
npm run db:deploy
psql -X -v ON_ERROR_STOP=1 -d auth_test -c 'CREATE ROLE razona_runtime LOGIN NOBYPASSRLS' -f prisma/runtime.sql
psql -X -v ON_ERROR_STOP=1 -d auth_test -f tests/schema.sql
npm run build -w @serviceapp/api
PAYMENT_WEBHOOK_SECRET="$(node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))")" node --test tests/auth.test.mjs
node --test tests/checkout.test.mjs tests/preview.test.mjs
if [[ "${BROWSER_TEST:-}" = 1 ]]; then
  export MARKETING_ENABLED=false SITE_URL="$WEB_ORIGIN" RAZONA_BROWSER_TEST=1 NEXT_TELEMETRY_DISABLED=1 API_ORIGIN=http://127.0.0.1:3391
  NODE_ENV=production npm run build -w @serviceapp/web
  node tests/browser.mjs
fi
