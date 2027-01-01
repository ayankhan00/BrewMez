# Implementation status

Last updated: 2026-12-24 · Current chunk: 11 repo work complete, deploy and dry run pending · Next: 12 (pilot and fixes)

## Done

### 2027-01-01 · Staff and admin panels

Applied the café design to the service and management screens. Added product imagery to
order creation, drafts, floor approvals, preparation tickets, bills, availability, catalog
management, option links, order details and top sellers. Catalog photos take precedence
when available. Name-only records use Pulse images or illustration fallbacks.
Added table and category controls for phones, sold-out filtering and report shortcuts.
Verified 96 captures across four widths, seven persistent browser tests, 199 automated
tests, typecheck, OpenAPI and production build. Updated the running LAN preview assets
without resetting its data. Physical pilot and deployment remain pending.

### 2027-01-01 · Customer menu photography

Added 76 distinct generated product images for Pulse Coffee, used when the café has no
configured image. Added a responsive photo grid and compact list, with matching images
on the item sheet and in the cart. Verified all 76 images on the live LAN demo and
checked widths of 320, 390, 768 and 1440px. All 199 automated tests, six browser tests,
typecheck, OpenAPI and production build passed. Product depictions are illustrative.

### 2027-01-01 · Café navigation and ordering refinements

Updated customer photography, menu browsing, cart quantities and item controls, staff floor
shortcuts and table filtering, admin mobile navigation, category management and report graphics.
Reviewed 124 captures across four widths. Three pilot flows passed and both new mobile tests
passed three consecutive times. Typecheck, build, OpenAPI and 199 tests passed after correcting
the order-code test's expected business date to use the existing 04:00 cutoff. No change to
production numbering. Physical pilot and deployment remain pending.

### 2026-12-31 · Modern café redesign

Introduced a forest and cream palette, locally bundled Fraunces and DM Sans, illustrated
menu fallbacks, a two-column menu on wider screens, compact staff controls, station colors
and a high-contrast admin sidebar. Reviewed 30 screens and states at 320, 360, 768 and
1440px in Edge with pilot data. No document overflow in 120 viewport captures. Typecheck,
web build, OpenAPI, 199 tests and three pilot browser flows passed. Physical dry run pending.

### 2026-12-31 · Seeded responsive review

Reviewed 26 route screens and five additional states in Edge at 320, 360, 768 and 1440px
using 76 seeded items and three test orders. Fixed narrow table cards, staff directory actions,
size fields, active navigation visibility, cart spacing and order history headings. Added staff
menu search and quick access to order review. No document overflow in the final 124 captures.
Typecheck, production build, OpenAPI check and test suite passed. Physical devices, alternate
permissions and the full pilot dry run remain outside this browser review.

### 2026-12-31 · Pre-pilot UI refinement

Applied an 8px spacing grid to customer, staff and admin layouts. Shared heading styles,
stronger supporting text contrast and 48px minimum shared controls retain the espresso palette.
Installed pixel-perfect-design in .agents/skills and archived the supplied copy in skill/.
Typecheck, production web build, OpenAPI check and 199 tests passed using isolated PostgreSQL.
Checked both sign-in pages and the scan prompt at 320, 768 and 1440px. Authenticated flows
still need visual verification during the dry run. Deployment and pilot status unchanged.

### Chunk 1 — scaffold and database

- npm workspaces monorepo at the repo root (`D:\Work\BrewMez`): `apps/api`, `packages/shared`,
  `docs/`, `docker-compose.yml`, `.env.example`, `tsconfig.base.json`, lockfile.
- `apps/api`: fail-fast config, pino JSON logging with cookie/auth redaction, request id
  (`X-Request-Id`, proxy value accepted when safe), `GET /healthz` (checks the database),
  `{ data }` / `{ error: { code, message } }` envelope, 404 and error handlers, graceful shutdown.
- Migrations 001–007, plain SQL, applied by `npm run migrate` (advisory lock, one transaction per
  file, `schema_migrations`). Verified: all seven apply to an empty database, a second run is a
  no-op. 007 adds the section 16 amendments: `branch_tax_rules`, payment tax columns, order
  `short_code`/`business_date`/`source`, branch order counters, close/reopen and settings columns.
- `packages/shared`: `formatMoney` (minor units, PG BIGINT strings accepted), status/role/station/
  payment/error-code constants, `ERROR_HTTP`, `PERMISSIONS` + `can()` covering the section 11.2
  matrix.
- Test harness: `brewmez_test` is dropped, recreated and migrated on every run; each test truncates.
  47 tests pass (27 shared, 20 API). Constraint tests prove the partial unique indexes, CHECKs,
  case-insensitive email index and RESTRICT foreign keys reject bad data (6.8 items 1, 2, 7, 9).
- OpenAPI contract (16.9): `packages/shared/openapi/openapi.json`, generated from zod schemas in
  `packages/shared/src/openapi/`. `npm run openapi:generate` rewrites it, `npm run openapi:check`
  fails on drift, and the shared test suite checks it on every `npm test`. `/healthz` is documented
  with 200/503 examples and the shared `ErrorResponse` schema lists every error code. The zod
  schemas are exported from `@brewmez/shared` for request validation and web types.
- Session bootstrap: `AGENTS.md` points every new session at the `brewmez-chunk` skill
  (`.opencode/skills/brewmez-chunk/SKILL.md`). It reads this file and section 14 of the spec,
  verifies the pending chunk against the repository, and reports the plan before code changes.
- Live check: server starts from `.env`, `GET /healthz` returns `{"data":{"status":"ok"}}` with a
  pino request line.
- Canonical seed data and branch settings stored at `docs/pulse-seed-data.md` (76 sellable items,
  option groups with explicit attachment rules, 10 tables, 5 staff, tax rates). It supersedes the
  menu-only note created earlier and is the input for chunk 3.
- Seed doc checked against the schema: PKR, Asia/Karachi, Rs. 10,000 cap, one size per item and the
  tax-by-method model all match. The 10 tables, 5 staff and tax rates are seed rows (chunk 3), not
  schema. 001 keeps the spec's `branches.tax_rate_bps` (0 in R1); 007 holds the per-method rates.

### Chunk 2 — auth and tenancy

- `POST /api/s/auth/login`, `POST /api/s/auth/logout`, `GET /api/s/auth/me` and
  `POST /api/s/auth/change-password`. Login sets the `ss` cookie; logout revokes it; me returns the
  user, role, brand and the user's branches. All four are in the OpenAPI contract with a
  `staffSession` cookie scheme.
- Passwords: argon2id at 19 MiB / 2 iterations / 1 lane (section 11.1), minimum 10 characters.
  Login always runs one verify (a dummy hash for unknown emails) and returns the generic
  "Invalid email or password". Five failures lock the account for 15 minutes; 20 attempts per
  15 minutes per IP return `rate_limited` with `Retry-After`.
- Sessions: 32 random bytes stored as a sha256 hash, 14-day sliding lifetime (refreshed at most
  hourly), httpOnly / SameSite=Lax, revoked on password change and reset. Login and failures are
  written to `audit_log` (`login.succeeded`, `login.failed`).
- Forced change (16.8): `must_change_password` is returned by login/me, the change-password route
  clears it and revokes every other session, and `rejectPasswordChangePending` returns
  `password_change_required` when mounted. Chunk 3 mounts it after `authenticate` on every menu
  router.
- Request hardening (11.4): helmet with the CSP (default-src self, img-src self data https,
  connect-src self, frame-ancestors none), 2-year HSTS, referrer no-referrer; every non-GET needs
  `X-Requested-By: web` and a matching Origin or Referer, and a JSON content type; JSON body limit
  100 KB (an oversized body returns 413). Parse and size errors use the `validation_failed`
  envelope.
- Tenant context comes only from the session cookie (`brandId`, `branchIds`, `userId`, `role`).
  `requirePermission(action)` uses the shared `can()` matrix. Branches are filtered by the user's
  brand, so a corrupt `user_branches` row cannot cross tenants.
- Scripts: `npm run create-owner -- <email> "<name>" [--brand-slug=<slug>]` (existing brand,
  temporary password printed once, forced change, all branches) and
  `npm run reset-owner-password -- <owner email>` (new temporary password, forced change, all
  sessions revoked, audit row). Both are tested through their exported functions.
- Cross-tenant harness in `test/tenancy.test.ts` + `test/auth-fixtures.ts`: two brands, their
  branches, users and live sessions; probes the branch scope and session identity of `me`. Every
  route added later must add its cross-tenant probe there.
- Tests: 51 API (up from 20) and 27 shared. No migration was needed; `must_change_password` was
  already in 007.

### Chunk 3 — menu API and seed

- 18 menu routes. Under `/api/a` behind `authenticate`, `rejectPasswordChangePending` and
  `requirePermission('menu.edit')`: categories (list, create, patch, reorder), items (list with
  sizes and attached option groups, create with at least one size, read, patch, add size), sizes
  (patch), option groups (list, create, patch, add option) and options (patch). Under `/api/s`
  behind `availability.toggle`: mark an item or option sold out, and list items/options with
  branch availability plus a `q` name search. All 18 are in the OpenAPI contract.
- A price change on `PATCH /api/a/sizes/:id` writes `price_history` and a `menu.price_changed`
  audit row in the same transaction; renaming a size or editing other fields writes neither.
  Only one size per item can be the default: create and add-size move the default atomically.
- Availability writes are branch/brand scoped and default to available when no row exists.
  Owner, manager, floor, bar and kitchen can toggle; management of the menu itself stays with
  owner and manager. Every menu query filters by `brand_id`.
- `npm run seed-pulse` imports the canonical menu from `docs/pulse-seed-data.md`: 9 categories,
  76 items (one size each), 4 option groups with 16 options, the 66 documented item/option-group
  links, 10 tables with random QR tokens, branch settings, the four tax rules, one owner
  (`OWNER_EMAIL`/`OWNER_PASSWORD`, forced password change) and one account each for manager, floor,
  bar and kitchen with printed one-time passwords (owner update 2026-12-04). A second run changes
  no counts, leaves an edited price alone and does not create a second owner or duplicate staff.
- The cross-tenant harness now probes the item list, a foreign price edit and a foreign sold-out
  toggle. Menu tests cover the role matrix, default-size handling, price history and audit,
  option editing, availability listing and validation errors; the seed test asserts all counts,
  spot prices in minor units, the attachment matrix and table/tax rows.
- Tests: 63 API (up from 51) and 27 shared. No migration was needed; 004 already has the menu
  tables.

### Chunk 4 — admin UI

- New web app at `apps/web`: React 18, TypeScript, Vite, React Router, TanStack Query and Tailwind
  v4. `npm run web:dev` serves it on 5173 and proxies `/api` to 3000, rewriting `Origin` to
  `PUBLIC_BASE_URL` so the section 11.4 CSRF check passes in dev. `npm run web:build` produces
  `apps/web/dist`. The API container does not serve the build yet; that is chunk 11.
- Login, logout and the forced password change screen (16.8) are the shell for every admin route.
  A must-change session sees only the change-password form; the layout and nav wait for it.
- A2 `/admin/menu`: categories with add, active toggle and drag reorder; items of the selected
  category with active toggle and size chips; search across every item; add item with its first
  size; clicking a chip edits the price inline and the save goes through a confirm dialog showing
  old → new. The confirm path was exercised against the seeded menu and wrote both `price_history`
  and `menu.price_changed`.
- A3 `/admin/menu/items/:id`: details (name, description, category, active, image URL), sizes
  table (name, price, default radio, active, add size) and the option-group checklist with drag
  order. Each section saves on its own. Price changes in the sizes table also pass through a
  confirm dialog. The server now refuses to deactivate the last active size, to unset the last
  default, or to deactivate the default while other active sizes exist, so A3's "exactly one
  default, at least one active" holds under a stale screen too.
- A4 `/admin/option-groups`: group list, name/min/max editor, options table with per-row save
  (name, extra, active) and add option. "Used by" lists the items that attach the group.
- A5 `/admin/tables`: list with active toggle, rename, add table, rotate QR (confirm: old printed
  code dies), Download QR and Print all. The download composes the PNG on a canvas with the table
  label and brand name under it; the print page is built with DOM nodes, never innerHTML.
- A6 `/admin/staff`: list with role select, active toggle and last login; add staff; reset password
  (owner only) and revoke sessions (owner only). Temporary passwords are shown once in a dialog with
  a copy button.
- A7 `/admin/settings`: branch (name, timezone, flat tax fields), brand (colour, logo URL, powered-by
  line), ordering and tables (pending TTL, order cap, device expiry, session rate, cutoff hour,
  stale hours, reopen window), the opening-hours editor and tax rules by payment method. Fields the
  matrix calls owner-only are disabled for managers and refused by the API.
- New admin API behind the existing session and permission middleware:
  `GET, POST /a/tables`, `PATCH /a/tables/:id`, `POST /a/tables/:id/rotate-qr`,
  `GET /a/tables/:id/qr.png` (PNG, no-store), `GET, POST /a/users`, `PATCH /a/users/:id`,
  `POST /a/users/:id/reset-password`, `POST /a/users/:id/revoke-sessions`,
  `GET, PATCH /a/branch-settings`. All nine new paths are in the OpenAPI contract.
- Rules enforced: only the owner creates or changes an owner or manager (`staff.manage_privileged`);
  managers may create floor/bar/kitchen; nobody can demote or deactivate themselves; reset and
  revoke are `staff.reset_password`; rotating a QR revokes the table's open device sessions; a
  duplicate label or email returns `validation_failed` with the field; a bad IANA timezone or hex
  colour is rejected; security settings (order cap, expiry, session rate, powered-by line, tax
  rules) are owner-only.
- Tests: 86 API (up from 63) and 27 shared. New `tables.test.ts`, `staff.test.ts` and
  `settings.test.ts` cover the role matrix, QR PNG signature, token rotation, temp-password login
  and forced change, self-guard, reset/revoke, defaults, timezone/colour validation and tenant
  isolation; the cross-tenant harness now also probes tables, users and branch settings. No UI tests
  yet: Playwright is chunk 11, so the web app is verified by typecheck, `vite build` and a manual
  smoke run of every screen against the seeded dev database.
- No migration was needed; the schema from chunks 1–3 already holds every field.

### Chunk 5 — customer session and menu

- `POST /api/c/session`: finds the table by `qr_token` where table, branch and brand are all
  active (unknown, inactive and foreign tokens are the same 404 `table_not_found`), refuses a
  blocked `client_device_id` with 403 `device_blocked`, applies the per-branch, per-IP session
  limiter, reuses a live `ds` session for the same table, otherwise inserts a device session
  (32 random bytes, sha256 hash, idle and hard expiry from `branch_settings`). Returns the brand
  theme (name, logo, colour, powered-by), branch name, table label, currency and ordering state.
- The `ds` cookie is httpOnly, SameSite=Lax, Secure when the public URL is https, path `/api/c`.
  It has no maxAge: the idle and hard expiries in the database are the real lifetime.
- `authenticateDevice` loads the session from `ds`, rejects missing cookies with 401 `unauthorized`
  and expired or revoked sessions with 401 `session_expired`, and slides `idle_expires_at` towards
  the hard expiry at most once a minute.
- `GET /api/c/menu`: active categories and items (sorted), active sizes, active option groups in
  the item's attachment order, and branch availability. Sold-out items and options stay in the
  payload with `available: false` (7.6); retired rows are gone. An item whose sizes are all
  inactive is not shown.
- ETag is a sha256 of the menu payload (ordering state included) and comes back with
  `Cache-Control: no-cache`; a matching `If-None-Match` answers 304 with no body.
- Ordering state (16.3) is returned by both routes: `open`, `reason` (`paused`, `outside_hours`,
  `none`) and a message. It reads `branches.ordering_enabled` and the `opening_hours` jsonb in the
  branch timezone, including windows that run past midnight.
- Web customer area: `/t/:qrToken` (C1, creates `clientDeviceId` once, starts the session, checks
  the cookie round-trip and shows the 16.10 cookie-blocked message when the menu cannot read it),
  `/menu` (C2, brand header, table label, search across categories, category chips, sections,
  sold-out badge, from-price, ordering banner with the add button disabled), the C3 bottom sheet
  (size radio, option groups as radios when max is 1 and checkboxes otherwise, required markers,
  unavailable options greyed, note, quantity 1–20, live total, add blocked until every min and max
  holds) and C7's scan-again and offline states.
- Cart store: Zustand persisted to localStorage, keyed by table qr token, so scanning another table
  starts empty. The sticky bar shows the count and total. The View cart action is disabled until C4
  arrives in chunk 6.
- Privacy footer with the exact 16.10 text and the "Powered by" line when the brand enables it.
- Tests: 105 API (up from 86) and 27 shared. `customer.test.ts` covers unknown/inactive tokens,
  blocked devices, the cookie flags and path, session reuse vs a second table, the per-IP limiter,
  the missing/expired/revoked cookie, sizes/option groups/availability, retired rows, ETag 304 and
  a changed ETag after a price edit, both ordering reasons and the outside-hours case.
  `ordering.test.ts` covers same-day, overnight, closed-day, equal-time and timezone windows. The
  cross-tenant harness now also proves each device session only sees its own brand's menu.
- No migration was needed.

### Chunk 6 — order placement

- `POST /api/c/orders` runs the 7.2 pipeline in order with the 16.3 ordering-open check first:
  ordering open, device not blocked, idempotency lookup (returns the existing order for the same
  device session and key before body validation), body validation, one pending order per device,
  5 orders per hour per device session, item/size/option load and active checks, branch
  availability, option min/max and duplicate rules, server price calculation (tax is 0 at order time,
  total equals subtotal, per decision 1), order cap, then a single transaction that allocates the
  per-business-date `short_code`, inserts the order, lines and option snapshots. After commit it
  writes `order.created` to the audit log.
- Idempotency: `orders(device_session_id, idempotency_key)` is reused by the pipeline and the route
  requires the `Idempotency-Key` header. The web cart keeps one key per send attempt and only
  regenerates it after a successful response.
- Order reads: `GET /api/c/orders` returns this device's orders from the last 24 hours, newest
  first; `GET /api/c/orders/:id` returns one own order; `POST /api/c/orders/:id/cancel` cancels a
  pending order and writes an audit row. A device cannot read or cancel another device's order.
- Expiry job: every 30 seconds, pending orders past `expires_at` become `expired` and are logged.
  Publishing `order.updated` to SSE waits for chunk 7; expiry writes no audit row yet.
- Device limits: `authenticateDevice` enforces 60 requests/minute per device session in memory and
  the order service enforces 5 orders/hour per device session in memory; both have `shortcut:`
  comments and the order limit returns `Retry-After`.
- C4 `/cart`: line list, quantity stepper, remove/edit (reopens C3 with the line), order note,
  required payment choice, total and `Send order`. It handles `session_expired`, `ordering_closed`,
  `pending_limit`, `order_cap_exceeded`, `item_unavailable` and `option_unavailable`; sold-out lines
  are marked and can be removed in one action. Success clears the cart and navigates to C5.
- C5 `/orders` and `/orders/:id`: 24-hour order list, detail with pending countdown and cancel,
  expired/rejected/cancelled reorder back into the cart (skipping unavailable items/options or
  broken option rules), accepted station progress from tickets, completed total, and a manual
  Refresh action. Live SSE updates wait for chunk 7.
- Shared/OpenAPI: added `ordering_closed`, order request/response schemas, order routes and the
  `Idempotency-Key` header to the contract; `openapi.json` regenerated and checked in sync.
- Tests: 117 API (up from 105) and 27 shared. `orders.test.ts` covers the 7.2 happy path, snapshot
  prices/names, idempotency, short codes, audit, pending limit, 5/hour with Retry-After, 60/min,
  order cap, paused/outside-hours ordering, blocked device, inactive table/branch/brand, item/size/
  option invalid and unavailable cases, inactive category/group, option min/max/duplicate rules and
  missing required groups with no active options, reads scoped to the device, cancel, invalid
  transitions and expiry. The cross-tenant harness now also probes a foreign order read and a
  write using another brand's item.
- No migration was needed; 005/007 already contain orders, short codes, business dates and counters.

### Chunk 7 — floor and approval with realtime

- Staff app shell: S1 `/staff/login` routes floor/manager/owner to `/staff/floor`, bar to
  `/staff/bar`, kitchen to `/staff/kitchen`. The layout shows branch, role, connection state, the
  Sound on/off toggle with the "Tap to enable sound" banner, and Log out. The wake lock is
  requested on mount and re-requested when the page becomes visible; it is released on unmount.
  The forced-change screen moved to `apps/web/src/components/ChangePasswordScreen.tsx` and is
  shared with the admin layout.
- S2 `/staff/floor`: pending cards oldest first with table label, minutes waiting, first 3 lines
  then "+N more", total, payment preference, the derived device label and the New device badge.
  Accept is one tap; Reject opens a sheet with the four reason chips and an optional note; View
  order shows the full order. A new pending card plays the chime (once sound is unlocked) and
  flashes for 3 seconds. Zone B is the table grid (Empty / Occupied with running total and minutes
  / Has ready items); Zone C lists ready tickets. The pause switch is a confirm dialog and shows
  the red "Ordering paused" label.
- API behind `authenticate`, `rejectPasswordChangePending` and `order.accept_reject`:
  `GET /s/floor`, `GET /s/menu`, `GET /s/orders/:id`,
  `POST /s/orders/:id/accept`, `POST /s/orders/:id/reject`, `POST /s/orders` (16.5) and
  `POST /s/ordering` (16.3). All seven are in the OpenAPI contract, as are the two SSE routes.
- Accept runs in one transaction: lock the order, reject a non-pending or expired one, find or
  create the open table session with `ON CONFLICT ... WHERE status = 'open'`, set accepted, insert
  one ticket per distinct station, write `order.accepted`. Two simultaneous accepts therefore end
  with one session and one ticket set; the loser gets `409 order_not_pending`. Reject stores one of
  the four reasons and writes `order.rejected`. The shared line builder (steps 6–9 of 7.2) now
  serves both customer and staff orders.
- Staff orders are created directly as accepted with a table session, tickets, `source = staff`,
  `created_by` and `order.created_by_staff`, keyed by `Idempotency-Key` per staff user. They skip
  the device, blocked-device, pending-limit, order-cap and ordering-open checks, so staff can take
  orders while customer ordering is paused.
- Realtime hub (section 9): in-memory channels `branch:{id}` and `device:{id}`, `text/event-stream`
  with ids, a 25-second heartbeat comment and `X-Accel-Buffering: no`. `GET /api/s/events` joins the
  staff branch channel; `GET /api/c/events` joins only the device's own channel. Publishing happens
  after commit from placement, accept, reject, cancel, the expiry job, staff orders, the pause
  switch and both availability toggles (those also fan out to live device sessions). Events carry
  ids only.
- Web realtime: `src/lib/events.ts` invalidates query keys on every event and refetches on reopen.
  After 3 failed opens it sets the unstable flag, shows the amber banner and the customer queries
  poll every 10 seconds (staff queries too). Clients never patch state from event payloads.
- Tests: 130 API (up from 117) and 27 shared. `floor.test.ts` proves accept creates one session and
  one ticket, two parallel accepts share that session, reject reasons and the second-decision
  refusal, expired accept, the role matrix, floor data and its running total, staff orders with
  tickets and idempotency, staff orders while paused, and the hub (channel isolation plus
  `order.updated` from expiry). The cross-tenant harness now probes floor data, order read/accept,
  staff orders and the staff menu across brands.
- No migration was needed. `npm run typecheck`, `npm test`, `npm run openapi:check` and
  `npm run web:build` all pass.

### Chunk 8 — stations and serving

- `GET /api/s/tickets?station=bar|kitchen` returns the active tickets (new, preparing, ready) with
  the station's own lines: quantity, item name, size, bold options and the line note, plus table
  label, short code, order age in minutes and status. Bar and kitchen are pinned to their own
  station; floor, manager and owner may pass either or omit it for both.
- `POST /api/s/tickets/:id/status` with `to` (preparing, ready, served) runs in one transaction with
  the ticket row locked. It enforces the 7.4 chain: new to preparing to ready to served, plus new
  straight to ready; no backward or repeated steps (`409 invalid_transition`). Bar and kitchen hold
  `ticket.preparing_ready` and only touch their own station; floor holds `ticket.serve` and only
  serves a ready ticket; manager and owner may skip forward. Serving the last open ticket marks an
  accepted order completed in the same transaction; `ticket.updated` is published after commit and
  `order.updated` (completed) on the device channel when that happens.
- The ticket routes live in their own router mounted before `staffOrdersRouter`, because that
  router's floor-only `order.accept_reject` middleware would otherwise reject bar and kitchen. A
  `requireAnyPermission` helper accepts either ticket action and the service decides the move.
- S3 `/staff/bar` and `/staff/kitchen`: three columns (New, Preparing, Ready), ticket cards with
  table label, minutes waiting (amber from 5, red from 10), station lines with options in bold and
  highlighted line notes, and one-tap Start and Ready. New tickets play the chime once sound is
  unlocked. Bar and kitchen route to their own station even on the other URL. Manager and owner can
  use either screen.
- S5 is reachable as the Sold out drawer on S3 and as `/staff/availability`: searchable items grouped
  by category and options grouped by group, each with an availability switch on the existing
  chunk 3 API. The spec's "who changed it last" line is not shown (see decision 48).
- S2's Mark served is enabled and calls the same ticket endpoint; Zone C and the table grid refresh
  from events. C5's per-station progress strip (built in chunk 6) now moves through Received,
  Preparing, Ready, Served as tickets advance, and a completed order shows Served with the total.
- Tests: 134 API (up from 130) and 27 shared. `tickets.test.ts` proves station scoping and forced
  own-station reads, new→preparing→ready→served, new→ready, order completion on the last served
  ticket, cross-role and cross-station refusals, backward/repeated moves, bad bodies and unknown
  ids. The cross-tenant harness now also probes ticket reads and a foreign status write.
- No migration was needed; 005 already has `order_tickets` with its statuses, timestamps and the
  one-ticket-per-station constraint. `npm run typecheck`, `npm test`, `npm run openapi:check` and
  `npm run web:build` all pass.

### Chunk 9 — billing

- S4 `/staff/tables/:id` loads `GET /api/s/tables/:id/bill`: accepted and completed orders grouped
  with per-line void, recorded payments, the remaining subtotal, live pay options per method, an
  optional till receipt number, paid close, close without payment (reason plus required note) and
  the "This bill is not a tax invoice." footer. Occupied table tiles on S2 link to it.
- C6 `/bill` loads `GET /api/c/bill`. The endpoint returns the running bill only to a device with an
  accepted order in the open session; any other device gets `403 bill_not_available`. The screen
  shows each order with voided lines struck through, the subtotal, the tax note built from
  `branch_tax_rules`, the payment-preference hint, the non-tax-invoice footer and a link from C5
  that appears only after an order is accepted.
- VOID: `POST /api/s/order-items/:id/void` takes a reason, marks the line `voided_at`/`voided_by`,
  recomputes the order subtotal/total, cancels tickets whose lines are all voided, writes
  `order_item.voided` and publishes the order and table updates. It is allowed on accepted orders
  and on completed orders while their session is open after a reopen.
- Close: `POST /api/s/table-sessions/:id/close` accepts either a paid close (`method`,
  `amountMinor`, optional `externalReceiptRef`) or a no-payment close (`reason` of `no_payment` or
  `abandoned` plus a required `note`). The server computes the remaining subtotal as session
  subtotal minus prior `payments.subtotal_minor`, then tax for the chosen method and compares the
  result with `amountMinor`; a stale screen gets `409 amount_mismatch`. Zero remaining writes no
  payment row. Close marks orders completed, tickets served, writes the payment and audit rows,
  sets `close_reason`, stores the receipt ref and revokes every table device
  (`revoked_reason='table_closed'`), publishing `session.revoked`.
- Reopen: `POST /api/s/table-sessions/:id/reopen` is owner/manager only, requires a closed session
  inside `reopen_window_min` and no other open session at the table (`409 reopen_window_passed` or
  `409 table_has_open_session`). It clears `closed_at`/`close_reason` and records
  `reopened_at`/`reopened_by`; devices stay revoked. `GET /api/s/table-sessions/recent` feeds the
  S2 Recently closed list, with a Reopen button disabled once the window has passed.
- Stale flag: S2 turns an occupied tile amber when the session's latest accepted order, served
  ticket or void (falling back to `opened_at`) is older than `stale_table_hours`, with the
  "Open a long time, check this table" note.
- Today: `GET /api/a/reports/today` (permission `reports.today`) returns paid, tax collected, net
  paid, billed, voided, orders, average, unpaid closes, top items and the method split for one
  business date. A1 `/admin` shows the cards and reconciliation hint and refreshes every minute.
- History: `GET /api/s/orders/history` filters by date or from/to, status and code/table search with
  a `(created_at, id)` keyset cursor. S8 `/staff/orders` and A9 `/admin/orders` share the screen and
  the read-only detail at `/staff/orders/:id` and `/admin/orders/:id` shows lines, who accepted or
  rejected, voids and session payments. `GET /api/s/orders/:id` now returns that staff detail.
- Tax: printed menu prices exclude tax. At order time tax is 0 and the total equals the subtotal; at
  payment tax is `(subtotal x rate_bps + 5000) / 10000` rounded down (halves round up) from
  `branch_tax_rules` (Pulse seed: cash 1600, card 800, wallet 800, other 1600). `payments` stores
  the subtotal and tax; `payments.amount_minor` is their sum. On a paid close
  `table_sessions.total_minor` is the sum of payment amounts; on a no-payment close it is the
  subtotal. Today reports tax collected and net paid alongside the existing paid total.
- Tests: 144 API (up from 134) and 27 shared. `billing.test.ts` proves the bill visibility rule,
  tax by method on close, the no-payment path and its note, amount mismatch, void and ticket
  cancellation, reopen inside and outside the window, the other-open-session guard, close after
  reopen charging only the remaining subtotal (with its own tax), Today reconciling
  paid/tax/net/billed with the payments, order history and detail, and the stale flag.
- No migration was needed; 007 already has `branch_tax_rules`, the payment tax columns, the close
  and reopen columns, and the settings. `npm run typecheck`, `npm test`, `npm run openapi:check` and
  `npm run web:build` all pass.

### Chunk 10 — abuse controls and security hardening

- **S6 block device.** `POST /api/s/devices/block` (`device.block`: owner, manager, floor) upserts
  `blocked_devices` for the caller's branch with an optional reason and a 1 hour, 24 hour or 7 day
  duration (default 24 hours). It revokes every live session of that client at the branch
  (`revoked_reason = 'device_blocked'`), publishes `session.revoked`, and writes one `device.blocked`
  audit row with the reason, duration, expiry and revoked session ids. A blocked device gets
  `403 device_blocked` from the next `POST /c/session` (the existing `isDeviceBlocked` check).
- **S6 screen.** Each pending card on S2 now has a Block device button (hidden for staff-entered
  orders, which have no device). The dialog shows the device label and when it first appeared, takes
  an optional reason and the duration, and refreshes the floor on success.
- **Floor payload.** Pending orders now carry `clientDeviceId` and `deviceFirstSeenAt` (earliest
  `device_sessions.created_at` for that client at the branch) alongside the chunk 7 `newDevice`
  badge and `deviceLabel`. OpenAPI schema and regenerated contract include the new fields and the
  block request.
- **Rate limits and abuse alerts.** `npm run rate-limits:check` verifies every limiter without a
  server: login 20 / 15 minutes per IP, session creates per branch + IP, device 60 requests/minute,
  orders 5/hour, each returning a positive Retry-After, and the >30 sessions/minute branch alert.
  API tests already prove the HTTP 429 + `Retry-After` path. `getFloor` logs a warn when more than
  20 pending orders are open, and session creation logs a warn above 30 creates/minute for one
  branch (11.5).
- **Headers and cookies.** Helmet sets the 11.4 CSP (`default-src 'self'`, `frame-ancestors 'none'`),
  HSTS, `no-referrer` and the default `nosniff`/frame protections; the existing header test covers
  CSP, HSTS and referrer. A new test flips `PUBLIC_BASE_URL` to https and proves both `ss` and `ds`
  become `Secure` (they are already HttpOnly, SameSite=Lax, with the right Paths).
- **Authorization and tenancy.** `permissions.test.ts` now sweeps the whole 11.2 matrix through the
  real `authenticate` + `requirePermission` middleware for every action × every staff role, with the
  existing default-deny checks. The cross-tenant harness now blocks a device from the other branch
  and proves the first branch's row and live session are untouched.
- **Dependency and secret scans.** `react-router-dom` moved from ^6.30 to ^7.18.7 (existing v6
  imports work unchanged), so `npm run security:audit` (`npm audit --omit=dev`) reports zero
  production vulnerabilities. `npm run secret:scan` scans tracked files for private keys, common
  token prefixes and tracked `.env` files and is clean. Dev-only vite/vitest/tinypool advisories
  remain and are part of the chunk 11 dependency refresh.
- **Logs.** pino removes `cookie`, `authorization` and `set-cookie`; request bodies are never
  logged, so tokens and passwords do not reach the log.
- The remaining 16.10 tests were already in place from chunks 5–9 (ordering pause/opening hours,
  stale table, no-payment close, reopen, close after reopen, staff order, short codes, business
  date, Today, change-password/forced change, reset-owner, OpenAPI sync); this chunk adds the
  security rows above.
- Tests: 151 API (up from 144) and 27 shared. No migration was needed; `blocked_devices` already
  existed in 003.
- `npm run typecheck`, `npm test`, `npm run openapi:check`, `npm run web:build`,
  `npm run rate-limits:check`, `npm run secret:scan` and `npm run security:audit` all pass.

### Chunk 11 — pilot readiness

- **Deployment image.** Multi-stage `Dockerfile` on `node:20-bookworm-slim`: install, build the web
  bundle, then a runtime stage with `npm ci --omit=dev`. `tsx` moved from dev to API runtime
  dependencies so `npm start` works in the slim image. `docker-entrypoint.sh` runs `npm run migrate`
  unless `RUN_MIGRATIONS=false`; the container runs as the non-root `node` user, and a node-based
  `HEALTHCHECK` calls `/healthz` (no curl in the image). `.dockerignore` keeps `node_modules`, `dist`, tests, e2e
  output and `.git` out of the context. Not built on this machine: Docker Desktop's daemon is not
  running, so the first real build is a deploy step.
- **Static app from the API.** When `NODE_ENV=production` or `WEB_DIST` is set, the API serves
  `apps/web/dist` and falls back to `index.html` for SPA routes, so one origin serves the app and the
  API (no Vite proxy in production). `WEB_DIST` is resolved from the repo root, so the `.env.example`
  value works under `npm run -w` (whose cwd is `apps/api`) and from any other directory; without
  that resolution `res.sendFile` rejected the relative path with a 500. `/api/*`, `/healthz` and
  paths with a file extension keep the JSON 404. `test/static.test.ts` covers the served index, the
  SPA fallback, the relative `WEB_DIST` and the API 404; tests and dev do not need a build.
  Production-mode smoke run on 2026-12-07 from the repo root: `/` and `/staff/floor` served the
  built index, `/healthz` returned ok, `/api/nope` returned the JSON 404, and the hashed asset,
  manifest and both icons loaded.
- **Error tracking.** `@sentry/node` is optional: it initialises only when `SENTRY_DSN` is set
  (`GIT_SHA` as release) and `errorHandler` reports 5xx exceptions. The web bundle initialises
  `@sentry/browser` only when the build-time `VITE_SENTRY_DSN` is set. Both are no-ops without a DSN,
  so tests and local runs need no account.
- **PWA manifest.** `manifest.webmanifest` plus `icon.svg` and `icon-maskable.svg` (brand colour
  `#1f2937`), linked from `index.html` with the theme colour, so the tablets can install the app to
  the home screen. No service worker: R1 has no offline ordering and a cached menu would go stale;
  the existing offline banner remains the fallback.
- **Playwright pilot flows.** Root `@playwright/test`, `playwright.config.ts` and `e2e/` run three
  serial flows against the `brewmez_e2e` database on API 3100 and Vite 5273: (1) order a latte with
  oat milk, accept, prepare, serve and close with cash; (2) staff reject with a reason, the customer
  reorders, a second order expires; (3) a second phone is flagged as a new device, then closing the
  table ends both sessions. `apps/api/scripts/prepare-e2e.ts` drops, recreates, migrates and seeds
  the e2e database as part of the API `webServer` command, because Playwright starts web servers
  before `globalSetup`. The suite found a real bug: `TableBillPage` posted `close` with the table id
  instead of the session id, so closing from the UI returned 404. Fixed to use
  `bill.sessionId`; the three flows pass in ~40 s.
- **Load check.** `npm run load:check` drives configurable virtual phones (default 50) at 20
  orders/min with 20 staff SSE listeners against a running API, prints p50/p95/p99 per endpoint and
  fails on p95 > 300 ms or unexpected errors. A short smoke run against the e2e API (3 phones,
  6 orders/min, 15 s, 2 SSE) passed every endpoint: login 151 ms, session 67 ms, menu 65 ms,
  order 50 ms, accept 20 ms p95, 16 SSE events, no disconnects. 304 responses from the menu ETag
  count as success.
- **Backups and restore.** `npm run restore:check` takes a `pg_dump`, restores it into a scratch
  database, then compares row counts for every tenanted table and fails on a mismatch. Proven
  locally against `brewmez` on 2026-12-05 (all counts matched). The runbook covers the scheduled
  dump, retention and the weekly restore drill.
- **README.** Root `README.md`: requirements, install (env + migrate + seed), the two-terminal dev
  run, the production-like single-process run and the check commands, plus the seeded accounts and
  how to reset their passwords, the table QR link format and where to find the links, and the
  behaviour that surprises first-time users (separate sign-in screens, no public menu, ordering
  pause, sound unlock).
- **Runbook.** `docs/pilot-runbook.md`: environments, first deploy, migrations and rollback, backups
  and restore, Sentry and alerts, daily and weekly operations, the paper backup for the first week,
  the staff training checklist, PWA install on the tablets, the dry-run script and the load check.
- **CI.** `.github/workflows/ci.yml` runs typecheck, OpenAPI sync, tests, `npm audit --omit=dev`, the
  secret scan, the web build and the Playwright suite on a PostgreSQL 16 service container. Lint is
  skipped because the repo has no linter; adding one is a separate change (decision 65).
- Tests: 154 API (up 3 for static serving) and 27 shared. `npm run typecheck`, `npm test`,
  `npm run openapi:check`, `npm run web:build`, `npm run secret:scan`, `npm run security:audit`,
  `npm run rate-limits:check`, `npm run e2e` (3 passed) and `npm run restore:check` all pass. No
  migration.
- **Not closed by code:** the staging/production deploy (host, domain, production owner password,
  Sentry DSN and the Docker build) and the full-day dry run with 3 phones and 2 tablets need real
  infrastructure and staff; both are written up in the runbook and tracked below.

### Pre-pilot bug fixes (2026-12-24)

A full code review found broken or misleading behaviour; all of it is fixed, with one regression
test per server fix in `apps/api/test/regressions.test.ts`.

- **Orders:** two items sharing an option group can be ordered together; lines keep their order;
  staff orders use the branch timezone and cutoff; voiding the last open ticket completes the order;
  blocking a phone rejects its waiting order; a reused idempotency key with a different cart is
  refused (decision 71).
- **Floor and tables:** the table total no longer doubles when both stations are ready; a table with
  an open bill or a waiting order cannot be deactivated; T2 sorts before T10.
- **Live updates:** bar and kitchen can open the event stream (they got 403); `menu.changed` is
  really published; rotating a QR tells its phones; streams end with the login; the browser retries
  a refused stream and polls meanwhile.
- **Menu admin:** category reorder works; only an active size can be the default; new entries go to
  the end of their list; blank or invalid prices and tax rates are refused instead of saved as 0.
- **Screens:** a single choice can be switched and an optional one cleared; a sold-out option can be
  removed from a cart line; carts follow live prices and say so; the staff draft survives a table
  change and a reload; "Sound off" mutes; a network drop no longer signs staff out; saving one
  settings section keeps edits in the others; the unused flat tax fields are gone from Settings.
- **Security headers:** the CSP allows the Sentry host from `VITE_SENTRY_DSN` (decision 74).
- Migration `008_line_positions.sql` adds `position` to `order_items` and `order_item_options`.
- Tests: 171 API (up from 154) and 27 shared.

### VPS deployment files (2026-12-24)

- `deploy/` and `docs/deploy-hostinger-vps.md` cover `brewmez.com` on one VPS (decision 76).
  Database setup, HTTPS, redirects, sign-in, live updates, backup and restore were tested locally
  with the app outside Docker. **The image itself is still unbuilt**; the new CI job `image` builds it
  and runs the whole setup on the next push.
- `.gitattributes` keeps shell scripts, `deploy/` and `openapi.json` on LF.

### Section 11.11 pre-pilot checklist

- [x] Cross-tenant test passes for every route — harness covers auth/session, menu, availability,
      tables, staff, settings, device sessions, order accept/read/staff-order and block device.
- [x] Authorization matrix test passes for every role and action — full 11.2 sweep, default deny.
- [x] Cookies are httpOnly, Secure, SameSite=Lax in production — both cookies; Secure proven by test.
- [x] CSP and HSTS headers present — helmet config plus header test.
- [x] Rate limits verified with a script — `npm run rate-limits:check`, plus 429 tests.
- [x] No secrets in the repository (secret scan clean) — `npm run secret:scan` (329 files).
- [x] Logs contain no tokens or passwords — cookie/authorization/set-cookie redaction, no bodies.
- [x] Backups run and one restore tested — `npm run restore:check` proved pg_dump → pg_restore →
      matching row counts against the dev database on 2026-12-05; the scheduled production dump is
      the ops step in the runbook.
- [ ] Default owner password changed, seed credentials removed — the seed no longer hardcodes an
      owner password (`OWNER_PASSWORD` from the environment, forced change at first sign-in) and all
      staff accounts get one-time passwords. The deployed production password is set with
      `npm run create-owner` during the first deploy (runbook, "First deploy"); pending that deploy.

## Next: chunk 12 (pilot and fixes)

Run two weeks at Pulse. Log every issue in this file. Exit when the R1 acceptance criteria hold,
then plan R2 from the real problems seen.

Before the pilot starts, the ops-owned chunk 11 steps still have to happen: choose the host and
domain, build and push the Docker image, set the production owner password and the Sentry DSN, turn
on the scheduled backup, and pass the full-day dry run with 3 phones and 2 tablets
(`docs/pilot-runbook.md`).

## Pilot log (chunk 12)

Every issue seen during the two-week Pulse pilot goes in this table while it is fresh: date, who
was on which screen, what happened, how bad, and what fixed it (or `open`). One row per order and
one row per screen or device problem. Leave the table empty until the pilot starts; the acceptance
list below is the exit condition.

| Date | Screen / role | What happened | Severity | Fix / status |
| --- | --- | --- | --- | --- |
|  |  |  |  |  |

Severity: `blocks` (orders cannot be taken), `hurts` (staff work around it), `cosmetic`.

R1 acceptance (spec section 13) — tick when the pilot proves it:

- [ ] A customer on a phone scans the table QR, orders a drink with size and options, and sees it
      accepted and served.
- [ ] Floor staff accept and reject from the tablet with the sound alert; bar and kitchen screens
      show only their own items.
- [ ] Floor can void a line, mark a table paid and close it; closing kills that table's device
      sessions.
- [ ] The owner can edit prices, mark sold out, add tables, print QR codes, add staff, and see Today.
- [ ] All 11.11 checks and all 12.1 tests still pass at the end of the pilot.
- [ ] Fewer than 1 percent of pilot orders failed for system reasons across the two weeks.

Exit: every row above ticked, no `blocks` issue open, then write the R2 plan from the log.

## Decisions that differ from the spec

1. **Tax by payment method (spec 16.12).** Menu prices exclude tax and stay as seeded. At order
   time `tax_minor` is 0 and `total_minor` equals the subtotal; tax is computed at payment from
   `branch_tax_rules`, so the receipt/bill is the only place it appears. `branches.tax_rate_bps`
   stays per 6.2 but is unused in R1 (0). The owner confirmed the rates on 2026-12-04: cash 1600
   (16 percent), card 800 (8 percent); wallet keeps the card rate and other the cash rate per
   16.12. `payments` stores `subtotal_minor` and `tax_minor`; `payments.amount_minor` is their sum.
2. **Order completion** happens on "all tickets served/cancelled" (7.4) and again idempotently when
   the table closes (7.5). Otherwise C5 can never render `Completed`, because closing revokes devices.
3. **Add `GET /s/orders/:id`** — S2's "View full order" has no endpoint in 8.2.
4. **Order line JSON also returns `itemId`, `sizeId`, `optionIds`** so C5 "Reorder" can rebuild the cart.
5. **`POST /a/users` assigns the user to every branch of the brand**; no request field, no API for
   `user_branches` in R1 (one branch, so invisible).
6. **DDL follows 6.2–6.7 exactly** where it conflicts with 6.1 (no `brand_id` on `item_option_groups`,
   `user_branches`, `order_item_options`), because 6.1 also says the DDL must exist exactly.
7. **No ORM; `pg` plus a ~60-line SQL runner** (`src/db/migrate.ts`), not node-pg-migrate. 16.13
   names node-pg-migrate, but the runner already does plain SQL, advisory lock and one transaction
   per file, so node-pg-migrate was removed rather than kept as a second unused path. The runner is
   up-only with no checksums (`shortcut:` comment in the file says when to upgrade).
8. **Ticket permissions split per 7.4**: `ticket.preparing_ready` = owner/manager/bar/kitchen,
   `ticket.serve` = owner/manager/floor. The 11.2 matrix shows floor on the advance row, but 7.4 says
   floor only marks served; the more specific rule wins.
9. **Owner is not a customer principal**: `order.place` / `order.view_own` belong to `device` only,
   matching the matrix ("no" for every staff role).
10. **Repo root is the working directory**, not a nested `coffee-platform/` folder.
11. **5 staff, not 4** (owner update 2026-12-02, repeated in the seed doc). Nothing in the schema
    depends on the count.
12. Shared source is imported as TypeScript (`exports: ./src/index.ts`). The production image still
    runs it through `tsx` rather than compiling a shared package (decision 64).
13. Seed rules from the canonical seed doc: "Piccolo", "Sandwich", Flavoured Latte seeded once under
    Hot Drinks, Wedges seeded as a kitchen item in Burgers and Magnetics, Cheese Foam is a Drink
    add-on (not Milk), Milk is excluded from the 8 drinks named in the doc, Drink add-ons skip V60,
    water and food, and Bread is required on the Chicken Caesar sandwich only. 76 sellable items.
14. **Session cookie Secure depends on the site URL.** `ss` sets Secure when `PUBLIC_BASE_URL` is
    https. Dev runs plain http on localhost, where a Secure cookie would be dropped; production
    uses https (11.9), so the cookie is Secure there.
15. **Login IP limit is per process** (`src/modules/auth/login-limiter.ts`, 20 attempts / 15 min).
    It resets on restart and is not shared between instances; chunk 10's rate limiters can replace
    it with a shared store. Marked with a `shortcut:` comment.
16. **Unknown-email failures are not audited.** `audit_log.brand_id` is NOT NULL and an unknown
    email has no tenant. Known-account failures are audited as `login.failed`.
17. **`rejectPasswordChangePending` is built and tested but not mounted yet.** Chunk 2 has no staff
    route other than change-password, me and logout, which are exempt. Chunks 3+ apply it after
    `authenticate` on every protected router.
18. **Wrong current password on change-password returns 401 `unauthorized`**, because 8.4 and 16.10
    define no dedicated code for it. Short new passwords are `validation_failed` with a
    `newPassword` field error.
19. **`create-owner` requires an existing brand** (uses the only brand or `--brand-slug`); brand
    and branch rows are created by the chunk 3 seed. This keeps the script from inventing tenant
    data.
20. **`seed-pulse` mirrors `docs/pulse-seed-data.md` inline** instead of parsing the markdown at
    runtime (16.13 says the script "reads from" the doc). Rupee prices become minor units. Running
    it again only fills gaps: it never duplicates rows, never overwrites a price or option delta
    edited in the admin, and never re-enables a retired item. Update the doc and the script
    together when the menu changes.
21. **Menu JSON keeps money as integer minor units** (numbers, not strings). PostgreSQL BIGINT
    comes back as a string, so the menu repository converts it to a number at the edge; request
    and response types are the shared zod schemas in `packages/shared`.
22. **Availability is written to `req.staff.branchIds[0]`** because R1 runs one branch per brand.
    The route checks the staff session, `availability.toggle` and brand ownership of the item or
    option. `currentBranchId()` in `middleware/auth.ts` holds the branch pick, and its `shortcut:`
    comment marks the upgrade point for multi-branch.
23. **Only price edits inside the menu API are audited** (`menu.price_changed` with old/new minor
    units and the item id). Category, item, size-name, option-group and option edits are not
    audited individually; publishing `menu.changed` on any menu edit is still open question 4.
    Seed updates are install-time data, not edits, so they write no history.
24. **`POST /a/users` generates the temporary password** and returns it once in the 201 body.
    8.3 lists "temporary password" among the create fields, A6 says it is shown once, and 16.13
    lists only email, name, role and branchIds as input. No branchIds field: the user joins every
    branch of the brand (decision 5).
25. **The QR image endpoint returns the bare QR PNG**; the table label and brand name are composed
    in the browser canvas when the owner downloads it (A5). This keeps the server free of an image
    library and native builds. `qrcode` (pure JS) is the only new dependency.
26. **A7's "session expiry minutes" is `branch_settings.device_idle_expiry_min`.** The hard expiry
    and the per-IP session rate sit next to it and are owner-only, as 11.2 requires.
27. **Owner-only settings fields** are the order cap, both device expiries, the per-IP session
    rate, the powered-by line and tax rules. Everything else in A7 stays open to managers.
28. **Admin UI dev uses a Vite proxy** on 5173 that rewrites `Origin` to `PUBLIC_BASE_URL`, because
    11.4 compares the write origin with the public site. Production serves the built files from the
    API origin, so the rewrite is dev-only and disappears when chunk 11 adds static serving.
29. **`POST /c/session` is the only customer route without `ds`.** A missing cookie answers 401
    `unauthorized`; a revoked or expired one answers 401 `session_expired`, which is what C7 acts
    on. The cookie has no maxAge; the database expiries are the lifetime, as 7.1 describes.
30. **Session creates are limited per branch and IP**, using `session_creates_per_ip_hour` from the
    branch. The counter is in memory and resets on restart (`shortcut:` comment); chunk 10 moves
    rate limiting to a shared store. The 60 requests/minute and 5 orders/hour device limits from
    7.7 are now enforced in memory by chunk 6 and carry the same upgrade `shortcut:` comments.
31. **The menu ETag is a sha256 of the payload**, ordering state included, sent with
    `Cache-Control: no-cache`. The web app stores the body and ETag per table qr token in
    localStorage and sends `If-None-Match`, so 304 reuses the cached menu.
32. **Ordering state is computed in TypeScript** from `ordering_enabled`, `opening_hours` and the
    branch timezone. A close time earlier than the open time is an overnight window, checked
    against the previous day after midnight; equal times mean closed. This keeps 16.3 out of SQL
    and unit-testable.
33. **The device label for chunk 7's New device badge is derived from the user agent** (Phone,
    Tablet, Device) when the session is created. S6 will show it; no extra field is needed.
34. **The sticky cart bar links to `/cart`** now that C4 exists. It is hidden when the cart is empty
    and uses the same cart store and totals as C3.
35. **The footer says "Powered by BrewMez"**; the owner confirmed that wording on 2026-12-04 and
    the Pulse domain/logo are still open for chunk 11. The line is hidden when `show_powered_by` is
    false.
36. **The ordering-open check is 7.2 step 1b, before blocked-device and idempotency handling**, as
    16.3 adds it. A retry of an order that was already accepted is therefore still refused once the
    branch pauses; there is no pending order to recover in that state.
37. **SSE publishing from order placement and expiry is deferred to chunk 7**, where the hub is
    built. Placement and cancel write audit rows; expiry only logs for now. C5 refreshes on demand
    until then.
38. **`short_code` and `business_date` are assigned inside the order insert transaction** using the
    `branch_order_counters` row, so a rollback never burns a code and concurrent inserts serialize
    on the counter. The business date uses the branch timezone and the configured cutoff hour.
39. **C5 reorder reads the live menu**, copies only lines whose item, size and options are still
    active/available with valid option rules, and reports skipped lines. It never trusts the
    snapshots alone for a new order.
40. **C5 ships a Refresh button rather than a custom pull gesture.** The browser's native
    pull-to-refresh and the button both refetch; the in-app gesture can follow with the PWA work in
    chunk 11. SSE remains the primary update path in chunk 7.
41. **Ticket transitions are chunk 8.** Chunk 7 creates the tickets and publishes `ticket.updated`
    because acceptance needs them, but Start/Ready/Served endpoints and the S3 station screens are
    the stations chunk. The floor's Mark served button is disabled with a note, and the station
    routes show a placeholder.
42. **The SSE hub is in memory** (`src/realtime/hub.ts`), as section 9 describes for one instance.
    `clearHub()` exists for tests only. Multi-instance needs Postgres `LISTEN/NOTIFY` or Redis.
43. **Realtime events carry ids only and clients never patch state from them**; every listener
    invalidates TanStack Query keys. The `useCustomerEvents`/`useStaffEvents` hooks reconnect
    themselves, refetch on every reopen, and after 3 failed opens switch the screen to 10-second
    polling with the amber banner (section 9).
44. **Staff menu and staff orders reuse the customer payload and line builder.** `GET /s/menu`
    returns the same shape as `GET /c/menu` so S7 can reuse C3's item sheet, and pricing/option
    rules run through the same `buildLines` used by 7.2.
45. **The staff order's pending TTL is a fixed 10 minutes**, and is never used because staff orders
    are created accepted. Its business date reads the branch timezone and cutoff (fixed 2026-12-24).
46. **`reject_reason` stores the reason key only** (`table_empty`, `item_unavailable`,
    `duplicate_order`, `other`); the free-text note goes to the audit row. C5 already maps the key
    through `REJECT_REASONS`.
47. **Station routes sit in their own router mounted before `staffOrdersRouter`.** That router's
    `requirePermission('order.accept_reject')` would otherwise reject bar and kitchen for every
    `/api/s` path. The new `requireAnyPermission` helper accepts `ticket.preparing_ready` or
    `ticket.serve`; the service then checks the exact state change.
48. **S5's "who changed it last" is not shown.** `branch_item_availability` and
    `branch_option_availability` store only the boolean, and sold-out changes write no audit row;
    adding a `changed_by` column is a migration with no pilot value yet. Upgrade with the audit
    screen or when the pilot asks.
49. **Ticket transitions require ready before served for the floor**, and bar/kitchen may go new
    straight to ready per 7.4. Manager and owner may skip forward through the chain. Repeating the
    current state is `409 invalid_transition`, not a silent no-op.
50. **Ticket moves are not audited.** The R1 audit list in section 6 does not name any ticket action;
    the order's completed status and the published events carry the outcome. Add
    `ticket.prepared`/`ticket.served` rows if the pilot wants a per-station history.
51. **The seed creates one account each for floor, bar, kitchen and manager** (owner answer
    2026-12-04), in addition to the owner. This overrides 6.9's owner-only seed. Emails are
    `manager@pulse.local`, `floor@pulse.local`, `bar@pulse.local` and `kitchen@pulse.local`; each
    gets a one-time temporary password printed by `npm run seed-pulse` and must change it at first
    sign-in. The owner edits roles later and can reset a password from A6.
52. **The seed menu in `docs/pulse-seed-data.md` is final for R1** (owner answer 2026-12-04); no
    replacement menu is expected before the pilot.
53. **`menu.changed` is published on every menu and settings edit**, including admin-only edits
    (owner left the choice to us, 2026-12-04; actually wired up 2026-12-24); clients invalidate their menu queries on the event.
54. **A9 reuses `GET /s/orders/history`.** Section 8.2 has no admin history endpoint and A9 shows the
    same columns, so the owner/manager admin screen calls the staff route (both hold
    `order.accept_reject`). The detail route is likewise `GET /s/orders/:id`.
55. **Reopen leaves table devices revoked.** Devices were killed by the close transaction and cannot
    be un-revoked safely, so a reopened session is staff-driven until guests scan again; a fresh scan
    creates a new device session on the same open table session.
56. **Branches without tax rules pay 0 tax.** `branch_tax_rules` has no database default; the seed
    writes the four Pulse rates and A7 creates or updates rows. A new branch starts at zero until
    the owner saves its rules, which matches the spec's "leave branches.tax_rate_bps at 0" default.
57. **S6 blocking always sets an expiry** (1, 24 or 168 hours; default 24). Re-blocking upserts on
    `(branch_id, client_device_id)` and refreshes the reason and expiry. All live device sessions of
    that client at the branch are revoked in the same transaction and the `device.blocked` audit row
    records them. A block is branch-scoped, so the same phone can still use another branch.
58. **The floor payload exposes `clientDeviceId` and `deviceFirstSeenAt`** for S6. First seen is the
    earliest `device_sessions.created_at` for that client in the branch; staff-entered orders have
    nulls and no Block device button. The existing `newDevice` flag and user-agent label are enough;
    no new device columns.
59. **Rate limiters stay in memory for R1** (decisions 15 and 30). `npm run rate-limits:check`
    verifies the limits and Retry-After directly without a server; a shared store is still the
    multi-instance upgrade path.
60. **`react-router-dom` is 7.18.7** to clear the production audit (open-redirect and ReDoS
    advisories). The app only uses v6-compatible imports and no SSR or `redirect()`, so the upgrade
    changed no screen code. Chunk 11 leaves the vitest 2.x chain (vite, vite-node, tinypool, esbuild)
    as-is: `npm audit --omit=dev` is clean, these are dev-only and never shipped, and vitest 3 is a
    breaking test-runner upgrade. Do it as its own change, not inside the pilot-readiness diff.
61. **The secret scan is a repo script until CI exists.** `scripts/secret-scan.mjs` checks tracked
    files for private keys, common token prefixes and tracked `.env` files; replace it with gitleaks
    in the chunk 11 pipeline.
62. **11.5 abuse alerts are warn logs for now**: more than 20 open pending orders on a floor fetch,
    and more than 30 session creates per minute for one branch. Notification is a post-R1 ops task.
63. **Spec contradiction resolved:** chunk 10 says "done when 11.11 is fully ticked", but 11.11
    includes backups/restore and the production owner password, and section 14 puts backups in
    chunk 11. Chunk 10 closes every code/runtime row; the two deploy-time rows stay open and are
    carried into chunk 11.
64. **The image runs the API through `tsx`.** Shared code is still imported as TypeScript
    (decision 12), so a compiled shared package would need a build step and path rewrites in two
    places. Moving `tsx` to API dependencies keeps one runtime path for dev and production;
    `npm ci --omit=dev` installs it. The web bundle is the only build output.
65. **CI does not lint.** No linter is installed or configured in the repo, and adding ESLint now
    would fail on pre-existing style without catching a pilot bug that typecheck does not. The CI
    gates are typecheck, OpenAPI sync, tests, production audit, secret scan, web build and e2e.
    Add lint as its own change if the team wants it.
66. **No service worker in the PWA.** The manifest and icons make the app installable, but
    precaching the menu would serve stale prices and sold-out items. R1 has the offline banner;
    offline ordering is not in scope.
67. **Sentry stays optional.** Both SDKs no-op without a DSN, so tests, CI and a local run have no
    account dependency. Set `SENTRY_DSN` on the API and `VITE_SENTRY_DSN` at web build time in the
    deploy environment.
68. **The e2e database is prepared inside the API `webServer` command.** Playwright starts web
    servers before `globalSetup`, so a global setup that rebuilds `brewmez_e2e` would race the API
    connection. `apps/api/scripts/prepare-e2e.ts` drops, migrates and seeds before `tsx` starts, and
    the web server reuses that API on 3100 through the Vite proxy.
69. **The API serves the built web app only in production or when `WEB_DIST` is set.** Dev keeps
    the Vite proxy (decision 28); tests and CI without a web build still answer JSON, including the
    404 for unknown `/api` paths.
70. **The CI secret scan stays `scripts/secret-scan.mjs`** rather than gitleaks (decision 61's
    plan). It runs on every push with no external binary, and the repo has no history rewrite
    need. Swap it for gitleaks when history scanning or entropy rules are required.
71. **New error code `idempotency_conflict` (409), not in spec 8.4.** The same key with a different
    cart used to return the old order as if the new cart had been sent. Items, sizes, quantities,
    options and, for staff orders, the table are compared; the same cart still returns the original order.
72. **A table in use cannot be deactivated.** It answers `validation_failed` (400) and names the
    table, because its open bill would vanish from the floor.
73. **Blocking a phone rejects its waiting order** with reason `other`; the audit row carries the
    note "Device blocked".
74. **`VITE_SENTRY_DSN` is also read by the API at runtime** to add that host to the CSP. The
    Dockerfile passes the build argument through, so one value sets both.
75. **`branches.tax_rate_bps` and `tax_inclusive` are no longer editable in A7.** Nothing reads them;
    tax comes from `branch_tax_rules`. The columns and API fields stay.
76. **The pilot can run on one Hostinger VPS with its own PostgreSQL**, instead of the managed
    database in spec 12.2, to keep the cost low. `deploy/` holds Caddy, the app, the database,
    encrypted backups and a tested restore. The app uses its own non-superuser role. Move to a managed
    database when more than one shop depends on it.
77. **The free test environment is Railway plus Supabase** (`docs/deploy-railway-free.md`), because
    Render and Northflank ask for a bank card. Same image; the database there is PostgreSQL 17 and its
    public web API is off. The image compiles `argon2` when its prebuilt binary is refused.
78. **The web app has one café theme** (`apps/web/src/styles.css`): warm neutrals from Tailwind's
    `stone` scale, `brand-*` for actions and selected states, line icons in `components/icons.tsx`,
    no web fonts. Buttons that confirm use `variant="success"`. The phone that ordered now also gets
    `ticket.updated`, so its tracker shows Preparing and Ready without a refresh.

## Owner answers (recorded 2026-12-04)

The owner answered the four earlier questions. Do not ask again unless Pulse changes its mind.

1. **Tax** — menu prices stay as seeded. Tax is applied only when the bill/receipt is produced, not
   at order time: cash 16 percent, card 8 percent. Wallet/other follow 16.12 (wallet = card rate,
   other = cash rate). This matches decision 1.
2. **Staff role split** — one account each for floor, bar, kitchen and manager; the owner edits them
   later. Created by `npm run seed-pulse` (decision 51).
3. **Branding** — keep "Powered by BrewMez" (decision 35); only the domain and logo remain for chunk
   11.
4. **Menu data** — use the seed data in `docs/pulse-seed-data.md` as final for R1 (decision 52).
5. **`menu.changed`** — publish it on every menu edit; the owner left the choice to us (decision 53).

## Open questions

None. Everything the build needed from the owner is recorded above; anything new belongs here.

## Migration rollback notes

Each file is one transaction; revert in reverse order and only with the pilot stopped.

- 008: `alter table order_items drop column position; alter table order_item_options drop column
  position;`
- 007: `drop table branch_tax_rules, branch_order_counters;` drop the added columns on `payments`,
  `orders`, `table_sessions`, `users`, `branch_settings` and `branches`, and the three new order
  indexes. With no data, dropping and recreating `public` is simpler.
- 006: `drop table audit_log`.
- 005: `drop table payments, order_tickets, order_item_options, order_items, orders, table_sessions`.
- 004: `drop table price_history, branch_option_availability, branch_item_availability,
  item_option_groups, options, option_groups, item_sizes, items, categories`.
- 003: `drop table blocked_devices, device_sessions, dining_tables`.
- 002: `drop table staff_sessions, user_branches, users`.
- 001: `drop table branch_settings, branches, brands`.
- Then `delete from schema_migrations where name = '<file>'` (or drop `schema_migrations`).
- Chunks 2 and 3 added no migration, so they have no rollback note.
- Chunk 4 added no migration either.
- Chunk 5 added no migration.
- Chunk 6 added no migration; order placement uses the existing 005/007 tables.
- Chunk 7 added no migration; it uses `table_sessions`, `order_tickets`, `branch_order_counters`,
  `branches.ordering_enabled` and the existing indexes.
- Chunk 8 added no migration; ticket statuses and timestamps were already in 005.
- Chunk 9 added no migration; billing, close/reopen, history and Today use the 005/007 tables and
  `branch_tax_rules`.
- Chunk 10 added no migration; block device uses the existing `blocked_devices` and
  `device_sessions` tables.
- Chunk 11 added no migration; deployment, static serving, Sentry, the manifest, e2e and the load
  and restore scripts are code and docs only.

## Environment notes

- Windows dev box: local PostgreSQL 16.2 on `localhost:5432`, user `postgres` / `postgres`.
  Dev database `brewmez`, test database `brewmez_test`.
- Docker Desktop was not running, so the local service was used. `docker-compose.yml` maps 5432;
  stop the Windows service first if you prefer the container.
- `.env` exists locally and is gitignored; `.env.example` is the template. `IP_HASH_SECRET` is a
  generated 64-hex-character value for dev only.
- Local Node is 23; `engines` and the Dockerfile use Node >= 20.11 (spec says Node 20).
- **esbuild platform binaries** were missing because the first lockfile was written without
  optional dependencies. The lockfile was regenerated (`node_modules` and `package-lock.json`
  deleted, `npm install`): it now lists every `@esbuild/*` package for both esbuild 0.21.5 (vite)
  and 0.28.2 (tsx), so `npm install` on a fresh machine works. Chunk 4's note about a manual
  install is obsolete.
- The web dev server must proxy `/api` to 3000 with the Origin rewrite (see decision 28). For a
  production-like local run, `npm run web:build` then start the API with `NODE_ENV=production`
  (or `WEB_DIST=apps/web/dist`) and it serves the built app itself (decision 69).
- **e2e** uses `brewmez_e2e` on API 3100 and Vite 5273; `prepare-e2e.ts` rebuilds it on every run,
  so `npm run e2e` needs only the local Postgres superuser and a first-time
  `npx playwright install chromium`.
- **Docker** was not built here (Desktop daemon off). The first build is a deploy step; the
  Dockerfile takes `GIT_SHA` and `SENTRY_DSN` as optional runtime env.
- `npm run load:check` reads `BASE_URL`, `LOAD_QR_TOKEN`, `STAFF_EMAIL`, `STAFF_PASSWORD` and the
  optional `LOAD_PHONES`, `LOAD_ORDER_RATE`, `LOAD_DURATION_MIN`, `LOAD_SSE`.
  `npm run restore:check` reads `DATABASE_URL` (dumps it and restores to `<db>_restore_check`) and
  the optional `PG_BIN` when pg_dump is not on `PATH`. Both are documented in the runbook.
- The manual smoke run signed in as the seeded dev owner and changed its password from
  `change-this-password` to `pulse-pilot-2026`. Re-run `npm run seed-pulse` only to refill gaps; to
  reset the dev password use `npm run reset-owner-password -- owner@pulse.local`.
- The dev seed was re-run on 2026-12-04 and created the four staff accounts with one-time passwords
  printed in that run's output. They must change them at first sign-in; the owner can issue a new
  temporary password from A6 if one is lost. Do not commit those passwords.

## Repo layout as built

```
D:\Work\BrewMez\
  package.json  tsconfig.base.json  docker-compose.yml  .env.example  .gitignore  AGENTS.md
  Dockerfile  docker-entrypoint.sh  .dockerignore  playwright.config.ts
  .opencode\skills\brewmez-chunk\SKILL.md
  .github\workflows\ci.yml
  scripts\  secret-scan.mjs  load-check.mjs  restore-check.mjs
  e2e\  env.ts  helpers.ts  pilot.spec.ts
  docs\  pulse-seed-data.md  pilot-runbook.md
  packages\shared\src\   money.ts  constants.ts  permissions.ts  index.ts
                            openapi\  schemas.ts  generate.ts  extend-zod.ts  generate.test.ts
  packages\shared\openapi\openapi.json
  apps\api\
    scripts\  create-owner.ts  reset-owner-password.ts  seed-pulse.ts  prepare-e2e.ts
    src\  config.ts  env.ts  logger.ts  app.ts  main.ts  audit.ts  validation.ts
          db\  pool.ts  migrate.ts  tx.ts  migrations\001..008_*.sql
          middleware\  request-id.ts  error.ts  auth.ts  auth-device.ts  security.ts
          realtime\  hub.ts  notify.ts  routes.ts
          modules\auth\  password.ts  session.ts  login-limiter.ts  repository.ts
                          service.ts  routes.ts
          modules\customer\  session.ts  session-limiter.ts  device-limit.ts  ordering.ts
                             ordering.test.ts  repository.ts  service.ts  routes.ts
          modules\orders\  repository.ts  service.ts  routes.ts  staff-routes.ts  tickets-routes.ts  expiry.ts
          modules\menu\  repository.ts  service.ts  routes.ts
          modules\tables\  repository.ts  service.ts  routes.ts
          modules\staff\  repository.ts  service.ts  routes.ts
          modules\settings\  repository.ts  service.ts  routes.ts
          modules\reports\  routes.ts
    test\  db.ts  fixtures.ts  auth-fixtures.ts  global-setup.ts  setup-env.ts  db-url.ts
           auth.test.ts  menu.test.ts  seed.test.ts  permissions.test.ts  tenancy.test.ts
           scripts.test.ts  constraints.test.ts  health.test.ts  tables.test.ts
           staff.test.ts  settings.test.ts  customer.test.ts  orders.test.ts  floor.test.ts
           tickets.test.ts  billing.test.ts  static.test.ts
  apps\web\
    package.json  tsconfig.json  vite.config.ts  index.html
    public\  manifest.webmanifest  icon.svg  icon-maskable.svg
    src\  main.tsx  App.tsx  styles.css
          lib\  api.ts  money.ts  session.ts  table.ts  customer-api.ts  online.ts
                 events.ts  sound.ts  tax.ts
          components\  ui.tsx  ChangePasswordScreen.tsx
          features\admin\  AdminLayout.tsx  LoginPage.tsx  TodayPage.tsx
            menu\  MenuPage.tsx  ItemEditorPage.tsx
            option-groups\  OptionGroupsPage.tsx
            tables\  TablesPage.tsx
            staff\  StaffPage.tsx
            settings\  SettingsPage.tsx
          features\customer\  EntryPage.tsx  CustomerMenuPage.tsx  ItemSheet.tsx
                             CartBar.tsx  CartPage.tsx  OrdersPage.tsx  BillPage.tsx
                             ScanScreen.tsx  store.ts
          features\staff\  StaffLayout.tsx  StaffLoginPage.tsx  FloorPage.tsx
                            NewOrderPage.tsx  StationPage.tsx  AvailabilityPanel.tsx
                            TableBillPage.tsx  OrderHistoryPage.tsx
```
