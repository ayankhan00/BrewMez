#!/bin/sh
# First start and every update. Backs up a running database first, then builds and restarts.
set -eu
cd "$(dirname "$0")"
if [ -n "$(docker compose ps --status running -q db)" ]; then
  sh ./backup.sh
fi
docker compose build app
docker compose up -d --wait --wait-timeout 180
docker compose ps
