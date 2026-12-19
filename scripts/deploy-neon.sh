#!/usr/bin/env bash
# Run from the repository root. Do not source the local development .env.
set -euo pipefail
set +x
read -rs -p 'Direct Neon owner URL (hidden): ' DATABASE_URL
printf '\n'
export DATABASE_URL
node <<'NODE'
let url;
try { url = new URL(process.env.DATABASE_URL); } catch {}
if (!url || !['postgres:', 'postgresql:'].includes(url.protocol)
    || !url.hostname.endsWith('.neon.tech') || url.hostname.includes('-pooler.')
    || !url.username || !url.password || url.pathname.length < 2
    || !['require', 'verify-full'].includes(url.searchParams.get('sslmode'))
    || [...url.searchParams.keys()].some(key => !['channel_binding', 'sslmode'].includes(key))) {
  console.error('Use the direct Neon connection string with TLS from Connect.');
  process.exit(1);
}
console.log('Migration target', url.hostname, url.pathname);
NODE
read -r -p 'Type deploy to apply migrations and grants: ' confirm
[[ "$confirm" = deploy ]] || exit 1
prisma db execute --schema prisma/schema.prisma --file prisma/hosted-preflight.sql
prisma migrate deploy
{ echo 'BEGIN;'; cat prisma/runtime.sql; echo 'COMMIT;'; } | prisma db execute --schema prisma/schema.prisma --stdin
prisma migrate status
