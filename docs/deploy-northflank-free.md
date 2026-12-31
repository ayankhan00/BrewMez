# Deploy BrewMez for free on Northflank

For testing, demos and a trial day. It runs the same Docker image and PostgreSQL 16 as the VPS setup,
with no code changes. Northflank says its free plan is not for production, so move to the
[VPS](deploy-hostinger-vps.md) before the café depends on it.

Terms checked on 2026-12-24: 2 services, 2 jobs and 1 database, always on, up to $20 of resources a
month, a bank card needed for verification. Button names may differ a little from this guide.

## 1. Account

1. Sign up at <https://northflank.com> and choose the free **Sandbox** plan. Add the card yourself.
2. In Billing, set a billing alert at $1.
3. Create a project named `brewmez`. Region: Delhi (`asia-south-delhi`) if offered, otherwise
   `asia-southeast`. The region cannot be changed later.
4. Connect GitHub and allow access to the `BrewMez` fork only.

## 2. Database

Create new, Addon, PostgreSQL:

| Setting | Value |
| --- | --- |
| Name | `brewmez-db` |
| Version | **16** (not the newest) |
| Deploy with TLS | Off: only the app inside the project connects to it |
| Publicly accessible | Off |
| Resources | The smallest plan, 1 replica |
| Backup schedule | Daily at 22:30 UTC (03:30 in Pakistan), type dump, keep 7 days or more |

## 3. Settings and secrets

Create new, Secret group, named `brewmez-env`, for runtime variables.

Under addons, link `brewmez-db`, pick `POSTGRES_URI` (not the `_ADMIN` one) and give it the alias
`DATABASE_URL`. Then add:

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `PORT` | `3000` |
| `TRUST_PROXY` | `1` |
| `LOG_LEVEL` | `info` |
| `IP_HASH_SECRET` | A random value, see below |
| `PUBLIC_BASE_URL` | `https://example.com` for now; step 5 sets the real address |

Make the random value on your PC and paste it straight into Northflank:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## 4. The app

Create new, Service, Combined (build and deploy):

| Setting | Value |
| --- | --- |
| Name | `brewmez` |
| Repository | Your `BrewMez` fork |
| Branch | `fix/pre-pilot-bugs-and-vps-deploy`, or `main` once the pull request is merged there |
| Build type | Dockerfile, at `/Dockerfile`, context `/` |
| Port | `3000`, HTTP, public |
| Resources | `nf-compute-50` if the plan allows it, otherwise `nf-compute-20` (512 MB is the minimum) |
| Instances | **1**. Never more: live updates and rate limits are kept in memory |

Health checks, all on port 3000:

| Probe | Check | Timing |
| --- | --- | --- |
| Startup | HTTP `/healthz` | every 10 s, 30 failures allowed |
| Readiness | HTTP `/healthz` | every 10 s |
| Liveness | **TCP**, not `/healthz` | every 30 s |

`/healthz` fails while the database restarts. As a liveness check it would restart the app as well.

Make sure the service inherits `brewmez-env`, then create it. The first build is also the first real
build of the image. The log should end with `applied 008_line_positions.sql` and `api listening`.

## 5. Set the real address

Copy the service's public `https://….code.run` address into `PUBLIC_BASE_URL`, with no `/` at the end,
and restart the service. Until it matches exactly, every sign-in and order is refused with 403.

Open `<address>/healthz`. It should answer without an error.

## 6. Add the menu, tables and accounts, once

Open the service's shell in Northflank and start `bash`. Use your own email:

```sh
cd /app
read -rsp 'Owner password (10+ characters): ' OWNER_PASSWORD; export OWNER_PASSWORD
OWNER_EMAIL=you@example.com npm run seed-pulse -w @brewmez/api
unset OWNER_PASSWORD
```

It prints one-time passwords for the staff accounts. Note them down; they are not shown again. Sign in
at `<address>/admin` and change the owner password.

## 7. Your own domain

Use **`order.brewmez.com`**. Northflank needs a special record type for a bare domain like
`brewmez.com`, while a subdomain needs only a normal CNAME.

1. In Northflank, Domains: add `brewmez.com`. It shows a TXT record.
2. In Hostinger hPanel, DNS for `brewmez.com`: add that TXT record, then verify in Northflank.
3. In Northflank add the subdomain `order`, and add the CNAME it shows in Hostinger. Verify.
4. Link `order.brewmez.com` to port 3000 of the service.
5. Change `PUBLIC_BASE_URL` to `https://order.brewmez.com` and restart the service.
6. In the admin, open Tables and download the QR codes again, because they contain the address.

Keep `order.brewmez.com` when you move to a VPS, and printed QR codes stay valid.

## 8. Check it

- [ ] A phone on mobile data opens a table QR and places an order.
- [ ] The floor screen shows it without a refresh, and the bar screen shows the ticket after accepting.
- [ ] The connection dot stays green for ten minutes.
- [ ] A manual dump backup finishes, and you can download it. Keep a copy on your PC.
- [ ] The Billing page still shows $0 to pay after a day.

## Problems

| What you see | What to do |
| --- | --- |
| `Missing required environment variable` | The service does not inherit `brewmez-env`, or the alias is not `DATABASE_URL` |
| `permission denied for schema public` | With the database's `_ADMIN` connection, run `grant all on schema public to "<normal username>";` |
| Sign-in gives 403 | `PUBLIC_BASE_URL` differs from the address in the browser |
| Killed, or out of memory | Use a plan with at least 512 MB |
| `self-signed certificate` | TLS is on for the database; turn it off |
| Forgotten owner password | In the shell: `npm run reset-owner-password -w @brewmez/api -- you@example.com` |

A new push to the branch builds and deploys again, and migrations run at start. Make a manual backup
before you push.
