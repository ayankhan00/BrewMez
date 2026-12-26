# Pilot runbook

Everything the shop needs to run BrewMez for the two-week R1 pilot. Spec sections 12.3 and 13.

## Environments

| Environment | Purpose | Database |
| --- | --- | --- |
| local | development, `npm run dev` + `npm run web:dev` | local `brewmez` |
| staging | dress rehearsal, real phones on the shop Wi-Fi | managed PostgreSQL, seeded copy of Pulse |
| production | the pilot | managed PostgreSQL with daily backups |

One container runs the API and the built web files. Build with `docker build -t brewmez .`
and run with:

```sh
docker run -d --name brewmez -p 3000:3000 \
  -e NODE_ENV=production \
  -e PORT=3000 \
  -e DATABASE_URL='postgres://user:pass@host:5432/brewmez?sslmode=require' \
  -e PUBLIC_BASE_URL='https://order.pulse.example' \
  -e IP_HASH_SECRET='<64 random hex>' \
  -e TRUST_PROXY=1 \
  -e LOG_LEVEL=info \
  -e SENTRY_DSN='<optional>' \
  brewmez
```

Put HTTPS in front of it (the edge or the host's load balancer) and point `PUBLIC_BASE_URL` at that
public https URL: the `ss`/`ds` cookies are `Secure` only when it is https (decision 14), and the
CSRF origin check compares against it. `TRUST_PROXY` must match the number of proxies.

The entrypoint runs `npm run migrate` before the app starts. On a database where the app user has no
DDL rights, set `RUN_MIGRATIONS=false` and run migrations from a deploy job with the migration user.
Migrations are up-only; keep the rollback note in `IMPLEMENTATION_STATUS.md` next to the release.

`VITE_SENTRY_DSN` is a build argument, not a runtime variable: pass it to `docker build
--build-arg VITE_SENTRY_DSN=...` so browser errors are reported too. The API reads `SENTRY_DSN` at
runtime. With neither set, error tracking is off and nothing else changes.

## First deploy

On a Hostinger VPS, follow [deploy-hostinger-vps.md](deploy-hostinger-vps.md) instead of steps 1 to 5.

1. Provision PostgreSQL 16, a database and two roles: the app role (DML only) and the migration role
   (DDL). Require TLS.
2. Set the environment variables above. Generate `IP_HASH_SECRET` with
   `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
3. Deploy the image; the entrypoint migrates if `RUN_MIGRATIONS=true`.
4. Enable the daily encrypted backup on the database provider (14 days retention) or run the dump
   command below from cron.
5. Seed exactly once, with a real owner password:
   `docker run --rm -e DATABASE_URL=... -e OWNER_EMAIL=... -e OWNER_PASSWORD=... brewmez npm run seed-pulse -w @brewmez/api`
   The owner must change that password at first sign-in. Delete the seed password from wherever it
   was stored afterwards.
6. Set the branch name, hours, tax rules and brand colour in A7, rotate the table QRs in A5, print
   them, and stick one on each table.
7. Point an uptime monitor at `GET /healthz` every minute, alerting by message.

## Backups and restore

- Provider option: daily automated backup, encryption at rest, 14 days retention. This is the
  preferred route for the pilot.
- Manual route: `pg_dump --format=custom --dbname="$DATABASE_URL" --file=brewmez-$(date +%F).dump`,
  then encrypt (`age -p` or `gpg -c`) and upload to storage. Keep 14 days.
- Restore tested once before the pilot: `npm run restore:check` (uses `DATABASE_URL`, restores into
  `<db>_restore_check`, compares row counts and drops it). On Windows add
  `PG_BIN="C:\Program Files\PostgreSQL\16\bin"`. Record the date in the 11.11 checklist.

## Monitoring and errors

- `GET /healthz` returns 200 when the database answers, 503 otherwise. Uptime monitor alerts on it.
- API errors are pino JSON logs. Set `SENTRY_DSN` (API) and build with `VITE_SENTRY_DSN` (web) to
  capture unhandled errors and browser errors. Request bodies, cookies and passwords are never
  logged.
- The staff screens show a green dot when SSE is live, an amber dot plus "Connection unstable" when
  it falls back to 10-second polling.

## Daily and weekly operations

Daily after close:

1. Open A1 Today. Compare `Paid` and `Tax collected` with the till. `Net paid + unpaid closes = billed`.
2. Check S2 "Recently closed" if any unpaid close looks wrong.

Weekly:

1. Review rejected and expired orders on A9/S8 for abuse or confusion.
2. Review voids in the order detail.
3. Confirm the backup ran, and run `npm run restore:check` on staging once a month.

## Paper backup (first week)

Keep printed copies of the menu and a pad of order slips at the counter. If the Wi-Fi or the system
fails:

1. Note the time in the slip pad.
2. Take orders on paper, mark table and time on every slip.
3. Send slips to bar and kitchen as usual.
4. When the system is back, tell the owner, enter those orders from S7 (`New order`) where practical,
   and settle the bills on the till. Note in the pad which paper orders were entered and which were
   settled outside the system so Today can be reconciled.

## Staff training checklist

Give every staff member ten minutes on a tablet before the pilot.

- Sign in at `/staff/login`; change the temporary password when asked.
- Tablet setup: tap "Sound on" (the browser needs one tap before audio works), confirm the green dot,
  add the page to the home screen (PWA, below).
- Floor: accept one tap; reject with one of the four reasons and an optional note; "View order" for
  the full ticket; "Block device" if a phone looks wrong; pause ordering at handover.
- Bar/kitchen: Start, then Ready. Only your own items appear. "Sold out" opens the availability
  drawer; turn an item off and back on.
- Floor: "Mark served" when the guest has the drink; open the table tile to void a line or close.
- Close: Mark paid → method → check the amount → Close table (or Close without payment with a note).
  Closing signs out the table's phones.
- Customers: scan the QR, choose size and options, pay at table or counter, follow the order on the
  phone. Second phone on an occupied table shows "New device" on the floor card.
- If a tablet goes offline: refresh once; if it stays amber, use the other tablet.

## PWA on the tablets

Open the ordering site in Chrome, then menu → "Install app" / "Add to Home screen". The manifest
gives the full-screen standalone window and the BrewMez icon. Sound permission survives only after
the first tap in each session, so the "Tap to enable sound" banner is expected after a restart.

## Dry run (the chunk 11 done-when)

Run one full day at the shop before the pilot, with 3 phones and 2 tablets:

1. Phones: scan two different tables and order a drink with a milk option and a food item. One phone
   opens the same QR twice to prove session reuse.
2. Tablets: one on the floor, one on bar or kitchen. Accept, Start, Ready, Mark served.
3. Floor: void one line, close one table with cash, one with card, one without payment with a note.
   Reopen a table inside the window.
4. Phone: confirm the order list, the progress strip and the bill; confirm the closed table's phone
   says "Scan again".
5. Abuse: pause ordering, confirm a phone is refused politely, resume; block a device and confirm it
   cannot rejoin.
6. A1 Today must match the till for the day.
7. Record every problem in `IMPLEMENTATION_STATUS.md` under the pilot section.

## Load check

Before the pilot, against staging (not production data):

```sh
BASE_URL=https://staging.example \
LOAD_QR_TOKEN=<any table token> \
STAFF_EMAIL=<owner email> STAFF_PASSWORD=<password> \
npm run load:check
```

Defaults: 50 phones, 20 orders/min for 10 minutes, 20 staff SSE connections. It prints p50/p95/p99
and fails when menu or order p95 is over 300 ms, any call fails, SSE events are missing or a stream
drops. The script accepts each order so device limits do not distort the result; use more phones
than `orders / 5` because each device may place five orders per hour.
