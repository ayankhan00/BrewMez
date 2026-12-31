#!/bin/sh
# Runs once, when the database volume is empty. The app gets its own role that owns only its
# database, so it never connects as the PostgreSQL superuser.
# No "set -u": without its executable flag this file is sourced by the image entrypoint.
set -e
psql -v ON_ERROR_STOP=1 -v password="$APP_DB_PASSWORD" -U postgres <<'SQL'
create role brewmez login password :'password';
create database brewmez owner brewmez;
SQL
