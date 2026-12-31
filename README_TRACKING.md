# BrewMez tracking README

What the project is, what is built, what is missing and what to do next, on one page.

**Snapshot:** 2026-12-24, commit `1a19709` on `main` plus the uncommitted bug fixes of that day. Checked against the code, not only against the
status file.

| For | Read |
| --- | --- |
| Setup, accounts, running locally | [README.md](README.md) |
| Detailed build log and 77 recorded decisions | [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) |
| Binding specification | [Technical Spec](<Coffee Ordering Platform Technical Spec (MVP First).md>) |
| Deploy, backups, training, dry run | [docs/pilot-runbook.md](docs/pilot-runbook.md) |
| Pulse menu, prices, option rules | [docs/pulse-seed-data.md](docs/pulse-seed-data.md) |

## 1. Where the project stands

**The R1 features are built except the audit log screen. Nothing is deployed, and the pilot has not started.**

| Chunk | Scope | Status |
| --- | --- | --- |
| 1 | Scaffold and database | Done |
| 2 | Staff login and tenancy | Done |
| 3 | Menu API and Pulse seed | Done |
| 4 | Admin screens | Done |
| 5 | Customer session and menu | Done |
| 6 | Order placement | Done |
| 7 | Floor approval and live updates | Done |
| 8 | Bar and kitchen stations, serving | Done |
| 9 | Billing, close, reopen, Today report | Done |
| 10 | Abuse controls and security | Done, with the gaps in section 2 |
| 11 | Pilot readiness | **Partial**: repo work done; deploy and dry run pending |
| 12 | Two-week pilot at Pulse | **Not started** |

Later releases, none started:

- **R2:** discounts, scheduled prices, dashboard v2, image upload, Urdu, Redis, row level security.
- **R3:** multiple branches, custom roles, stock.
- **R4:** in-app payment, NFC, takeaway, loyalty.

## 2. Open work

### Before the pilot

The bugs found in the 2026-12-24 review are fixed; the list is in `IMPLEMENTATION_STATUS.md` under
"Pre-pilot bug fixes". They are not committed yet, and migration 008 has to run on every database.

- [ ] **Build and start the Docker image once.** Never done successfully; this PC runs out of memory.
      The CI job `image` does it on the next push.
- [ ] **Buy a VPS and deploy.** The domain `brewmez.com` is registered. The files are in `deploy/`; follow
      [docs/deploy-hostinger-vps.md](docs/deploy-hostinger-vps.md).
- [x] **Free test site** on Railway and Supabase, no bank card needed, live since 2026-12-24:
      <https://brewmez-production.up.railway.app>, see
      [docs/deploy-railway-free.md](docs/deploy-railway-free.md). Not for daily use by the café.
- [ ] Add the menu, tables and accounts to the test site (one command in that guide).
- [ ] Set the production owner password. This is the only open box in the spec 11.11 checklist.
- [ ] Set `SENTRY_DSN` and `VITE_SENTRY_DSN`; add an uptime monitor on `/healthz`.
- [ ] Turn on the daily backup (`deploy/backup.sh`) and set its storage outside the server.
- [ ] Run the full load check: 50 phones, 20 orders a minute, 10 minutes, 20 staff streams. Only a
      15-second run with 3 phones is recorded.
- [ ] Pass the full-day dry run with 3 phones and 2 tablets, then rotate and print the table QRs.

### In the spec but missing from the code

`IMPLEMENTATION_STATUS.md` does not list the first three as open. No build chunk names the audit screen.

- [ ] **Audit log viewer** (screen A8, `GET /api/a/audit`). Rows are written and the `audit.view`
      permission exists, but there is no route or screen. Reading the log needs direct SQL.
- [ ] **Data cleanup jobs** (spec 7.8, 11.6). Order expiry is the only background job. IP hashes are
      not cleared after 30 days, old staff sessions are not deleted, and expired device sessions are
      not marked revoked. Expired sessions are still refused.
- [ ] **Missing audit rows.** Nothing is recorded for sold-out changes, pausing ordering or order
      expiry, all of which the spec lists. Settings and tax rate changes are not recorded either,
      though the spec does not list those.
- [ ] `GET /api/s/orders?status=pending` does not exist. `GET /api/s/floor` returns the same orders,
      so nothing is lost.

### Housekeeping

- [ ] Commit or discard the `package-lock.json` change. It only moves `tsx` from dev to runtime, to
      match `apps/api/package.json`. The committed lockfile also installs correctly.
- [ ] Remove the dev owner password written in the status file's environment notes.
- [ ] Move off Node 20 in the Dockerfile and CI. It reached end of life in April 2026.
- [ ] Decide whether both tracked copies of the `ui-ux-pro-max` skill (`.agents`, `.aider-desk`) are
      needed: 172 files in total.
- [ ] Add a linter and Dependabot or Renovate. The spec asks for both; decision 65 defers linting.

### Questions for Pulse with no answer recorded

The status file says there are no open questions, but these from spec 15 and 16.11 have no answer in
the repo:

- [ ] Logo, and whether customers order at `brewmez.com` itself or a subdomain.
- [ ] Opening hours and when the business day ends (seeded as always open, 4 am cutoff).
- [ ] Prices for Large sizes, and which drinks have one (every item has one size today).
- [ ] Whether the Rs. 10,000 order cap fits typical orders.
- [ ] Sales tax registration, and how the till issues invoices.
- [ ] Service charge, split payments and tips.
- [ ] Printed kitchen tickets.
- [ ] Wi-Fi reliability, tablet models, and who accepts orders during a rush.

Already answered: tax rates, one account per role, "Powered by BrewMez", seed menu final for R1.

## 3. Check results

| Check | Result on 2026-12-24 (Windows) |
| --- | --- |
| `npm run typecheck` | Pass |
| API tests | 171 of 171 pass on a temporary PostgreSQL 16 |
| Shared tests | 27 of 27; one fails again if git rewrites `openapi.json` as CRLF |
| `npm run openapi:check` | Pass; same CRLF caveat |
| `npm run web:build` | Pass (135 kB gzipped JS) |
| `npm run rate-limits:check` | Pass |
| `npm run secret:scan` | Pass; it does not catch the password noted above |
| `npm run security:audit` | 0 production vulnerabilities |
| `npm run e2e` | 3 of 3 pass, run in Edge on a temporary database |
| `load:check`, `restore:check` | Not run; last recorded 2026-12-05 |

CI passed on `1a19709`, before the fixes, on 2026-12-07: 154 API, 27 shared and 3 end-to-end tests.

Problems on this machine:

- No PostgreSQL is installed, so plain `npm test` fails with `ECONNREFUSED`. Run
  `docker compose up -d db` first.
- Memory was nearly full (about 1.2 GB free of 16), which also crashed some test workers.
- Windows Application Control blocked the `argon2` binary once. If tests or login fail with "An
  Application Control policy has blocked this file", that is the cause.

## 4. What the product does

Dine-in ordering for one coffee shop, Pulse Coffee in Pakistan. It is an ordering and table-bill
system, not a till: it does not take payments or issue tax invoices.

1. A customer scans the table QR, picks items and options, and sends an order. No account needed.
2. Floor staff accept or reject it. Every order needs approval; this is the main guard against pranks.
3. Accepting opens the table's session and sends one ticket each to the bar and the kitchen as needed.
4. Stations mark tickets preparing, then ready. Floor marks them served. The phone updates live.
5. Floor takes payment, records the method and closes the table, which signs out its phones.

```
Order:   pending -> accepted -> completed
         pending -> rejected | cancelled | expired (10 min)
Ticket:  new -> preparing -> ready -> served     (new -> ready allowed)
Table:   open on first accepted order -> closed as paid, no_payment or abandoned
         closed -> open again within 30 min (owner or manager)
```

### Roles

| Can do | Owner | Manager | Floor | Bar / Kitchen |
| --- | --- | --- | --- | --- |
| Accept, reject, bill, void, close, block a device | Yes | Yes | Yes | No |
| Move tickets to preparing or ready | Yes | Yes | No | Own station |
| Mark served | Yes | Yes | Yes | No |
| Mark items sold out | Yes | Yes | Yes | Yes |
| Menu, tables, basic staff, settings, Today | Yes | Yes | No | No |
| Reopen a table | Yes | Yes | No | No |
| Manage managers, reset passwords, security and tax settings | Yes | No | No | No |

### Screens

| Area | Routes |
| --- | --- |
| Customer | `/t/:qrToken`, `/menu`, `/cart`, `/orders`, `/orders/:id`, `/bill` |
| Staff | `/staff/login`, `/staff/floor`, `/staff/tables/:id`, `/staff/orders`, `/staff/new-order`, `/staff/availability`, `/staff/bar`, `/staff/kitchen` |
| Admin | `/admin/login`, `/admin/today`, `/admin/menu`, `/admin/option-groups`, `/admin/tables`, `/admin/orders`, `/admin/staff`, `/admin/settings` |

## 5. Rules that must not break

- Money is an integer in minor units (Rs. 520 = 52000). The server calculates every price.
- Menu prices exclude tax. Tax is added at payment: cash 16%, card 8%, wallet 8%, other 16%.
- Order lines keep a copy of names and prices, so later menu edits never change history.
- Every query filters by brand, and by branch where relevant. Ids for those come from the session.
- A table has at most one open session and a device at most one pending order, enforced by the database.
- A phone sees the bill only after one of its own orders has been accepted.
- Live events carry ids only. Screens refetch, and poll every 10 seconds if the stream drops.
- Migrations are plain SQL and go forward only. Write a rollback note for each.

Default limits:

| Limit | Value |
| --- | --- |
| Order total | Rs. 10,000 |
| Orders per device | 1 pending, 5 per hour |
| Requests per device | 60 per minute |
| Device session | 60 min idle, 240 min maximum |
| New sessions per IP | 120 per hour |
| Staff login | Locked 15 min after 5 failures; 20 attempts per 15 min per IP |

## 6. How it is built

| Part | Technology | Location |
| --- | --- | --- |
| API | Node, Express 4, TypeScript run with `tsx`, `pg` with plain SQL (no ORM) | `apps/api` |
| Web | React 18, Vite, React Router 7, TanStack Query, Tailwind 4, Zustand for the cart | `apps/web` |
| Shared | zod schemas, permissions, money helpers, OpenAPI contract | `packages/shared` |
| Database | PostgreSQL 16, 8 migrations | `apps/api/src/db/migrations` |
| Live updates | Server-Sent Events, in memory | `apps/api/src/realtime` |
| Tests | Vitest and Supertest; Playwright | `apps/api/test`, `e2e` |

One container serves both the API and the built web app. The contract has 61 operations: 8 customer,
24 staff, 28 admin and the health check.

API code is layered: `routes.ts` (input and permission) → `service.ts` (rules and transactions) →
`repository.ts` (SQL).

| To change | Start in |
| --- | --- |
| Ordering, approval, billing, tickets | `apps/api/src/modules/orders` |
| Customer session, opening hours | `apps/api/src/modules/customer` |
| Menu, prices, sold out | `apps/api/src/modules/menu` |
| Who can do what | `packages/shared/src/permissions.ts` |
| Request and response shapes | `packages/shared/src/openapi/schemas.ts`, then `npm run openapi:generate` |
| Screens | `apps/web/src/features/{customer,staff,admin}` |

**Run one API instance only.** Rate limits and live updates are held in memory, so they reset on
restart and are not shared between instances. R2 plans Redis for this.

## 7. Finish line for R1

All unproven until the pilot:

- [ ] A customer scans, orders with options, and sees the order accepted and served.
- [ ] Floor accepts and rejects with the sound alert; stations see only their own items.
- [ ] Floor voids a line, takes payment and closes; the table's phones are signed out.
- [ ] The owner edits prices, marks sold out, adds tables and staff, prints QRs and sees Today.
- [ ] Every spec 11.11 check and 12.1 test still passes at the end.
- [ ] Fewer than 1% of orders fail for system reasons over two weeks.

Log pilot issues in the "Pilot log" table in `IMPLEMENTATION_STATUS.md`, not here.

## 8. Keeping this file current

`IMPLEMENTATION_STATUS.md` stays the official record. At the end of each piece of work:

1. Run `npm run typecheck`, `npm test` and `npm run openapi:check`.
2. Update `IMPLEMENTATION_STATUS.md`.
3. Here, tick section 2, update the chunk table and section 3, and change the snapshot line.
