#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../../.."
fixture=$(mktemp -d /tmp/kasip-menu.XXXXXXXX)
cleanup() {
  if [[ -f "$fixture/data/postmaster.pid" ]]; then
    pg_ctl -D "$fixture/data" -m fast -w stop >/dev/null
  fi
  rm -rf "$fixture"
}
trap cleanup EXIT
initdb -D "$fixture/data" -U postgres --auth=trust --no-locale -E UTF8 >/dev/null
pg_ctl -D "$fixture/data" -o "-c listen_addresses='' -k $fixture -c wal_level=logical" -l "$fixture/server.log" -w start >/dev/null
sql=(psql -X -h "$fixture" -p 5432 -U postgres -d postgres -v ON_ERROR_STOP=1 -q)
"${sql[@]}" -f tests/menu/db/bootstrap.sql
for migration in supabase/migrations/*.sql; do
  "${sql[@]}" -f "$migration"
done
"${sql[@]}" -f tests/menu/db/access.sql
