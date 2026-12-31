# Deploy BrewMez on a Hostinger VPS

One server runs three containers: Caddy (HTTPS), the app and PostgreSQL 16. The files are in
`deploy/`. The database is not reachable from outside.

This replaces the managed PostgreSQL of spec 12.2 for the pilot (decision 76). The cost of that
choice: the server is a single point of failure, so step 7 (backups off the server) is not optional.

## 1. Before you start

- Commit and push the code. The server gets it from GitHub.
- Wait for the CI job `image` to pass. It builds the image and runs this whole setup once.

## 2. Buy the server

In hPanel, buy a VPS: **KVM 1** or larger, Ubuntu 24.04 with Docker, in the location nearest
Pakistan. Add your SSH key there. Give it a firewall that allows only TCP 22, 80, 443 and UDP 443.

## 3. Point the domain at it

In hPanel, open DNS for `brewmez.com` and set these records, using the server's IP address:

| Type | Name | Value |
| --- | --- | --- |
| A | `@` | server IP |
| A or CNAME | `www` | server IP, or `brewmez.com` |

Remove the parking records for the same names, and any AAAA record. On 2026-12-24 the domain was only
parked and had no email. Wait until `nslookup brewmez.com` shows the server IP before step 5, or
Caddy cannot get the HTTPS certificate.

Decide the address before printing QR codes, because they contain it. Every subdomain of the address
must use HTTPS too, because the app sends HSTS with `includeSubDomains`.

## 4. Get the code and create the secrets

Connect with `ssh root@SERVER_IP`. The repository needs a login: create a key on the server with
`ssh-keygen -t ed25519`, then add `~/.ssh/id_ed25519.pub` on GitHub under the repository's
Settings, Deploy keys, without write access.

```sh
git clone git@github.com:ayankhan00/BrewMez.git /opt/brewmez
cd /opt/brewmez
sh deploy/init-env.sh brewmez.com
```

This writes `deploy/.env` with random secrets. Copy `BACKUP_PASSPHRASE` from it to your password
manager: without it the backups cannot be opened.

## 5. Start it

```sh
sh deploy/deploy.sh
curl https://brewmez.com/healthz
```

The first build takes a few minutes. Migrations run by themselves at every start.

## 6. Add the Pulse menu, tables and accounts, once

```sh
cd /opt/brewmez/deploy
read -rsp 'Owner password (12+ characters): ' OWNER_PASSWORD; export OWNER_PASSWORD
docker compose exec -e OWNER_EMAIL=you@example.com -e OWNER_PASSWORD app \
  npm run seed-pulse -w @brewmez/api
unset OWNER_PASSWORD
```

It prints a one-time password for each staff account. Note them down; they are not shown again. Then
sign in at `https://brewmez.com/admin`, change the owner password, set hours and taxes, rotate the
table QR codes and print them.

## 7. Backups

Set up storage outside this server, for example Google Drive:

```sh
apt install -y rclone gpg
rclone config
```

Put its name and folder in `deploy/.env`, like `BACKUP_REMOTE=drive:brewmez-backups`, then run one
backup and prove that it restores:

```sh
cd /opt/brewmez
sh deploy/backup.sh
sh deploy/restore.sh /var/backups/brewmez/<file>.dump.gpg
```

Then run it every day at 02:15 server time:

```sh
echo '15 2 * * * root cd /opt/brewmez && sh deploy/backup.sh >> /var/log/brewmez-backup.log 2>&1' \
  > /etc/cron.d/brewmez-backup
```

Backups are encrypted and kept for 14 days. Repeat the restore check once a month.

To go back to a backup, run `sh deploy/restore.sh --replace <file>`. It asks first, and keeps the
replaced database under another name.

## 8. Watch it

Point an uptime monitor at `https://brewmez.com/healthz`, every minute. For error reports, set
`SENTRY_DSN` and `VITE_SENTRY_DSN` in `deploy/.env` and run `sh deploy/deploy.sh` again.

## Updates and problems

- **Update:** `cd /opt/brewmez && git pull && sh deploy/deploy.sh`. It backs up first. The app is away
  for some seconds, so do it while the shop is closed.
- **Undo an update:** `git checkout <older commit>`, then `sh deploy/deploy.sh`. Migrations are not
  undone; see the rollback notes in `IMPLEMENTATION_STATUS.md`.
- **Logs:** `cd /opt/brewmez/deploy && docker compose logs --tail 100 app` (or `caddy`, `db`).
- **Lost owner password:**
  `docker compose exec app npm run reset-owner-password -w @brewmez/api -- you@example.com`
- Never run `docker compose down -v`: `-v` deletes the database.
