#!/bin/sh
# ./deploy/restore.sh <file>            restores into a scratch database, prints counts, drops it
# ./deploy/restore.sh --replace <file>  replaces the live database; the old one is kept, renamed
set -eu
umask 077
replace=false
if [ "${1:-}" = "--replace" ]; then replace=true; shift; fi
file="$(realpath "${1:?usage: restore.sh [--replace] <backup.dump.gpg>}")"
cd "$(dirname "$0")"

# Without /dev/null, docker would swallow the answer typed at the prompt below.
sql() { docker compose exec -T db psql -v ON_ERROR_STOP=1 -U postgres -qAt "$@" < /dev/null; }
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

sed -n 's/^BACKUP_PASSPHRASE=//p' .env > "$work/passphrase"
gpg --batch --quiet --pinentry-mode loopback --passphrase-file "$work/passphrase" \
  --decrypt --output "$work/dump" "$file"

sql -c 'drop database if exists brewmez_restore' -c 'create database brewmez_restore owner brewmez'
docker compose exec -T db pg_restore -U postgres --exit-on-error -d brewmez_restore < "$work/dump"
sql -d brewmez_restore -c "select 'items ' || count(*) from items union all
  select 'orders ' || count(*) from orders union all
  select 'payments ' || count(*) from payments union all
  select 'users ' || count(*) from users"

if [ "$replace" = false ]; then
  sql -c 'drop database brewmez_restore'
  echo "the backup restores correctly; the live database was not touched"
  exit 0
fi

printf 'Replace the LIVE database with this backup? Type replace to go on: '
read -r answer
if [ "$answer" != "replace" ]; then
  sql -c 'drop database brewmez_restore'
  echo "stopped; nothing changed"
  exit 1
fi
old="brewmez_before_$(date -u +%Y%m%d%H%M%S)"
# Whatever happens next, the app comes back up on the database named brewmez.
trap 'rm -rf "$work"; docker compose up -d --wait app' EXIT
docker compose stop app
sql -c "select pg_terminate_backend(pid) from pg_stat_activity
  where datname in ('brewmez', 'brewmez_restore')" > /dev/null
# One transaction: either both names change or neither does.
sql --single-transaction -c "alter database brewmez rename to $old" \
  -c 'alter database brewmez_restore rename to brewmez'
echo "restored; the previous database is kept as $old"
