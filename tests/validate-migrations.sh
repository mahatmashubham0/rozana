#!/usr/bin/env bash
set -euo pipefail
export PATH="$(pg_config --bindir):$PATH"
export PGHOST="$(mktemp -d /tmp/raz-validate.XXXXXXXX)"
initdb -D "$PGHOST/db" -A trust -E UTF8 --no-locale >/dev/null
pg_ctl -D "$PGHOST/db" -l "$PGHOST/log" -o "-k $PGHOST -c listen_addresses=''" start
trap 'pg_ctl -D "$PGHOST/db" stop' EXIT
createdb migration_check
export DATABASE_URL="postgresql://$(id -un)@localhost:5432/migration_check?host=$PGHOST"
npm run db:validate
npm run db:deploy
psql -X -v ON_ERROR_STOP=1 -d migration_check -c 'CREATE ROLE razona_runtime LOGIN NOBYPASSRLS' -f prisma/runtime.sql -f tests/schema.sql >/dev/null
