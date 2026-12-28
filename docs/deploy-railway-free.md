# Deploy BrewMez for free on Railway and Supabase

For testing and demos, without a bank card. Railway runs the Docker image; Supabase holds the PostgreSQL
database. Both are in Singapore. Live since 2026-12-24 at <https://brewmez-production.up.railway.app>.

Render and Northflank were tried first: both ask for a card, even on their free plans.

Limits, checked on 2026-12-24 (<https://docs.railway.com/reference/pricing/free-trial>):

- The trial lasts 30 days or $5 of usage. Then choose the **Free** plan, not Hobby, and redeploy.
- The Free plan includes $5 of usage a month. When it runs out, the app stops until the next month.
- On the Free plan the app sleeps when idle, has 0.5 GB of memory, and cannot use a custom domain.
- The database is limited to 500 MB, has no automatic backup, and pauses after a week without use.
- Supabase runs PostgreSQL 17, while the tests and the VPS use 16.

## Database

Supabase project `brewmez` (`rstcrsrbcwpynrlsexmt`), Singapore. Integrations, Data API, **Enable Data
API** must stay off: BrewMez does not use it, and it would offer the tables over the web.

## App

Railway service built from the `main` branch of the fork `Faraz-Wecrunch/BrewMez`, one replica, health
check `/healthz`, with these variables:

```text
NODE_ENV=production
PORT=3000
LOG_LEVEL=info
TRUST_PROXY=2
PUBLIC_BASE_URL=https://${{RAILWAY_PUBLIC_DOMAIN}}
DB_PASSWORD=<the Supabase database password>
DATABASE_URL=postgresql://postgres.rstcrsrbcwpynrlsexmt:${{DB_PASSWORD}}@aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres?uselibpqcompat=true&sslmode=require
IP_HASH_SECRET=${{secret(48)}}
```

Railway puts two proxies in front of the app, so `TRUST_PROXY` must be `2`. With `1`, visitors share
Railway's addresses and so share the login limits.

Use only letters and numbers in the database password. The connection is encrypted but does not verify
Supabase's certificate, which is acceptable for test data only.

A push does not deploy by itself. Migrations run at each start, so take a backup before deploying.

## Menu, tables and accounts, once

In the service's Console tab:

```sh
bash
cd /app
read -rsp 'Owner password (10+ characters): ' OWNER_PASSWORD; export OWNER_PASSWORD; echo
OWNER_EMAIL=you@example.com npm run seed-pulse -w @brewmez/api
unset OWNER_PASSWORD
```

It prints one-time staff passwords. Note them down, then sign in at `/admin`.

## Backups

Run `pg_dump` version 17 with the database address, and keep the file off Supabase.
