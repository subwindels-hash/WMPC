# Dashboard Audit — 2026-10-23 (full-stack live verification)

Scope: every dashboard in the monorepo (51 dashboard routes across ADMIN,
SUPER_ADMIN, CONTROL_ADMIN, VENDOR, DELIVERY, CUSTOMER roles), exercised
against a fully running local stack (embedded PostgreSQL 17 + migrations +
seed, miniredis, Express API on :5000, production Next.js build on :3000)
with real users of all six roles, real JWTs and real money movements.
No mocks were substituted anywhere; every claim below was executed and
observed.

## How it was tested

1. **Baseline gates** — backend unit suite, frontend unit suite, frontend
   typecheck + lint, mobile jest + tsc + lint: all green before any change.
2. **Read audit** — every static `api.get()` reachable from the 51 dashboard
   pages (and their imported components/hooks) was extracted and replayed
   with role-mapped tokens: 142/142 healthy. All 51 dashboard routes
   SSR-render 200 with no errors.
3. **Write audit** — three generations of a live workflow harness replayed
   the dashboards' exact write payloads (taken verbatim from the page
   sources) across 61 end-to-end checks: product CRUD, wallet order →
   auto-created shipment → driver assignment → PICKED_UP → IN_TRANSIT →
   OUT_FOR_DELIVERY → proof → DELIVERED → order flips DELIVERED → refund
   request → admin approval → wallet credited; auctions create/publish/
   cancel; store-builder full lifecycle incl. permission 403s; professional
   services profile/listing/price persistence; DSAR request + admin fulfil;
   newsletters preview/template; admin pages + blocks + publish; gift cards;
   feature flags; plans; banners; announcements; blog; support; alerts;
   storefront homepages; NG services / Telegram / SMM admin surfaces.
4. **CI-faithful DB-gated verification** — replicated the exact
   `tenant-isolation` CI recipe on a fresh empty database: migrations →
   FORCE-RLS cutover (admin) → two-tenant negative evidence → RFQ negative
   evidence → full test suite with `WMPC_RUN_DB_TESTS=1`.

## Defects found and fixed (all backend; each verified live after the fix)

### 1. Vendor auctions — Publish button always failed on new auctions
`createAuction` with a future `startsAt` yields status SCHEDULED
immediately, and the vendor console deliberately shows **Publish** for
DRAFT *and* SCHEDULED lots. But `publishAuction` computed `next =
SCHEDULED` before the start time and the transition map rejects
SCHEDULED→SCHEDULED, so the button returned
`409 AUCTION_INVALID_TRANSITION "Invalid transition SCHEDULED → SCHEDULED"`
on essentially every newly created auction.
**Fix** (`auction.service.ts`): a same-state publish is now an idempotent
re-validation — every publish-time precondition (kill switch, product
listability, stock, config validation, vendor cap) is still re-checked, but
no status is written and no duplicate `published` event is logged.
**Verified live**: publish of a SCHEDULED lot returns 200, twice (idempotent).

### 2. Admin page builder — “Save blocks” 500ed with an RLS violation
`setBlocks` inserted `page_blocks` rows without a tenant stamp (unlike
`createPage`, which uses `withTenantId`). The RLS WITH CHECK rejects NULL
`tenant_id` for tenant-scoped admins → `new row violates row-level security
policy for table "page_blocks"` → 500 on the dashboard’s exact payload.
**Fix** (`pageBuilder.service.ts`): every block row is stamped via
`withTenantId`, matching `createPage`.
**Verified live**: PUT `/pages/1/blocks` with the dashboard payload
(`{type:'HERO'|'TEXT'|'FAQ', position, config}`) returns 200 and the blocks
read back by slug in order.

### 3. Listing pricing — platform reads invisible under FORCE RLS
`getListingPrice`, `getListingPrices`, `getListingPriceHistory` and
`defaultCurrencyChangeImpact` ran on the module’s raw Prisma client — no
runtime role, no tenant GUC. Under the FORCE-RLS posture CI asserts, they
silently returned **zero rows**: empty vendor price panels, a zero-listing
admin impact preview, and `migrateListingPricesToDefault` “migrating”
nothing when run outside a request context.
**Fix** (`listingPricing.service.ts`): the reads and the audited migration
run under an explicit platform context (`listingPricing.platform`,
SUPER_ADMIN posture — the same pattern dozens of services already use for
platform-scoped data); the migration now copies each superseded row’s
`tenant_id` so new conversion versions stay attributed to the listing’s
tenant (under the platform context `withTenantId` would have written NULL).
**Verified**: the 4 failing DB-gated tests now pass; live
`/currency/listing-price/product/6` → v1/NGN with history, batch works,
impact preview counts 8 listings.

### 4. Professional services — realtime events silently dropped
`publishRealtime` appended outbox rows on the raw client; the
`realtime_events` WITH CHECK rejected the insert and the
`.catch(() => undefined)` at every call site swallowed the error — **no
realtime fan-out for any listing/booking change** (profile updates, listing
created/updated, booking created).
**Fix** (`professionalService.service.ts`): the append runs GUC-scoped —
inside a request the ambient context wins (tenant GUC matches the stamped
tenant), outside one the policy-sanctioned `realtime.outbox` service
identity plus the event’s own tenant apply.
**Verified**: DB-gated outbox test passes; live listing creation writes a
`service.listing_created` row with `tenant_id = 1`.

## Regression coverage added

- `tests/auction.test.ts`: idempotent SCHEDULED re-publish ordering test
  (no-op return after every precondition, before the status write).
- `tests/tenantIsolationTenantContextAdoption.test.ts`: structural tests
  pinning the page-block tenant stamp, the listingPricing platform context
  (all five functions) + tenant-copy in the migration, and the GUC-scoped
  outbox append; adoption census re-pinned (1084 spans / 237 files) with a
  dated note.

## Test results after the fixes

| Suite | Result |
|---|---|
| Backend unit (non-DB) | 253 files / **3,238 passed** (377 DB-gated skipped) |
| Backend DB-gated, CI-faithful fresh DB | **332/332 files, 4,129/4,129 tests** (was 2 files / 5 tests failing) |
| Two-tenant negative evidence | **24/24** |
| RFQ negative evidence | **9/9** |
| FORCE-RLS cutover | ✅ (724 ENABLE / policies intact) |
| Frontend unit | **111 files / 851 passed** |
| Frontend typecheck / lint | ✅ / ✅ (1 pre-existing exhaustive-deps warning) |
| Mobile (jest / tsc / lint) | **22 suites, 206 passed** / ✅ / 0 errors (15 pre-existing warnings) |
| Live write workflows | all 61 checks accounted for: 51 passed outright; the 10 prior failures were re-run after triage — 4 were these product bugs (now fixed & passing), 6 were harness payload errors (correct payloads pass) |

False positives eliminated during triage (documented so they are not
re-reported): shipment assign uses `driverUserId` (not `driverId`);
DELIVERED requires the OUT_FOR_DELIVERY step (dashboard UI enforces the
same map); newsletter template names are slugified on read-back; DSAR type
is ACCESS/DELETE (no EXPORT); block types are UPPERCASE with
`{position, config}` shape.

## Known environment notes / remaining items

- **GitHub Actions on `main` is failing for billing reasons** (“recent
  account payments have failed or your spending limit needs to be
  increased”) — every job dies in ~2s before running. This is why the two
  genuinely-broken DB-gated test files went unnoticed: CI hasn’t actually
  executed tests on recent merges. Restoring billing is an account action
  only the owner can take.
- Browser-based E2E could not run in this sandbox (no browser binaries,
  Playwright CDN unreachable); the repo’s Playwright specs mock all API
  routes anyway. API-level end-to-end flows above stand in for them.
- The dev-only miniredis logs benign `Redis sub adapter` warnings on
  binary socket.io pmessages; production Redis is unaffected and realtime
  rows/dispatch verified directly in the DB.
- No production deployment was performed (per instruction: staging
  verification first).
