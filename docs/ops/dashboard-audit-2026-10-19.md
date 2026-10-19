# Dashboard Audit — 2026-10-19

Full audit of every dashboard surface (`frontend/src/app/dashboard/**`, 42 pages)
plus the vendor workspace pages under `frontend/src/app/vendor/**` that the
dashboard navigation leads to. Every fix below was verified after the change;
nothing is claimed working on the basis of code reading alone.

## How it was tested

| Layer | Method | Result |
|---|---|---|
| Static sweep | Every dashboard page read end-to-end; cross-checked all 197 dashboard `api.*` calls (491 app-wide) against the 1,672 mounted backend endpoints | 5 dynamic-action routes verified by hand; no dead endpoint calls in dashboards |
| Type checks | `npm run typecheck` in `backend/` and `frontend/` | Both clean |
| Unit/component tests | Frontend vitest (full), backend vitest (full) | Frontend 71 files / 629 tests pass. Backend 220 files / 2,686 tests pass, 0 failed (245 DB-gated skipped) |
| Lint | `npm run lint` in both apps | Clean |
| Live staging verification | Embedded PostgreSQL (`backend/scripts/start-local-db.mjs`) + all 91 migrations + reference seed + demo accounts; backend on :5000, frontend dev server on :3000 | Role/permission matrix: 34 checks pass. CRUD workflow script: 34/34 pass. All 42+ dashboard routes compile and serve 200 |
| Generated artifacts | `openapi:generate`, `sdk:generate`, `graphql:generate`, `docs-portal:generate`, `capability:matrix` | All `--check` gates pass |

Staging accounts used: the `backend/scripts/seed-demo-accounts.mjs` demo set
(now including `controladmin@windels.test`).

## Critical fixes (security / data integrity)

1. **Role denials returned 500, not 403** (`backend/src/middleware/rbac.middleware.ts`).
   The `unauthorized_access` audit insert ran under the ambient service context;
   for a tenant-bound user without an `X-Tenant-ID` header (the normal browser
   case) it stamped a NULL tenant and violated the `audit_logs` RLS WITH CHECK,
   so every permission denial surfaced as `500 INTERNAL_ERROR` leaking the raw
   Postgres message. The audit now runs under the caller's record-derived tenant
   and is best-effort — it can never mask the 403.
2. **Order read leak** (`backend/src/services/order.service.ts`). Roles other
   than CUSTOMER/VENDOR/ADMIN/SUPER_ADMIN fell through both order checks: a
   DELIVERY account could list every order in its tenant and read any single
   order (with contact details) by id. Scoping is now explicit, pure and
   unit-tested (`backend/tests/orderReadScoping.test.ts`): platform viewers
   (incl. read-only CONTROL_ADMIN) see all, customers/vendors see their own, a
   delivery user only an order whose shipment they are assigned to, everyone
   else nothing.
3. **Admin audit trail silently lost** (`backend/src/services/adminAudit.service.ts`).
   Same NULL-tenant RLS failure dropped `recordAdminAudit` rows for header-less
   admin mutations (seen live on feature-flag upserts). Now written under the
   actor's record-derived tenant in a fresh transaction; verified rows land in
   `audit_logs` and appear in `GET /admin/audit-log`.
4. **Vendor location defaults: broken contract + mass assignment**
   (`frontend/src/app/dashboard/vendor/location/page.tsx`,
   `backend/src/controllers/location.controller.ts`,
   `backend/src/services/location.service.ts`). The page read/wrote fields that
   do not exist (`display`/`shipping` objects instead of the `*_countries` ID
   arrays), so every save crashed the API with a Prisma 500 and settings never
   reloaded. The endpoint also passed the raw body into Prisma (a `vendor_id`
   in the body could win the create spread). The page now maps the selector
   chain to ID arrays both ways; the endpoint whitelist-validates with zod; the
   service runs under the vendor's record-derived tenant (its lazy create also
   failed RLS with a 500 before).
5. **Animal policy editor overwrote the live policy**
   (`frontend/src/app/dashboard/admin/animal-livestock/page.tsx`). The fetched
   policy was only printed as JSON; the form always saved its hard-coded
   defaults, wiping countries/regions/age/quantity limits on every save. It now
   loads the live policy into the form and round-trips fields it does not render.
6. **Unprotected dashboard pages.** `/dashboard/admin/bi`,
   `/dashboard/admin/location`, `/dashboard/admin/location/analytics` and
   `/dashboard/vendor/location` had no `ProtectedRoute` at all (the BI and
   location pages were reachable signed-out; location showed three hard-coded
   "fallback" countries as live data and called the API with field names the
   backend rejects). `animal-livestock`, `announcements` and `platform-features`
   accepted any authenticated role. Vendor workspace pages (`/vendor/products`,
   `/vendor/products/new`, `/vendor/products/[id]/edit`, `/vendor/fulfillment`,
   `/vendor/promotions`, `/vendor/subscription-commerce`, `/vendor/success`)
   had no guard — guests sat on an endless loading state. All now enforce the
   same roles the backend enforces.
7. **Escrow release/refund had no confirmation or error handling**
   (`frontend/src/components/escrow/EscrowLedger.tsx`). Money movements now
   require explicit confirmation, block double-submits, surface server errors,
   and refresh in place instead of `window.location.reload()`.

## Placeholder dashboards implemented for real

- **Delivery** (`/dashboard/delivery`): was hard-coded zeroes with no API calls
  (and unreachable from the sidebar, which linked DELIVERY users to the public
  marketing page). Now loads `GET /shipments/driver/jobs`, advances shipments
  through the real transition map (`PUT /shipments/:id/status`), supports proof
  of delivery (`POST /shipments/:id/proof`), and shows the real wallet balance.
- **Control Admin** (`/dashboard/control-admin`): was "awaiting permissions"
  placeholders, and the role itself was unusable — the seed never created the
  `CONTROL_ADMIN` role row or any permissions, and the sidebar had no nav for
  it (control admins saw the customer menu). The role is now seeded with
  read-only permissions, `GET /admin/stats`, `GET /users` (list) and the dispute
  list accept it (mutations stay ADMIN/SUPER_ADMIN-only — verified live), and
  the dashboard shows live read-only vendor/product/order oversight with
  hash-synced tabs. `RoleName` in `frontend/src/types/auth.types.ts` now includes
  `CONTROL_ADMIN`.

## Broken functions fixed (selection)

- Admin home: the Commissions tab rendered nothing (its component also read the
  *vendor-scoped* summary — a new `AdminCommissionReport` uses
  `GET /commissions/admin/records`); `FraudDashboard` was imported but never
  rendered; sidebar hash links (`#fraud`, `#escrow`, …) now sync tabs; stats
  failures no longer render as real zeroes. `FraudDashboard`'s resolve actions
  sent status values the API rejects (`CONFIRMED_FRAUD`/`FALSE_POSITIVE` +
  `resolutionNotes`) and swallowed the 400 — now sends the real contract.
- Settings: the JSON editor discarded every keystroke that was not yet valid
  JSON, making settings uneditable. It now keeps local text and validates on save.
- Announcements: all actions were unguarded awaits (stuck "Saving…", an
  unhandled `JSON.parse`, optimistic status flips) and the Analytics link 404'd.
  Now validated, busy-guarded, with inline analytics from
  `GET /announcements/:id/analytics`.
- Blog management: create-only UI could never see its own drafts. Added
  `GET /blog/admin/posts` (ADMIN/SUPER_ADMIN, drafts included) plus list and
  publish/unpublish/archive actions in the dashboard. OpenAPI/SDK/GraphQL/docs
  regenerated (1,300 paths / 1,686 operations).
- BI: report generation omitted the required `data` field (always 400,
  swallowed); scheduled reports from Admin → Reports sent `{frequency, type}`
  instead of `{reportType, schedule, recipients}` (always 400, form cleared as
  if scheduled). Both send the real contract now and report failures.
- Promotions (`/vendor/promotions`): "Test Rule" posted `{orderTotal}` (API
  requires `baseAmount`) and marked itself "✓ Verified" on failure. Now sends
  the real contract and shows the server-computed discount.
- Subscription boxes: creation omitted the required `planId` (always 400,
  silent). The form now selects a real plan from `GET /subscriptions/plans`.
- Warehouse manager hard-coded `region: 'Lagos'`; now an explicit field.
- Legal: a failed load rendered "✅ You've accepted all current policies".
  Refunds/Moderation/Campaigns/Compliance/SMM/AI-SOC/Access queues showed a
  failed load as an empty queue; all now have explicit error + retry states.
  Access JIT elevation and AI-SOC agent spawn reported success on failure.
- Store Builder editor: a failed document load spun on "Loading the builder…"
  forever; now shows the error with retry/back.
- Vendor catalog shuffled the vendor's own listings randomly on every load
  (marketplace discovery shuffle) — now stable server order.
- Workspace "Member since" printed *today's* date; now the account's real
  `createdAt`. Navbar crashed dashboards when a user had no last name
  (`user.lastName[0]`). Compliance/Reports had invalid nested `<button>` markup.
- Sidebar: DELIVERY links pointed at `/dashboard` and the public `/delivery`
  page; ADMIN/SUPER_ADMIN "Users/Vendors/Orders" hashes targeted tabs that do
  not exist; CONTROL_ADMIN had no entries. All destinations verified to exist.
- Raw-`fetch` dashboard data layers (BI `ExecutiveDashboard`, warehouse,
  subscription boxes, vendor success, admin location pages) bypassed the shared
  api client's token refresh and tenant header and swallowed HTTP errors; all
  now use `@/lib/api` with honest loading/error states.

## Backend write posture (dashboard write paths)

Admin-console writes in `blog`, `announcement`, `animalMarketplace` (governance)
and `biReporting` services moved from the ambient `getServiceContext` wrapper to
their explicit platform contexts, and vendor-owned writes in `vendorStore` and
`location` (vendor defaults) moved to record-derived vendor contexts — the same
patterns previous sessions applied module by module. The tenant-isolation census
pins were re-based with explanations (1,055 → 1,035 ambient wrappers, 234 → 230
files; non-service census 27 → 26).

## Remaining issues (not fixed here, deliberately)

1. **Same RLS write-posture family outside dashboard paths.** Vendor-side animal
   flows (`applyForAnimalSelling`, `createAnimalListing`,
   `ensureSellerEligibility`), announcement impression/click/dismiss writes and
   many non-dashboard services still use the ambient wrapper and are expected to
   fail the same way for header-less tenant-bound callers. They were not
   exercised by this dashboard audit; fixing them belongs to the ongoing
   FORCE-RLS posture program, verified per module like modules 10–51 were.
2. **NG Services provider panels** still show `loading…` indefinitely if an
   individual provider-config fetch fails (saves/tests do surface toasts). Needs
   per-provider load-state tracking.
3. **Error responses leak internal messages** (e.g. raw Prisma/RLS text in
   `INTERNAL_ERROR`). Pre-existing, global error-handler behaviour; out of
   dashboard scope.
4. Non-numeric IDs on some by-id endpoints (e.g. announcement analytics) 500
   instead of 400. The dashboards only ever send real numeric IDs.
5. Production remains **NOT PRODUCTION CERTIFIED** per
   `docs/ops/production-status.json` — this audit does not change that status,
   and nothing here was deployed anywhere.

## Regressions

None found. Frontend 621 → 629 tests (2 new dashboard test files), backend
2,686 passing with the re-pinned census. Two existing frontend tests
(`VendorCatalog`, `ProductManagement`) needed complete auth-store stubs +
a `next/navigation` mock because the pages they render are now properly behind
`ProtectedRoute`.
