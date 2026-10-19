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
| Unit/component tests | Full Vitest suites in `frontend/` and `backend/` | Frontend 77 files / 640 tests pass. Latest backend run: 225 files pass; 69 DB-gated files / 273 tests skipped; 2,703 tests pass, 0 failed (`WMPC_RUN_DB_TESTS=0`, `--maxWorkers=2`) |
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
files, including three promotion wrappers. Continued real-DB RLS work replaced
three request-ambient wrappers with record-derived scopes (wishlist owner,
verified payment-intent tenant, and financial-event tenant), so the current pin
is **1,016 wrappers across the same 228 files**. This is a census of context
wrappers, not proof that every remaining wrapper is a defective write. The
broader FORCE-RLS posture still needs module-by-module verification.

The schema-mapped scan now finds **43 distinct direct mutation callbacks**
across eight services touching 29 locally FORCE-RLS tables: 10 use explicit
tenant overrides and 33 rely on ambient context. This is a structural review
list, not a defect count. It excludes the financial-event dispatcher because
that write path now resolves the persisted event tenant. The `monitorPromises`
callback is now classified and locally DB-verified as ambient-tenant scoped;
the other 32 ambient-only callbacks and the 10 explicit-override callbacks
still need full owner/call-path classification and individual verification.

## Follow-up status of issues flagged during the initial audit

1. **Targeted RLS write-posture gaps — source-fixed and locally DB-verified.**
   Animal seller eligibility/application and listing creation resolve the
   persisted vendor role/tenant, then write under that record-derived tenant.
   The new PostgreSQL regressions verify application and listing tenant stamps
   despite a deliberately mismatched ambient tenant, tenant isolation on reads,
   and rejection of tenantless vendors. Announcement impressions resolve the
   persisted announcement tenant: tests verify that a tenant-owned impression
   belongs to the announcement owner (not the viewer's tenant), is hidden from
   the viewer tenant, and that global-announcement impressions remain
   NULL-tenant platform writes. Vendor product and promotion writes were also
   corrected to use persisted vendor scope. The broader FORCE-RLS census is not
   complete: remaining ambient wrappers have not all been classified or
   exercised, so this does not certify every non-dashboard write path.
2. **NG Services provider panels — failure states and retry verified.** The
   primary catalog/provider feeds update as each request settles; failed names
   appear immediately in an aggregate alert with a “Retry all” action rather
   than waiting for slower sibling requests. Reloadly, GDS and airline partner
   feeds show their own error and retry controls. A rejected or synchronously
   throwing feed no longer holds the dashboard in `loading…` or blocks
   successful panels. The primary feeds currently retry as a group, not
   individually.
3. **Internal API error disclosure — shared and known compatibility paths
   hardened.** The global handler redacts messages and omits details for every
   5xx regardless of `NODE_ENV`; focused tests cover development, staging,
   test and production. The SMM reseller envelope and WINDELS custom error
   mapper also redact unexpected 5xx failures, including a mismatched code that
   might otherwise have mapped to a detailed 4xx. Unit coverage exists for
   these custom surfaces; a full HTTP error-injection sweep of every route was
   not run.
4. **Invalid announcement analytics IDs — fixed.** Non-numeric, zero, and
   fractional IDs are rejected before database access. A complete audit of
   every other by-ID endpoint was not performed; additional validation gaps may
   remain outside the tested endpoint.
5. Production remains **NOT PRODUCTION CERTIFIED** per
   `docs/ops/production-status.json`. Nothing was deployed, and the local checks
   below are not a substitute for hosted staging verification.

## Additional RLS findings and regression status

These checks were added after the dashboard/UI suite above and run against the
local migrated PostgreSQL database. They do not represent hosted staging or
production verification.

- **Wishlist price-drop marker — fixed; notification delivery unverified.**
  A headerless `checkPriceDrops()` could read a user's wishlist under the
  owner-derived tenant, then attempt its marker update under ambient context.
  A real-DB regression reproduced Prisma's “No record was found for an update”
  before the fix. The marker write now uses `wishlistUserContext(tenantId)`;
  `wishlistPriceDropDb.test.ts` passes. Important limitation: local
  `wishlist_items` and `wishlists` have RLS enabled but are **not FORCE-RLS**.
  Redis was unavailable (`ECONNREFUSED` on 6379), so notification delivery was
  not verified. Do not describe this as a FORCE-RLS test or claim notification
  delivery works.
- **Public payment-intent webhook — fixed; idempotency now covered.**
  `processEngineWebhook()` verifies the provider signature, uses the verified
  reference for a narrow platform lookup of the persisted intent tenant, then
  processes the event under that tenant rather than trusting an absent or
  forged `X-Tenant-ID`. `paymentWebhookRlsDb.test.ts` reproduced SQLSTATE
  `42501` on `webhook_inbound_events` before the fix and now passes the
  headerless, forged-tenant, and duplicate-event cases. A repeated provider
  event yields one inbound row in `DUPLICATE` state, leaves the intent
  `SUCCEEDED`, and does not repeat its deterministic financial-event side
  effect. Locally, `payment_intents` is FORCE-RLS; `webhook_inbound_events` is
  RLS-enabled but not FORCE-RLS.
- **Legacy `/payment/webhook/:gateway` — reproduced and fixed.** The old public
  gateway route verified the provider signature but settled using a null/ambient
  tenant. Its real-DB test failed before the fix: the stored `INITIATED`
  transaction remained unchanged for a headerless caller. It now resolves the
  stored transaction tenant from the signature-verified `(gateway, reference)`
  pair in a fresh, narrow platform context, then settles in a fresh
  tenant-scoped context. `paymentGatewayWebhookRlsDb.test.ts` passes with both
  headerless and forged-tenant calls and proves the wallet credit/ledger entry
  is created exactly once by gateway-reference idempotency. The unrelated
  tenant cannot see the transaction or ledger row.
- **Financial-event BullMQ worker and replay — reproduced and fixed.** The
  worker supplies only `eventId`; the old dispatcher read the FORCE-RLS event
  in a no-tenant context and returned “Financial event not found” despite the
  stored row existing. Dispatch now resolves that exact event's persisted
  `tenant_id` through the platform context and performs delivery/update work
  under the record-derived tenant. Replay delegates to the same dispatcher and
  no longer performs a base-client existence read. The real-DB regression
  `financialEventsWorkerRlsDb.test.ts` failed before the fix and now verifies
  `DELIVERED`, one attempt, and invisibility from a no-tenant caller. The
  inline-emission path retains existing nested-transaction behavior:
  `withTenantContext` reuses the active transaction, rather than opening a
  separately committed platform transaction.
- **Financial-event settlement-consumer replay dedupe — reproduced and fixed.**
  `financialEventConsumers.ts` used a module-level Prisma client for the
  vendor-settlement precheck. That query had no event-tenant transaction/GUC;
  the FORCE-RLS table hid the existing settlement during replay, and there is
  no unique constraint on `(intent_id, order_id)` to catch the second create.
  `financialEventSettlementConsumerRlsDb.test.ts` reproduced two settlements
  for the same succeeded-payment event after two dispatches. Both settlement
  and vendor-notification dedupe reads now use `getTenantPrisma()` inside the
  dispatch transaction. The real-DB replay regression passes and leaves one
  settlement. The test does not verify a live BullMQ/Redis notification; Redis
  refused the non-fatal enqueue attempt.
- **Revenue Guardian `monitorPromises` — classified and tenant-scope verified.**
  Source review found this callback is reached through the authenticated
  administrator route (`POST /promises/monitor`), and its service context
  preserves the ambient request. A real-DB regression creates two isolated
  tenants, monitors under one tenant, and verifies only that tenant's overdue
  promise changes to `BROKEN`; the other remains `PENDING` and the activity row
  carries the same tenant. This verifies the tenant-admin request path, not a
  platform-wide `SUPER_ADMIN` run or an async worker path.
- **Payment Intent caller map — partially verified; HTTP and side-effect paths remain open.** Source tracing found `createPaymentIntent` reached from the authenticated `/intents` controller, `order.service.createPaymentIntentForOrder`, `nigerianService.createGatewayServiceCheckout`, and `windels.gateway.initiatePayment`. The order helper passes persisted `order.tenant_id` and is called by the order controller plus WhatsApp, Telegram, and WINDELS checkout flows; the Nigerian-service path passes the stored service-order tenant. Direct WINDELS initiation omits `tenantId` but runs behind `windelsTenantUserGuard`, which derives the validated user's tenant when the header is absent. `paymentIntentCreationRlsDb.test.ts` now verifies at the service/database seam that an omitted tenant inherits the active request tenant and a conflicting body tenant is rejected by RLS without inserting a row. This is not a full HTTP/auth test. Each checkout entrypoint remains untested individually; the separately named `giftCardMerchantApi.service.createPaymentIntent` is a different gift-card API and is not included in this Payment Intent Engine map.
- **Payment Intent linked-record scope — additional verified fixes.** Five platform-wide `SUPER_ADMIN` paths previously created tenantless child records when an optional tenant was omitted: disputes, reconciliation records, payment attempts, routing decisions, and reconciliation cases. Real-DB regressions reproduced the NULL tenant on each before the change. They now inherit the persisted tenant from the linked Payment Intent or reconciliation record. Regressions: `paymentIntentDisputeRlsDb.test.ts`, `paymentIntentReconciliationRlsDb.test.ts`, `paymentIntentAttemptRlsDb.test.ts`, `paymentIntentRoutingDecisionRlsDb.test.ts`, and `paymentIntentReconciliationCaseRlsDb.test.ts`. The tests also assert the adjacent behavior remains intact: dispute/reconciliation event payload attribution, provider selection on the intent, and the reconciliation record's `FAILED` transition when opening a case. These tests invoke services under `TEST_SUPER_CONTEXT`; they do not certify the complete authenticated HTTP route, role/capability chain, or downstream consumer effects.
- **Vendor settlement creation — tenant attribution verified.** `createVendorSettlement` previously created a settlement and `settlement.created` event with NULL `tenant_id` when called by a platform-wide admin without the optional tenant. It now derives the omitted tenant from the vendor user's persisted tenant. `vendorSettlementCreateEventRlsDb.test.ts` reproduced the NULL settlement tenant before the fix and now verifies both settlement and event row/payload tenants. This service-level regression does not exercise the HTTP route or a live vendor-notification worker.
- **Direct financial-event emitter map — source reviewed; only selected paths have database regressions.** The seven literal emit points remain three in `paymentExecution.service.ts`, three in `paymentIntentEngine.service.ts`, and the `vendorSettlement.service.ts` event wrapper. The payment-execution settlement-failure and webhook-failure emitters use the fetched intent's persisted tenant; the status-transition emitter uses the stored intent; reconciliation/dispute emitters now use their linked record's tenant; settlement lifecycle emitters use settlement/transfer records, while settlement creation now resolves the vendor tenant. The daily batch-completion event may be platform-scoped when no tenant filter is supplied and was not independently tested. Source routing sends `payment_intent.disputed` to Revenue Guardian and `settlement.created` to the vendor notifier; the new service regressions assert persisted event rows but not those consumer side effects or actual notification delivery. No route permissions were changed.
- **WINDELS headerless tenant propagation — reproduced and fixed.** The global
  `databaseContextMiddleware` ran before `windelsTenantUserGuard`. The guard
  correctly validated `X-WINDELS-USER-ID` and assigned the user's persisted
  tenant to `req.tenantId`, but did not re-enter AsyncLocalStorage; downstream
  code therefore retained the pre-guard NULL tenant. A real-DB call to the
  existing payment-intent service reproduced SQLSTATE `42501` on the
  FORCE-RLS `payment_intents` table. The guard now re-enters the request context
  with the validated user, derived tenant, and fixed `windels.gateway` service
  identity. `windelsTenantContextRlsDb.test.ts` passes through the guard into a
  real intent write. This fixes context propagation without changing route
  capabilities or roles.
- **Explicit WINDELS tenant/user mismatch — reproduced and fixed.** With an
  active `X-Tenant-ID` for tenant A and an active `X-Windels-User-Id` from
  tenant B, the guard originally validated both independently and continued.
  The real-DB regression then called the downstream Payment Intent create
  service and observed a persisted row attributed to tenant A but carrying
  tenant B's customer ID. The guard now rejects a non-null persisted user
  tenant that differs from the explicit tenant header with 403 before calling
  downstream middleware; the regression verifies that no intent row is
  created. Headerless user-derived context still passes. Explicit tenant
  headers paired with users whose persisted `tenant_id` is NULL remain
  untested and retain their prior behavior.
- **WINDELS payment-status ownership — reproduced and fixed.** A standalone
  Payment Intent (no linked order) owned by tenant B was discoverable through
  the platform-wide intent list; its `SUCCEEDED` status was returned to a
  verified tenant-A user presenting the known `intentKey`. A second source/unit
  case showed the selectors could also be mismatched (foreign `intentKey` plus
  a caller-owned `orderId`). `getPaymentStatus` now binds both selectors to one
  intent, checks its persisted customer and linked order, and denies an
  unowned standalone intent. `windelsPaymentStatusOwnershipRlsDb.test.ts`
  verifies foreign denial and continued access to the user's own standalone
  intent; `windels.gateway.test.ts` covers mismatched selectors.
- **WINDELS gift-card transaction ownership — reproduced and fixed.**
  `getGiftCardTransactionStatus(code, userId)` ignored `userId` and returned an
  assigned tenant-B card's redemption history to a verified tenant-A user who
  knew the code. It now enforces the existing `GiftCard.owner_id` rule for
  assigned cards, while retaining code-based lookup for unassigned bearer
  cards. `windelsGiftCardTransactionOwnershipRlsDb.test.ts` verifies foreign
  denial, owner access, and the unassigned-card behavior. The integration guide
  and WINDELS OpenAPI description now document these ownership rules.
- **WINDELS route/capability review — still partial.** Static route inspection
  confirms service-authenticated commerce routes use the shared service +
  tenant/user guard and per-route `requireCapability`; admin routes use normal
  WMPC authentication and role checks. Regression assertions pin the payment
  status, gift-card transactions, payment initiation, refunds, and cancellation
  capability mappings. The three DB suites exercise guard/service seams, not
  the full HTTP pipeline: service JWT issuance/validation, capability-denial
  responses, rate limiting, request schemas, gateway audit rows, and all cart,
  checkout, order, tracking, refund, cancel, and gift-card-apply ownership paths
  still need one-by-one route-level verification. The service-token trust model
  for a WINDELS-supplied active user ID, and explicit-tenant calls for
  tenantless users, also remain open review points.
- **Still outstanding:** full reclassification of the remaining schema-mapped mutation callbacks; request-to-database tests for each Payment Intent checkout caller and the admin HTTP/auth/capability routes; downstream consumer/notification side-effect tests for the new dispute, reconciliation, and settlement events; unlinked reconciliation/dispute tenant semantics; the platform-wide daily-batch event; and the rest of the WINDELS route/capability review listed above. Hosted staging verification and any checks below explicitly marked unverified also remain outstanding. The direct-emitter map is source-reviewed and the linked-record cases above have individual real-DB regressions, but these service-level tests do not replace the remaining full HTTP and side-effect checks. Hosted CI remains blocked by GitHub account billing/spending restrictions.

## Follow-up verification and regressions

- **Three reported-item follow-up (local, 2026-10-19):** focused backend
  regressions passed **8 files / 43 tests** with `WMPC_RUN_DB_TESTS=1` against
  the local migrated PostgreSQL database. The DB cases cover tenantless-vendor
  rejection, tenant-stamped animal applications/listings under a mismatched
  ambient tenant, and both tenant-owned and global announcement impressions
  under RLS. The NG Services component suite passed **1 file / 3 tests**,
  including all-feed failure, isolated provider failure/retry, and a synchronous
  adapter throw. Backend and frontend type checks plus targeted ESLint passed.
  The local migration runner found all 91 migrations already applied (0
  applied, 91 skipped); post-test checks found no temporary animal/announcement
  fixture rows left behind. This is local verification, not staging.
- **Focused database-backed backend tests (earlier follow-up):** 10 files / 283
  tests passed with `WMPC_RUN_DB_TESTS=1` and `.env.local`. Additional
  SMM/error/announcement redaction tests passed (3 files / 9 tests). The NG
  Services component tests pass (2 tests), including both all-feed and
  one-provider-fails/retry cases.
- **Latest focused RLS/regression batch (local PostgreSQL, 2026-10-19):** **15 files / 16 tests passed**. It includes the financial-event worker and settlement-consumer replay, `monitorPromises` tenant scope, both webhook paths (including payment-intent idempotency), the Payment Intent create/dispute/reconciliation/attempt/routing/case tenant regressions, settlement creation and transfer-submitted attribution, headerless WINDELS tenant propagation, and wishlist price drops. Backend typecheck and lint pass after these service changes. Redis connection-refused warnings occurred in notification-related regressions; queue delivery and live worker side effects remain unverified.
- **WINDELS ownership/context batch (local PostgreSQL, 2026-10-19):** **3 files / 7 tests passed** across `windelsPaymentStatusOwnershipRlsDb.test.ts`, `windelsGiftCardTransactionOwnershipRlsDb.test.ts`, and `windelsTenantContextRlsDb.test.ts`. This includes explicit header/user tenant mismatch rejection before a downstream write, denial of another customer's standalone payment status and assigned gift-card history, and continued access for the legitimate owner. Related mocked/static route checks passed in three files / 50 tests (`windels.gateway.test.ts`, `windels.core.test.ts`, `windels.stage2.test.ts`).
- **OpenAPI/docs verification:** `openapi:check` passes (1,301 paths / 1,687 operations); both WINDELS OpenAPI documents parse and validate with Redocly CLI 1.34.3, with no errors. The hand-maintained `windels.openapi.yaml` still has 66 lint warnings (missing operation IDs / documented 4xx responses and related pre-existing hygiene); the generated platform spec reports ambiguous templated route-path warnings. The repository `npm run openapi:lint` wrapper itself cannot find a locally installed `redocly` binary, so the CLI was run ephemerally via `npx`. Docs portal sync, root documentation references, SBOM freshness, and `git diff --check` pass.
- **Force-RLS SQL generator outputs:** after the full suite regenerated `backend/scripts/force-rls-cutover.sql` and its rollback, both files compare byte-for-byte with `HEAD`; there are no generated-script worktree changes.
- **Headerless local API smoke checks** (no `X-Tenant-ID`): vendor product
  create returned 201 and delete returned 200; animal seller eligibility was
  `NOT_APPLIED`, application returned 201 / `PENDING`, and the original
  eligibility row was restored; announcement click and homepage impression
  returned 202 and their temporary analytics rows were removed; vendor
  promotion creation returned 201, appeared in `/promotions/mine`, and a
  `GLOBAL`-scope attempt returned 403. The temporary product and promotion
  records were deleted. These ran against the local migrated database/API, not
  hosted staging.
- **Latest full unit suites (2026-10-19):** frontend 77 files / 640 tests passed (earlier full frontend run); backend **225 files passed / 2,703 tests passed / 0 failed**, with 69 DB-gated files / 273 tests skipped. The backend run used `WMPC_RUN_DB_TESTS=0` and `--maxWorkers=2`; selected real-DB regressions are recorded separately above, and DB-gated tests were not all enabled in this full-suite run. The first rerun after the WINDELS doc edits correctly failed the docs-portal freshness test; outputs were regenerated and the subsequent full backend run passed. The full-suite `Digest mismatch` and TypeScript-child `SIGKILL` stderr are expected negative-test branches, as described above.
- **Full browser suite:** the local optimized standalone build completed, and
  Playwright real-Chromium journeys passed **47/47** on desktop and 390px
  mobile, using deterministic API contract stubs. This verifies rendered UI,
  routing, private-link boundaries and outgoing client contracts; it does not
  certify live backend persistence or a shared staging environment. An earlier
  dev-server run hit Next.js memory-triggered restarts, so the final full run
  used the production build instead.
- The first backend rerun after OpenAPI regeneration exposed stale derived
  GraphQL, SDK, docs-portal, and inventory artifacts. They were regenerated;
  the OpenAPI/GraphQL/SDK/inventory checks passed in that regeneration pass.
  Latest `npm run docs-portal:check` passes (115 documents, 9 sections, 11
  artifacts), and `npm run sbom:check` passes (2,765 components across four
  workspaces). The full-suite stderr line `Digest mismatch` was expected from
  `platformSbomSigning.test.ts`: its negative drift case appends a newline,
  expects signature verification to fail, then restores the original bytes and
  removes the throwaway signature artifacts. The committed SBOM is current and
  unsigned; no organization signing key is provisioned. The derived inventory
  records 1,301 OpenAPI paths, 1,687 operations, and 735 GraphQL queries;
  release status remains unchanged.
- Backend/frontend type checks and lints pass. Hosted staging verification is
  still outstanding, and nothing was deployed. PR #63 remains open; hosted CI
  could not run because GitHub reported account payment/spending-limit
  restrictions. Production remains **NOT PRODUCTION CERTIFIED**. The earlier
  `VendorCatalog` and `ProductManagement` auth-store stubs / `next/navigation`
  mock remain necessary because those pages are now correctly protected.
