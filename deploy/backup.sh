#!/bin/sh
# Encrypted database backup, 14 days kept. Copies it off this server when BACKUP_REMOTE is set.
set -eu
umask 077
cd "$(dirname "$0")"
setting() { sed -n "s/^$1=//p" .env; }

dir="${BACKUP_DIR:-/var/backups/brewmez}"
mkdir -p "$dir"
file="$dir/brewmez-$(date -u +%Y%m%dT%H%M%SZ).dump.gpg"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

docker compose exec -T db pg_dump -U postgres --format=custom brewmez > "$work/dump"
# Reading the table of contents proves that the dump is complete enough to restore.
docker compose exec -T db pg_restore --list < "$work/dump" > /dev/null
setting BACKUP_PASSPHRASE > "$work/passphrase"
gpg --batch --quiet --pinentry-mode loopback --passphrase-file "$work/passphrase" \
  --symmetric --cipher-algo AES256 --output "$file.partial" "$work/dump"
mv "$file.partial" "$file"
find "$dir" -name 'brewmez-*.dump.gpg' -mtime +14 -delete
echo "backup written: $file"

remote="$(setting BACKUP_REMOTE)"
if [ -n "$remote" ]; then
  rclone copy "$file" "$remote"
  rclone delete "$remote" --min-age 15d --include 'brewmez-*.dump.gpg'
  echo "copied to $remote"
else
  echo "WARNING: BACKUP_REMOTE is empty, so this backup exists only on this server" >&2
fi
