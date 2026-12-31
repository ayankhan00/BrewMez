#!/bin/sh
# Creates deploy/.env with fresh random secrets. Usage: ./deploy/init-env.sh brewmez.com
set -eu
cd "$(dirname "$0")"
domain="${1:?usage: init-env.sh <domain>}"
case "$domain" in *[!a-z0-9.-]*) echo "give only the domain, like brewmez.com" >&2; exit 1 ;; esac
if [ -e .env ]; then
  echo "deploy/.env already exists; keeping it, because its secrets match the database" >&2
  exit 1
fi
umask 077
cat > .env <<ENV
DOMAIN=$domain
POSTGRES_PASSWORD=$(openssl rand -hex 24)
APP_DB_PASSWORD=$(openssl rand -hex 24)
IP_HASH_SECRET=$(openssl rand -hex 32)

# Backups cannot be opened without this. Keep a copy in your password manager.
BACKUP_PASSPHRASE=$(openssl rand -hex 24)
# An rclone remote and folder outside this server, for example drive:brewmez-backups
BACKUP_REMOTE=

# Optional error tracking. Run the deploy script again after changing these.
SENTRY_DSN=
VITE_SENTRY_DSN=
ENV
echo "created deploy/.env for https://$domain"
echo "copy BACKUP_PASSPHRASE from it to your password manager now"
