# Dashboard Audit — 2026-10-19

Full audit of every dashboard surface (`frontend/src/app/dashboard/**`, 42 pages)
plus the vendor workspace pages under `frontend/src/app/vendor/**` that the
dashboard navigation leads to. A targeted follow-up covers RLS-sensitive vendor
and announcement writes, NG Services partial-fetch failures, and API error
redaction. The outcomes of the issues originally left open are reconciled below.
Claims are limited to the checks recorded here; local smoke checks are not
hosted staging certification.

## How it was tested

| Layer | Method | Result |
|---|---|---|
| Static sweep | Every dashboard page read end-to-end; cross-checked all 197 dashboard `api.*` calls (491 app-wide) against the mounted backend surface | 5 dynamic-action routes verified by hand; no dead endpoint calls found in dashboards |
| Type checks | `npm run typecheck` in `backend/` and `frontend/` | Both clean |
| Unit/component tests | Full Vitest suites in `frontend/` and `backend/` | Frontend 77 files / 640 tests pass. Backend 225 files pass, 52 DB-gated files skipped; 2,701 tests pass, 251 skipped, 0 failed |
| Lint | `npm run lint` in both apps | Clean |
| Frontend build | `npm run build` in `frontend/` | Optimized production build succeeded; generated all 335 static pages |
| Browser journeys | Playwright + real Chromium against the local standalone production build, one worker, deterministic API contract stubs | **47/47** journeys passed, including 11 homepage themes at desktop and 390px, checkout/order history, vendor onboarding/product publish, admin operations/support, saved international location hydration, keyboard navigation and guest wallet privacy. This is local UI/API-contract verification, not staging or live-data verification |
| Local runtime verification (not hosted staging) | Embedded local PostgreSQL (`backend/scripts/start-local-db.mjs`), 91 migrations, reference/demo seed, local API on :5000 | Earlier role/permission and CRUD checks: 34/34 each. Follow-up headerless API smoke checks are listed below. A separate real-Chromium login smoke passed for CUSTOMER, VENDOR, DELIVERY, ADMIN, SUPER_ADMIN and CONTROL_ADMIN with the expected routes/titles and no API 5xx or page errors |
| Generated artifacts / documentation | OpenAPI, GraphQL, SDK, docs portal, inventory, SBOM, capability-matrix, and docs-reference checks | Pass: 1,301 OpenAPI paths / 1,687 operations; 735 GraphQL queries / 952 mutations; SDKs synced for 5 languages |

Local demo accounts came from `backend/scripts/seed-demo-accounts.mjs` (including
`controladmin@windels.test`). The local database/API checks do not constitute a
shared staging deployment or production certification.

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
  were regenerated at that point (1,300 paths / 1,686 operations); the current
  generated surface is 1,301 paths / 1,687 operations after adding
  `/promotions/mine` for the vendor's own promotions.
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
- Cart button contained a hidden nested button, which is invalid interactive
  markup; it is removed so the top-level control opens the shared cart drawer.
  A component regression test verifies both valid markup and drawer behavior.
- Saved international location hydration could leave a stale dynamic
  `aria-label` even when the visible city had updated. The location button now
  uses a stable `aria-labelledby` relationship to the live value; both component
  and Chromium regression tests cover the accessible name after hydration.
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
patterns previous sessions applied module by module. At the initial dashboard
audit, the census pins were re-based with explanations (1,055 → 1,035 ambient
wrappers, 234 → 230 files; non-service census 27 → 26). In the follow-up, the
tenant-context census was re-pinned to 1,019 ambient service wrappers across 228
files, including three promotion wrappers. This is a census of context wrappers,
not proof that every remaining wrapper is a defective write. The broader
FORCE-RLS posture still needs module-by-module verification.

## Follow-up status of issues flagged during the initial audit

1. **Targeted RLS write-posture gaps — fixed and exercised.** Vendor animal
   eligibility/application/listing writes now resolve the vendor's persisted
   role and tenant and use an explicit tenant context. Announcement click and
   impression writes use an explicit platform context for global interactions.
   Vendor product and promotion writes were also corrected to use persisted
   vendor scope. The broader FORCE-RLS census is not complete: the remaining
   ambient wrappers have not all been classified or exercised, so this does not
   certify every non-dashboard write path.
2. **NG Services provider panels — fixed.** Each provider feed now reports an
   unavailable/error state and can be retried independently; a single rejected
   fetch no longer leaves that card stuck at `loading…` or blocks other panels.
3. **Internal API error disclosure — fixed for the covered error surfaces.**
   Global 5xx responses redact internal messages and omit internal details in
   every environment. The SMM reseller compatibility responses also redact
   unexpected failures while retaining safe client errors and the existing
   compatibility response shape. This is covered by focused regression tests.
4. **Invalid announcement analytics IDs — fixed.** Non-numeric, zero, and
   fractional IDs are rejected before database access. A complete audit of
   every other by-ID endpoint was not performed; additional validation gaps may
   remain outside the tested endpoint.
5. Production remains **NOT PRODUCTION CERTIFIED** per
   `docs/ops/production-status.json`. Nothing was deployed, and the local checks
   below are not a substitute for hosted staging verification.

## Follow-up verification and regressions

- **Focused database-backed backend tests:** 10 files / 283 tests passed with
  `WMPC_RUN_DB_TESTS=1` and `.env.local`. Additional SMM/error/announcement
  redaction tests passed (3 files / 9 tests). The NG Services component tests
  pass (2 tests), including both all-feed and one-provider-fails/retry cases.
- **Headerless local API smoke checks** (no `X-Tenant-ID`): vendor product
  create returned 201 and delete returned 200; animal seller eligibility was
  `NOT_APPLIED`, application returned 201 / `PENDING`, and the original
  eligibility row was restored; announcement click and homepage impression
  returned 202 and their temporary analytics rows were removed; vendor
  promotion creation returned 201, appeared in `/promotions/mine`, and a
  `GLOBAL`-scope attempt returned 403. The temporary product and promotion
  records were deleted. These ran against the local migrated database/API, not
  hosted staging.
- **Full unit suites after regeneration:** frontend 77 files / 640 tests passed;
  backend 225 files / 2,701 tests passed with 52 DB-gated files / 251 tests
  skipped and zero failures. The database-gated tests were not all enabled in
  the full-suite run; the focused DB-backed result above is separate.
- **Full browser suite:** the local optimized standalone build completed, and
  Playwright real-Chromium journeys passed **47/47** on desktop and 390px
  mobile, using deterministic API contract stubs. This verifies rendered UI,
  routing, private-link boundaries and outgoing client contracts; it does not
  certify live backend persistence or a shared staging environment. An earlier
  dev-server run hit Next.js memory-triggered restarts, so the final full run
  used the production build instead.
- The first backend rerun after OpenAPI regeneration exposed stale derived
  GraphQL, SDK, docs-portal, and inventory artifacts. Those were regenerated,
  the OpenAPI/GraphQL/SDK/docs-portal/inventory/SBOM checks passed, and the
  subsequent full backend suite passed. The derived inventory now records
  1,301 OpenAPI paths, 1,687 operations, and 735 GraphQL queries; release status
  remains unchanged.
- Backend/frontend type checks and lints pass. Hosted staging verification is
  still outstanding, and nothing was deployed. PR #63 remains open; hosted CI
  could not run because GitHub reported account payment/spending-limit
  restrictions. Production remains **NOT PRODUCTION CERTIFIED**. The earlier
  `VendorCatalog` and `ProductManagement` auth-store stubs / `next/navigation`
  mock remain necessary because those pages are now correctly protected.
