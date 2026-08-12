# WMPC Embedded PostgreSQL Evidence — 2026-08-12

> In-sandbox staging evidence produced on a **real PostgreSQL 17.10 server**
> (embedded-postgres binaries via npm — the sandbox has no Docker daemon and
> apt/mirror egress is blocked). The server, migrations, RLS policies, and
> two-tenant negative tests below are the real engine, not a simulation.
> **This is staging-class evidence, not the production certification**: the
> final sign-off still requires the same checks on the provisioned staging
> instance (PRODUCTION_READINESS.md §3), but every script here is written to
> run unchanged on that instance.

## 1. Environment

| Item | Value |
|---|---|
| PostgreSQL | **17.10** (x86_64-pc-linux-gnu), real server on 127.0.0.1:5432 |
| Binaries | `embedded-postgres@17.10.0-beta.17` + `@embedded-postgres/linux-x64@17.10.0-beta.17` (npm) |
| Database | `wmpc` (owner `wmpc` LOGIN CREATEROLE; runtime role `wmpc_runtime` NOLOGIN) |
| App role | `wmpc` — member of `wmpc_runtime` WITH INHERIT+SET (required for `SET LOCAL ROLE`) |
| Schema | All 52 migrations applied via `scripts/pg-evidence/apply-migrations.mjs` (faithful `prisma migrate deploy` equivalent: `_prisma_migrations` bookkeeping + per-migration transactions + sha256 checksums) |
| Reproduce | `DATABASE_URL=postgresql://wmpc:wmpc_dev@127.0.0.1:5432/wmpc node backend/scripts/pg-evidence/apply-migrations.mjs` |

## 2. Migration deploy — 52/52 applied on a FRESH database

```
✅ 000000000000_baseline                       ✅ 20260811012000_animal_livestock_commerce
✅ 20260811000000_tenant_rls_foundation        ✅ 20260811013500_announcement_bar
✅ 20260811000001_tenant_rls_core_commerce     ✅ 20260811015000_gift_card_checkout_redemption
✅ 20260811000002_tenant_rls_communication     ✅ 20260811020500_promotion_engine_completion
✅ 20260811000003_tenant_rls_analytics_bi      ✅ 20260811022000_cart_recovery_completion
✅ 20260811000004_tenant_rls_affiliate_commission  ✅ 20260811023500_notification_center_history
✅ 20260811000005_tenant_rls_subscription_giftcard_payments  ✅ 20260811025000_nigerian_services_transaction_core
✅ 20260811000006_tenant_rls_customer_care_ai  ✅ 20260811030000_vtpass_provider_adapter
✅ 20260811000007_tenant_rls_data_platform_mesh_content  ✅ 20260811031500_communications_provider_lifecycle
✅ 20260811000008_tenant_rls_workflow_search_governance  ✅ 20260811033000_esim_provider_pricing
✅ 20260811000009_tenant_rls_ab_test           ✅ 20260811034500_nigerian_service_gateway_checkout
✅ 20260811011356_tenant_rls_batch_09 … 34     ✅ 20260811040000_nigerian_service_reconciliation
                                               ✅ 20260811041500_marketplace_homepage_variant
                                               ✅ 20260811041600_seed_marketplace_homepage_variant
✅ 20260811050000_tenant_rls_batch_remaining
```

```
Applied: 52  Skipped (already applied): 0
RLS state: 645 tables ENABLE RLS, 29 FORCE RLS, 645 tenant_isolation policies, 665 public tables
```

**Finding (fixed this session) — migration drift:** `20260811012000_animal_livestock_commerce`
failed on a fresh database: `constraint "animal_products_product_id_fkey" already exists`.
The later-regenerated baseline already contains the three tables + FKs, but the older
additive migration re-added them non-idempotently (`ADD CONSTRAINT` without a preceding
`DROP CONSTRAINT IF EXISTS`). Real staging had never run, so this was never caught.
Fixed by making all three FK adds idempotent (matching the repo's DROP-before-CREATE
convention); the announcement/gift-card/promotion migrations were already idempotent.
A fresh-database re-run then passed 52/52. **Any future staging `prisma migrate deploy`
now succeeds end-to-end.**

## 3. tenant-rls-verify.sql — executed on real PostgreSQL

`backend/scripts/tenant-rls-verify.sql` runs verbatim (13 result sets, 791 rows):

| Section | Tables | rls_enabled | rls_forced |
|---|---|---|---|
| 2a foundation (revenue/payment/settlement) | 29 | ✅ true | ✅ **true** |
| 2b core commerce | 10 | ✅ | false (ENABLE-not-FORCE) |
| 2c communication | 6 | ✅ | false |
| 2d analytics/BI | 4 | ✅ | false |
| 2e affiliate/commission | 6 | ✅ | false |
| 2f subscription/gift-card/payments | 18 | ✅ | false |
| 2g customer-care/AI workforce | 17 | ✅ | false |
| 2h data platform/mesh/content | 18 | ✅ | false |
| 2i workflow/search/governance | 17 | ✅ | false |
| 2j media/files | 10 | ✅ | false |
| 2k final unbound models | 9 | ✅ | false |
| Policy listing | **645** `tenant_isolation` (ALL, wmpc_runtime) | | |
| Helper functions | `app_current_tenant_id`, `app_is_super_admin` | | |

```
CENSUS: 645 tables ENABLE RLS · 29 FORCE RLS · 645 tenant_isolation policies · 665 public tables
```

Matches the documented expectation exactly (645/664 = 97.1% of tables; 100% of
tenant-bound tables; the 19 uncovered tables are platform-global by design).

## 4. Two-tenant negative tests — 20/20 PASS (17 isolation + 3 homepages classification)

`backend/scripts/pg-evidence/two-tenant-negative-tests.mjs` seeds tenants 1 & 2 with
rows in **core commerce** (`products`), **money** (`payment_intents`, foundation FORCE),
and **chat** (`conversations`) domains, then exercises the app's exact runtime
mechanism: `BEGIN; SET LOCAL ROLE "wmpc_runtime"; SET LOCAL app.tenant_id='<id>'; …; COMMIT`.

```
PASS  T1 read isolation: products/payment_intents/conversations — products=[101,102] intents=[301] conv=[501]
PASS  T2 read isolation: products — products=[201,202]
PASS  T1 cross-tenant INSERT denied — new row violates row-level security policy for table "products"
PASS  T1 cross-tenant UPDATE denied — rowCount=0
PASS  T1 cross-tenant DELETE denied — rowCount=0
PASS  T1 NULL-tenant INSERT denied — new row violates row-level security policy for table "products"
PASS  No-GUC session reads zero tenant rows — count=0
PASS  SUPER_ADMIN platform role bypasses tenant scoping — count=4
PASS  FORCE: owner connection w/o GUC reads zero rows (bypass closed) — count=0
PASS  FORCE: owner connection w/o GUC zero rows even with WHERE clause — count=0
PASS  FORCE: owner + GUC (membership in wmpc_runtime) reads own rows — policies apply to owner sessions via membership — count=2
PASS  FORCE: wmpc_runtime + GUC reads own rows on FORCE table — count=2
PASS  FORCE: cross-tenant INSERT still denied
PASS  Foundation FORCE table: wmpc_runtime + GUC reads own row — intents=[301]
PASS  Foundation FORCE table: cross-tenant INSERT denied — new row violates row-level security policy for table "payment_intents"
PASS  EXPLAIN: tenant_id index used for scoped read — Index Scan (products_tenant_id_idx)
PASS  Backfill audit dry-run: NULL-tenant rows only in known platform-seed tables — 645 tables scanned
TWO-TENANT NEGATIVE TESTS: 20/20 passed
```

### Findings from the negative-test run

1. **Membership semantics (phase 5b / cutover plan nuance).** The app connection role
   (`wmpc`) must be a member of `wmpc_runtime` (WITH INHERIT + WITH SET — PG 16+
   option syntax) for `SET LOCAL ROLE "wmpc_runtime"` to work. A side effect: the
   `tenant_isolation` policies (`TO wmpc_runtime`) **also apply to owner-role sessions**
   via membership, so post-FORCE an owner connection is constrained exactly like the
   runtime role. Evidence: FORCE'd `products` → owner w/o GUC reads 0 rows; owner + GUC
   reads its own rows. This makes the "owner-bypass" concern moot once membership is
   granted, and it is the reason base-client reads without a GUC return zero rows after
   a FORCE flip (the guardrail in the cutover plan §phase-6 point 6 stands).

2. **Backfill classification — `homepages` seed row (RESOLVED 2026-08-12).**
   The seed migration `20260811041600_seed_marketplace_homepage_variant` inserts the
   premium marketplace homepage with `tenant_id = NULL`, and RLS makes NULL-tenant rows
   invisible to tenant-scoped sessions. **Verified live as a REAL bug, not just a FORCE
   concern**: a `wmpc_runtime` session with `app.tenant_id='1'` reads **0** homepages,
   so any tenant admin calling `activateHomepage` got a 404 and any logged-in tenant
   (frontend sends `X-Tenant-ID` from `localStorage.wmpc_tenant_id`) got a null
   `GET /storefront/homepage`.
   **Classification decision:** `homepages` are **platform-admin-managed marketplace
   templates** (one active template platform-wide; public read endpoints; seed row is
   the platform's own premium marketplace). Implemented in `storefront.service.ts`
   (module 10, 2026-08-12): all four homepage functions — `listHomepages`,
   `getActiveHomepage` (public reads) and `activateHomepage`, `updateHomepageConfig`
   (ADMIN+ writes) — now run inside an **explicit `homepagePlatformContext()`
   (SUPER_ADMIN GUC)**. The context is constructed directly rather than via
   `getServiceContext` overrides because the ambient request context always wins.
   Tenant-owned homepage variants can be added later as tenant-scoped rows; nothing
   prevents them.
   **Evidence (negative-test suite now 20/20):**
   - tenant-scoped session sees 0 homepages (platform rows are not tenant-resolvable)
   - platform context (SUPER_ADMIN GUC) resolves the NULL-tenant seed row (count=1)
   - platform read returns the `WMPC Premium Marketplace` seed row
   Pinned by `tests/tenantIsolationTenantContextAdoption.test.ts` module-10 block
   (4 wrappers on `homepagePlatformContext`, 0 tenant-ambient wrappers on the surface;
   adoption census re-pinned 870 → 868).

3. **Foundation FORCE is already live.** The 29 foundation tables carry FORCE today;
   the runtime role + GUC flow reads and writes them correctly (evidence above), and
   cross-tenant writes are denied — proving the phase-5b mechanism end-to-end on real
   PostgreSQL before any additional flip.

## 5. Phase 5b / 6 status after this evidence

| Phase | Scope | Status |
|---|---|---|
| 5a | non-service writers adopted | ✅ (2026-08-12, code) |
| 5b | runtime-role switch (`wmpc_runtime` + membership + GUC flow) | **Evidence produced in-sandbox (this doc §4)** — deployment remains a staging action: DATABASE_URL must connect as a LOGIN role that is a member of `wmpc_runtime` WITH INHERIT+SET |
| 6 | per-domain FORCE flips | **Semantics proven in-sandbox** (FORCE + owner bypass closed + runtime flow works, §4) — the flips themselves stay gated on the real staging instance per the cutover-plan guardrails, plus the `homepages` classification decision (§4 finding 2) |

## 6. What still blocks certification (unchanged)

- **DB-gated vitest suites (31 files / 522 tests)** need the Prisma **native query
  engine** (`libquery_engine.so.node`), which cannot be downloaded here
  (binaries.prisma.sh egress blocked; no 5.20 WASM engine exists on npm; Prisma 5.20
  driverAdapters still requires the native engine — verified this session). The suites
  run on hosted CI/staging where egress is open. Offline suite in-sandbox: **139 files
  passed / 1450 tests / 0 failures** (31 DB-gated skipped).
- **Hosted CI activation**: `.github/workflows/ci.yml` push still rejected — the GitHub
  App lacks `workflows: write` (verified again 2026-08-12). File is staged on
  `arena/019ff52c-shop` and will push the moment the permission lands.
- **Real staging instance**: run the three scripts in this doc + the psql transcripts
  there; attach to PRODUCTION_READINESS.md §3.
- **Provider credentials, DR drill, observability**: unchanged (external).

## 7. Module 11 — Legacy backfill classification (2026-08-12, same session)

- **Coverage drift closed**: `backfill-classify.mjs --check-files` → 645 RLS tables
  covered by exactly one audit file (9 named-module files: 105 tables; generated
  `tenant-rls-batch-backfill-audit.sql`: 540 tables = 511 batch + ab_test/animal/
  announcement + 29 foundation — the foundation tables previously had NO audit
  file, and the "batches 09–34" audits claimed in GAP_ANALYSIS never existed).
- **Generated audit SQL executes green on real PG**: 540 tables counted in one
  UNION query; NULL-tenant rows on the fresh DB: only `homepages` (1) — the known
  platform seed (module 10).
- **Classification run (fresh DB)**:
  ```
  Scanning 645 RLS tables for NULL-tenant rows (SELECT-only)…
       1  homepages  PLATFORM_GLOBAL(seed) — ... leave NULL
  CLASSIFICATION REPORT COMPLETE (read-only — no rows mutated)
  ```
- The tool is SELECT-only and safe on a copy of production data; staging runs it
  to produce the bucket report, then executes per-bucket UPDATEs only after
  product-owner sign-off (PRODUCTION_READINESS.md §4).

## 8. Module 12 — Auth identity read posture (2026-08-12, same session)

**Two live bugs verified on the real PG (not FORCE-concerns — they bite today,
because `withTenantContext` switches the connection to `wmpc_runtime`):**

```
FAIL  header-less login resolves a TENANT-attributed user — rows=0
FAIL  header-less register duplicate-email check sees existing tenant user — rows=0
```

- **Bug A — header-less login broken for tenant users**: `login`'s user lookup
  ran under the ambient request context (NULL tenant GUC on public routes); the
  `tenant_isolation` policy hides tenant-attributed rows → any client without
  `X-Tenant-ID` (curl, mobile, API integrations, "forgot my tenant") got
  INVALID_CREDENTIALS for a valid tenant account.
- **Bug B — cross-tenant duplicate emails**: `register`'s email-uniqueness check
  ran under the same NULL GUC → it only saw NULL-tenant users, so a second
  tenant could register the same email.

**Fix (code, pinned by 8 tests):**
- Identity-resolution reads are PLATFORM-LEVEL: `login`, `loginWithTwoFactor`,
  `refreshTokens`, `requestPasswordReset`, `resetPassword`, the register
  collision check, and the `auth`/`rbac`/`windels.auth` middleware user lookups
  run under the explicit `authIdentityContext()` (SUPER_ADMIN GUC, constructed
  directly — the ambient request context always wins inside getServiceContext).
- Session writes run under `authUserWriteContext(<user.tenant_id>)`
  (record-derived, phase-5a doctrine) — refresh tokens / password-reset tokens
  / last_login are attributed to the user's OWN tenant, so WITH CHECK passes
  post-FORCE (a NULL-tenant write under a NULL GUC is denied — proven in §4).
- Platform users (tenant_id NULL) get the SUPER_ADMIN bypass for their own
  session writes.

**Probe after the fix (9/9, includes FORCE-mode checks):**
```
PASS  NULL-GUC identity read DENIES tenant rows (guardrail — app must use the identity context)
PASS  identity-context duplicate-email check spans tenants (the module-12 fix) — rows=1
PASS  FORCE: platform-role (SUPER_ADMIN GUC) header-less login resolves any user — rows=1
PASS  FORCE: tenant-header authenticated lookup still resolves own user — rows=1
AUTH READ-POSTURE PROBE: 9/9 passed
```

**FORCE-readiness consequence:** `users`, `refresh_tokens`, `password_reset_tokens`,
and `vendor_profiles` (own-profile reads) are now FORCE-flippable — the
cutover-plan phase-6 guardrail 6 (auth-critical reads) is satisfied. Adoption
census re-pinned 868 → 863 (5 ambient wrappers replaced by the explicit
context factories).

## 9. Module 13 — Storefront/catalog read posture (2026-08-12, same session)

**The marketplace catalog is a cross-tenant mall.** The public feed / product
detail / recommendation endpoints have always shown every tenant's ACTIVE
products, views, and flash sales (owner-bypass base reads). Under a tenant or
NULL GUC the `tenant_isolation` policy hides other tenants' rows — post-FORCE
those unscoped reads would return **zero rows** and the marketplace would
silently empty.

**Live bug fixed alongside:** `recordProductView` (public, no auth) ran under
the ambient context, stamped `tenant_id NULL`, and the WITH CHECK denies
NULL-tenant creates under a NULL GUC — so **header-less view tracking silently
dropped every event** (the best-effort catch hid it). Now the product's tenant
is resolved under the catalog context and the view is created under
`catalogWriteContext(product.tenant_id)`.

**Probe (10/10, idempotent — `scripts/pg-evidence/storefront-read-probe.mjs`):**
```
PASS  catalog context (SUPER_ADMIN GUC) sees BOTH tenants' products (mall) — rows=2
PASS  tenant context sees only its own products — rows=[9101]
PASS  NULL-GUC read sees NO tenant products (guardrail — app must use the catalog context) — rows=0
PASS  FORCE: catalog context still sees the whole mall (feed+flash+views) — feed=2 flash=1 views=1
PASS  FORCE: tenant context still sees only its own rows — feed=[9101]
PASS  FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents) — rows=0
PASS  catalog context resolves the product's tenant (9101 -> tenant 1) — tenant_id=1
PASS  view create under the PRODUCT's own tenant passes WITH CHECK (FORCE)
PASS  view create under a WRONG tenant is denied (WITH CHECK)
PASS  NULL-tenant view create is denied (WITH CHECK)
STOREFRONT READ-POSTURE PROBE: 10/10 passed
```

**FORCE-readiness consequence:** `products`, `product_views`, `flash_sales`,
and `order_items` (catalog read/write paths) are now FORCE-flippable. Adoption
census re-pinned 863 → 862 (recordProductView left the ambient wrapper).

## 10. Module 14 — Search/geo read posture (2026-08-12, same session)

Search is a cross-tenant marketplace surface (mall semantics, like the catalog —
module 13): results, autocomplete, and trending span every tenant's ACTIVE
products/analytics. Post-FORCE, unscoped base reads would return zero rows and
search would silently empty.

**Probe (8/8, idempotent — `scripts/pg-evidence/search-read-probe.mjs`):**
```
PASS  search platform context sees BOTH tenants' products — rows=[9101,9102]
PASS  tenant context sees only its own products — rows=[9101]
PASS  NULL-GUC search read sees NO tenant products (guardrail) — rows=0
PASS  FORCE: search platform context sees the whole mall (search+trend+region) — search=2 trend=2
PASS  FORCE: tenant context sees only its own products — rows=[9101]
PASS  FORCE: NULL-GUC search read returns ZERO rows (the failure the module prevents) — rows=0
PASS  FORCE: user OWN tenant context reads their history — rows=[{"query":"widget"}]
PASS  FORCE: ANOTHER tenant context sees nothing of the user history — rows=0
SEARCH READ-POSTURE PROBE: 8/8 passed
```

**Changes (pinned by 5 tests, census 863, suite 1,476 tests):**
- `search.service.ts`: `searchProducts` / `autocomplete` / `trendingSearches`
  → `searchPlatformContext()` (SUPER_ADMIN GUC); `recentSearches` → tenant-
  ambient wrapper (user's own RLS-bound history).
- `searchIntelligence.service.ts`: `listSearchIndexes` → `searchIndexPlatformContext()`.
- `location.service.ts`: `getProductDisplayRules` / `getRegionPricing` /
  `effectivePrice` / `enrichWithRegionPricing` → `locationPlatformContext()`.
  Geo reference tables (countries/states/cities) are platform-global — unwrapped.

**FORCE-readiness consequence:** `search_history`, `search_indexes`,
`analytics_events`, and `product_region_pricing` (search/location paths) are now
FORCE-flippable.

## 11. Module 15 — Food/vendor-storefront read posture (2026-08-12, same session)

The PUBLIC vendor menu page (`GET /food/vendors/:vendorId/menu`, no auth) shows a
vendor's food_menus/menu_categories/dishes — tenant-owned rows served without any
tenant header. Post-FORCE, an unscoped base read would return zero rows and every
vendor menu page would empty.

**Probe (6/6, idempotent — `scripts/pg-evidence/food-read-probe.mjs`):**
```
PASS  food platform context serves vendor 1 menu (public page) — rows=[9901]
PASS  NULL-GUC read sees NO vendor menu (guardrail — public page must use the platform context) — rows=0
PASS  FORCE: food platform context serves the whole public menu (menu+categories+dishes) — menu=1 cats=1 dishes=1
PASS  FORCE: vendor tenant context sees its own menu — rows=[9901]
PASS  FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents) — rows=0
PASS  FORCE: tenant 2 sees only its own menu (9902) — rows=[9902]
FOOD READ-POSTURE PROBE: 6/6 passed
```

**Changes (pinned by 4 tests, census 865, suite 1,480 tests):**
- `food.service.ts`: `getVendorMenu` → `foodPlatformContext()` (SUPER_ADMIN GUC);
  `listMenus` / `listKitchenQueue` (vendor's own authenticated data) → tenant-
  ambient wrappers; `assertFoodVendor` → `authIdentityContext()`.
- `vendorStore.service.ts`: `assertVendor` → `authIdentityContext()`.

**FORCE-readiness consequence:** `food_menus`, `menu_categories`, `dishes`,
`kitchen_orders` are now FORCE-flippable.

## 12. Module 16 — WINDELS M2M gateway read posture (2026-08-12, same session)

The gateway is service-to-service (WINDELS machine JWT): no browser tenant
header, and its reads span tenants (a user in tenant A querying a product/gift
card in tenant B). Post-FORCE, unscoped base reads would return zero rows.

**Probe (7/7 — `scripts/pg-evidence/gateway-read-probe.mjs`):**
```
PASS  gateway platform context reads a tenant-2 product (cross-tenant, user in tenant 1) — rows=[9102]
PASS  gateway platform context reads the gift card by code (cross-tenant) — rows=[9110]
PASS  NULL-GUC read sees NO tenant product (guardrail — gateway must use the platform context) — rows=0
PASS  FORCE: gateway platform context still serves cross-tenant product + gift card + provider catalog — product=1 giftcard=1
PASS  FORCE: tenant context sees only its own rows (9102 invisible from tenant 1) — rows=0
PASS  FORCE: tenant context reads its own product — rows=1
PASS  record-derived tenant: user 9001 (tenant 1) resolves under its own tenant GUC — rows=1
GATEWAY READ-POSTURE PROBE: 7/7 passed
```

**Changes (pinned by 5 tests, suite 1,485 tests):**
- `product.service.getProduct` → `catalogPlatformContext()` (public product
  page + gateway cross-tenant read).
- `paymentIntentEngine.listProviderAccounts` → platform context (payment-
  method catalog; provider_accounts is a foundation FORCE table).
- `windels.gateway.validateGiftCard` / `getGiftCardTransactionStatus` →
  `gatewayPlatformContext()` (codes platform-issued, redeemed cross-tenant).
- `windels.gateway.getCustomerContext` → `authIdentityContext()`.
- `windelsTenantUserGuard`: derives `req.tenantId` from the user's own
  `tenant_id` when the tenant header is absent (record-derived, module-12
  doctrine) — user-owned gateway rows resolve correctly post-FORCE.

**FORCE-readiness consequence:** `provider_accounts`, `gift_cards`,
`gift_card_redemptions` (gateway paths) are now FORCE-flippable.

## 13. Module 17 — Analytics/admin-reporting read posture (2026-08-12, same session)

Vendor dashboards are the VENDOR's OWN data; admin platform stats and financial
reports are PLATFORM-wide. Under a NULL GUC, post-FORCE unscoped reads return
zero rows — a header-less API client would get an empty dashboard, and the admin
console would show nothing.

**Probe (7/7, idempotent — `scripts/pg-evidence/analytics-read-probe.mjs`):**
```
PASS  vendor tenant context sees its OWN orders + events (vendor dashboard) — orders=[9701] events=1
PASS  NULL-GUC read sees NO vendor orders (guardrail — vendor dashboards must use the record-derived tenant) — rows=0
PASS  admin platform context sees ALL tenants' orders + events (platform stats) — orders=2 events=2
PASS  FORCE: vendor tenant context still sees its OWN orders + events — orders=[9701] events=1
PASS  FORCE: admin platform context still sees ALL tenants (platform stats) — orders=2 events=2
PASS  FORCE: tenant 2 cannot see vendor 1's orders — rows=0
PASS  FORCE: NULL-GUC platform read returns ZERO rows (the failure the module prevents) — rows=0
ANALYTICS READ-POSTURE PROBE: 7/7 passed
```

**Changes (pinned by 4 tests, suite 1,489 tests):**
- `analytics.service.ts`: `vendorDashboard` / `vendorProductPerformance` resolve
  the vendor/product row under `authIdentityContext()` / `catalogPlatformContext()`
  then run all reads under `vendorAnalyticsContext(<tenant_id>)` (record-derived);
  `adminPlatformStats` / `listAnalyticsEvents` / `resolveVendorForEntity` →
  `analyticsPlatformContext()`.
- `adminReporting.service.ts`: `revenueTimeSeries` / `payoutSummary` /
  `taxSummary` / `getRetentionCohorts` → `adminReportingPlatformContext()`.
- `biReporting.service.ts`: `listBiReports` / `listScheduledReports` /
  `executiveSummary` → `biReportingPlatformContext()`.

**FORCE-readiness consequence:** `orders`, `analytics_events`, `bi_reports`,
`scheduled_reports` (analytics paths) are now FORCE-flippable.

## 14. Module 18 — Chat/notification read posture (2026-08-12, same session)

Conversations/messages/inbox are USER-owned rows (participant/user-scoped)
served to header-less clients (socket.io, mobile, API). Post-FORCE a NULL-GUC
read returns zero rows — chat and the notification inbox would silently empty.

**Probe (6/6, idempotent — `scripts/pg-evidence/chat-read-probe.mjs`):**
```
PASS  user tenant context sees OWN conversation + messages + notifications — conv=1 msgs=1 notif=1
PASS  NULL-GUC read sees NO conversation (guardrail — user-owned reads must use the record-derived tenant) — rows=0
PASS  FORCE: user tenant context still sees OWN conversation + messages + notifications — conv=1 msgs=1 notif=1
PASS  FORCE: tenant 2 cannot see tenant 1 conversation under its own GUC — rows=0
PASS  FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents) — rows=0
PASS  FORCE: participant check resolves under own tenant — rows=1
CHAT READ-POSTURE PROBE: 6/6 passed
```

**Changes (pinned by 3 tests, suite 1,492 tests):**
- `chat.service.ts`: `getStreamChat` / `listMessages` / `getConversationForUser`
  / `listMyConversations` resolve the caller's OWN tenant via
  `resolveUserTenant()` (authIdentityContext) then run under
  `chatUserContext(<user.tenant_id>)`; participant checks stay inside.
- `notification.service.ts`: `getMyNotifications` runs under
  `notificationUserContext(<user.tenant_id>)` via `resolveNotificationUserTenant()`.

**FORCE-readiness consequence:** `conversations`, `conversation_participants`,
`chat_messages`, `notifications` (user read paths) are now FORCE-flippable.

## 15. Module 19 — Shipment/logistics read posture (2026-08-12, same session)

Public tracking (tracking number is the credential) and shipment-by-id reads
are CROSS-TENANT — any tenant's shipment must resolve from a public page.
Post-FORCE an unscoped base read returns zero rows.

**Probe (7/7, idempotent — `scripts/pg-evidence/shipment-read-probe.mjs`):**
```
PASS  platform context reads any tenant shipment by tracking number / id (public tracking) — track=1 byid=1
PASS  NULL-GUC read sees NO shipment (guardrail — public tracking must use the platform context) — rows=0
PASS  owner tenant context reads its OWN shipment (authenticated order view) — rows=[9601]
PASS  FORCE: platform context still reads any tenant shipment (public tracking) — track=1 byid=1
PASS  FORCE: owner tenant context still reads its OWN shipment — rows=[9601]
PASS  FORCE: tenant 2 cannot see tenant 1 shipment under its own GUC — rows=0
PASS  FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents) — rows=0
SHIPMENT READ-POSTURE PROBE: 7/7 passed
```

**Changes (pinned by 5 tests, suite 1,497 tests):**
- `shipment.service.ts`: `trackByNumber` / `getShipment` / `validateShippingZone`
  → `shipmentPlatformContext()`; `getShipmentByOrder` resolves the order under
  the platform context then reads the shipment under the ORDER's own tenant
  (`shipmentUserContext(orderTenant)`); `deliveryJobs` / `vendorShipments`
  resolve the caller's own tenant (`resolveShipmentUserTenant`) and run under
  `shipmentUserContext(<tenant_id>)`.
- `deliveryFramework.service.ts`: `listRepositories` / `listReferenceImplementations`
  → `deliveryFrameworkPlatformContext()`.
- `logisticsNetwork.service.ts`: `listCouriers` → `logisticsPlatformContext()`.

**FORCE-readiness consequence:** `shipments`, `shipment_status_history`,
`product_shipping_locations`, `vendor_default_locations` (public + user paths)
are now FORCE-flippable.

## 16. Module 20 — Fraud/AML read posture (2026-08-12, same session)

The fraud engine is a PLATFORM-level control center: alert lists, stats,
trends, breakdowns, and at-risk users span ALL tenants (a fraud actor crosses
tenants by definition), and scoring reads device fingerprints / alerts /
vendor profiles across the whole marketplace. Post-FORCE unscoped base reads
return zero rows.

**Probe (5/5, idempotent — `scripts/pg-evidence/fraud-read-probe.mjs`):**
```
PASS  fraud platform context sees alerts + fingerprints from BOTH tenants (control center) — alerts=2 fps=2
PASS  NULL-GUC read sees NO fraud alerts (guardrail — fraud engine must use the platform context) — rows=0
PASS  FORCE: fraud platform context still sees alerts + fingerprints from BOTH tenants — alerts=2 fps=2
PASS  FORCE: tenant context sees only its own alerts — rows=[9701]
PASS  FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents) — rows=0
FRAUD READ-POSTURE PROBE: 5/5 passed
```

**Changes (pinned by 2 tests, suite 1,499 tests):**
- `fraud.service.ts`: `calculateFraudScore` (signal gathering),
  `listFraudAlerts`, `getFraudStats`, `getFraudTrend`, `getFraudBreakdown`,
  `getAtRiskUsers` → `fraudPlatformContext()` (SUPER_ADMIN GUC). Writes
  (`evaluateAndAlert`, `scanGiftCardAbuse`, `scanFakeVendors`,
  `recordDeviceFingerprint`, `resolveFraudAlert`, `updateFraudRule`) were
  already ambient-wrapped (phase 4/5a).

**FORCE-readiness consequence:** `fraud_alerts`, `fraud_rules`,
`device_fingerprints` are now FORCE-flippable.

## 17. Module 21 — Events/community read posture (2026-08-12, same session)

Event listing + detail are PUBLIC cross-tenant marketplace surfaces (any
tenant's published event must show). Post-FORCE unscoped base reads return zero
rows and the events marketplace would empty.

**Probe (7/7, idempotent — `scripts/pg-evidence/event-read-probe.mjs`):**
```
PASS  platform context sees BOTH tenants' published events (public listing) — rows=[9901,9902]
PASS  NULL-GUC read sees NO published events (guardrail — public listing must use the platform context) — rows=0
PASS  owner tenant context reads its OWN ticket purchases (my tickets) — rows=[9701]
PASS  FORCE: platform context still sees BOTH tenants' published events — rows=[9901,9902]
PASS  FORCE: owner tenant context still reads its OWN tickets — rows=[9701]
PASS  FORCE: tenant 1 cannot see tenant 2 event under its own GUC — rows=0
PASS  FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents) — rows=0
EVENT READ-POSTURE PROBE: 7/7 passed
```

**Changes (pinned by 3 tests, suite 1,502 tests):**
- `event.service.ts`: `listEvents` / `getEvent` / `adminListEvents` →
  `eventPlatformContext()`; `myTickets` / `vendorEvents` →
  `eventUserContext(<owner tenant>)` via `resolveEventUserTenant()`.
- `streamSession.service.ts`: `listSessions` → `streamPlatformContext()`;
  `playbackSummary` → `streamUserContext(<user tenant>)`.

**FORCE-readiness consequence:** `events`, `event_tickets`, `ticket_purchases`,
`stream_sessions` (public + user paths) are now FORCE-flippable.

## 18. Module 22 — Subscription/billing read posture (2026-08-12, same session)

Plan LISTING is a PUBLIC cross-tenant surface (any tenant's active plans must
show on the pricing page). Post-FORCE unscoped base reads return zero rows and
the pricing page would empty.

**Probe (7/7, idempotent — `scripts/pg-evidence/subscription-read-probe.mjs`):**
```
PASS  platform context sees BOTH tenants' active plans (public pricing page) — rows=[9901,9902]
PASS  NULL-GUC read sees NO plans (guardrail — public listing must use the platform context) — rows=0
PASS  owner tenant context reads its OWN subscription (my subscription) — rows=[9801]
PASS  FORCE: platform context still sees BOTH tenants' active plans — rows=[9901,9902]
PASS  FORCE: owner tenant context still reads its OWN subscription — rows=[9801]
PASS  FORCE: tenant 1 cannot see tenant 2 plan under its own GUC — rows=0
PASS  FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents) — rows=0
SUBSCRIPTION READ-POSTURE PROBE: 7/7 passed
```

**Changes (pinned by 3 tests, suite 1,505 tests):**
- `subscription.service.ts`: `listPlans` / `adminListSubscriptions` →
  `subscriptionPlatformContext()`; `getMySubscription` / `listMyInvoices` →
  `subscriptionUserContext(<owner tenant>)` via `resolveSubscriptionUserTenant()`.
- `installment.service.ts`: `listCustomerPlans` →
  `installmentUserContext(<customer tenant>)` via `resolveInstallmentUserTenant()`.

**FORCE-readiness consequence:** `subscription_plans`, `user_subscriptions`,
`subscription_invoices` (public + user paths) are now FORCE-flippable.

## 19. Module 23 — Affiliate/commission read posture (2026-08-12, same session)

Program listing/detail + link-by-code are PUBLIC cross-tenant surfaces
(affiliate marketplace; the code is the credential). Post-FORCE unscoped base
reads return zero rows and the affiliate marketplace would empty.

**Probe (7/7, idempotent — `scripts/pg-evidence/affiliate-read-probe.mjs`):**
```
PASS  platform context sees BOTH tenants' programs + any link by code (public marketplace) — programs=2 link=1
PASS  NULL-GUC read sees NO programs (guardrail — public listing must use the platform context) — rows=0
PASS  owner tenant context reads its OWN links (my links) — rows=[9701]
PASS  FORCE: platform context still sees BOTH tenants' programs + any link by code — programs=2 link=1
PASS  FORCE: owner tenant context still reads its OWN links — rows=[9701]
PASS  FORCE: tenant 1 cannot see tenant 2 program under its own GUC — rows=0
PASS  FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents) — rows=0
AFFILIATE READ-POSTURE PROBE: 7/7 passed
```

**Changes (pinned by 3 tests, suite 1,508 tests):**
- `affiliate.service.ts`: `getProgram` / `listPrograms` / `getLinkByCode` →
  `affiliatePlatformContext()`; `myLinks` / `myReferrals` →
  `affiliateUserContext(<owner tenant>)` via `resolveAffiliateUserTenant()`.
- `commission.service.ts`: `resolveCommissionRate` (checkout seam) /
  `adminListCommissions` / `listRules` → `commissionPlatformContext()`;
  `vendorCommissionSummary` → `commissionUserContext(<vendor tenant>)`.

**FORCE-readiness consequence:** `affiliate_programs`, `affiliate_links`,
`affiliate_referrals`, `commission_records`, `commission_rules` (public + user
paths) are now FORCE-flippable.

## 20. Module 24 — Loyalty/bundles read posture (2026-08-12, same session)

Loyalty accounts/transactions are the USER's OWN data served to header-less
clients (mobile, API). Product bundles are PUBLIC product-facing data shown on
storefront/search/product pages across the whole mall. Post-FORCE unscoped base
reads return zero rows.

**Probe (7/7, idempotent — `scripts/pg-evidence/loyalty-read-probe.mjs`):**
```
PASS  owner tenant context reads its OWN loyalty account + transactions — acct=[9901] txns=1
PASS  NULL-GUC read sees NO loyalty account (guardrail — user-owned reads must use the record-derived tenant) — rows=0
PASS  platform context sees BOTH tenants' bundles (public storefront) — rows=[9801,9802]
PASS  FORCE: owner tenant context still reads its OWN loyalty account + transactions — acct=1 txns=1
PASS  FORCE: platform context still sees BOTH tenants' bundles — rows=[9801,9802]
PASS  FORCE: tenant 2 cannot see tenant 1 loyalty account under its own GUC — rows=0
PASS  FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents) — rows=0
LOYALTY READ-POSTURE PROBE: 7/7 passed
```

**Changes (pinned by 2 tests, census 864, suite 1,510 tests):**
- `loyalty.service.ts`: `getAccount` (moved off the ambient wrapper) +
  `listTransactions` → `loyaltyUserContext(<user tenant>)` via
  `resolveLoyaltyUserTenant()`.
- `bundle.service.ts`: `listBundles` → `bundlePlatformContext()`.

**FORCE-readiness consequence:** `loyalty_accounts`, `loyalty_transactions`,
`product_bundles` (public + user paths) are now FORCE-flippable.

## 21. Module 25 — Wallet/escrow/payments read posture (2026-08-12, this session)

Wallet balance + ledger + payment-transaction history are the USER's OWN
data served to header-less clients (mobile, API). Admin wallet/escrow
totals and payment-engine consoles (intents/attempts/geo/recon/disputes/
webhooks/health) are PLATFORM-wide. Several engine tables already carry
**foundation FORCE** — an unscoped base read returns zero rows TODAY
(live empty-console bug), not just post-FORCE.

**Probe (`scripts/pg-evidence/wallet-read-probe.mjs`):**
```
owner tenant context reads its OWN wallet + ledger + payment history
NULL-GUC read sees NO wallet (guardrail)
platform context sees BOTH tenants' escrows + payment intents (admin console)
FORCE: owner tenant context still reads its OWN wallet + ledger + payments
FORCE: platform context still sees BOTH tenants' escrows + intents
FORCE: tenant 2 cannot see tenant 1 wallet under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 6 tests):**
- `wallet.service.ts`: `getWallet` / `reconcileWallet` / `getTransactionHistory`
  → `walletUserContext(<user tenant>)` via `resolveWalletUserTenant()`;
  `getWalletStats` → `walletPlatformContext()`.
- `escrow.service.ts`: `listEscrow` / `getEscrowStats` → `escrowPlatformContext()`.
- `paymentGateway.service.ts`: `myPaymentTransactions` → `paymentUserContext(<user tenant>)`.
- `paymentIntentEngine.service.ts`: 8 admin list consoles →
  `paymentIntentPlatformContext()` (SUPER_ADMIN GUC).

**FORCE-readiness consequence:** `wallets`, `wallet_ledger`, `escrow_ledger`,
`payment_transactions` (user + admin paths) are now FORCE-flippable.
Foundation payment-engine tables were already FORCE; they are now readable
via the platform context.

## 22. Module 26 — Orders/checkout read posture (2026-08-12, this session)

getOrder is a by-id lookup (order id + RBAC is the credential). listOrders
for CUSTOMER/VENDOR is the user's OWN data; ADMIN lists + refund/return
consoles + cart-recovery analytics are PLATFORM-wide. Post-FORCE an
unscoped base read returns zero rows and order pages / refund queues
would empty.

**Probe (`scripts/pg-evidence/order-read-probe.mjs`):**
```
owner tenant context reads its OWN order by id + list
NULL-GUC read sees NO order (guardrail)
platform context sees BOTH tenants' orders + refunds + returns + carts
FORCE: owner tenant context still reads its OWN order by id + list
FORCE: platform context still sees BOTH tenants' orders + refunds
FORCE: tenant 2 cannot see tenant 1 order under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 6 tests):**
- `order.service.ts`: `getOrder` / `resolveOrderPromotionDiscount` →
  `orderPlatformContext()`; `listOrders` → platform for ADMIN/SUPER_ADMIN,
  `orderUserContext(<user tenant>)` for CUSTOMER/VENDOR.
- `refund.service.ts`: `listRefunds` → user vs admin contexts.
- `returnRequest.service.ts`: `listReturns` → user vs admin contexts.
- `cartRecovery.service.ts`: `cartRecoveryAnalytics` →
  `cartRecoveryPlatformContext()`. `sweepAbandonedCarts` stays unwrapped.

**FORCE-readiness consequence:** `orders`, `refunds`, `return_requests`,
`cart_sessions` (user + admin paths) are now FORCE-flippable.

## 23. Module 27 — Gift Cards read posture (2026-08-12, this session)

Templates + marketplace listings are PUBLIC cross-tenant mall surfaces
(any tenant's active card design must show). validateCheckoutGiftCard
is a by-code lookup (the code is the credential, redeemed across
tenants). Admin/merchant consoles (batches/cards/corporate/analytics/
providers/external orders/onboardings + payment sessions/settlements/
chargebacks/attempts) are PLATFORM-wide. Post-FORCE an unscoped base
read returns zero rows and the gift-card shop / settlement console
would empty.

**Probe (`scripts/pg-evidence/giftcard-read-probe.mjs`):**
```
owner tenant context reads its OWN card by code + template
NULL-GUC read sees NO gift card (guardrail)
platform context sees BOTH tenants' templates + listings + cards + sessions + settlements
FORCE: owner tenant context still reads its OWN card by code + template
FORCE: platform context still sees BOTH tenants' templates + cards + sessions + settlements
FORCE: tenant 2 cannot see tenant 1 card under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 5 tests):**
- `giftCardPlatform.service.ts`: `listTemplates` / `listBatches` /
  `listCards` / `listListings` / `listCorporatePrograms` /
  `listAnalytics` / `listProviders` / `listExternalOrders` /
  `listOnboardings` → `giftCardPlatformContext()`.
- `giftCardCheckout.service.ts`: `validateCheckoutGiftCard` →
  `giftCardCheckoutPlatformContext()`. Nested calls from `createOrder`
  reuse the outer tenant tx (no new GUC). `redeemCheckoutGiftCardInTx`
  stays caller-scoped.
- `externalGiftCardPayment.service.ts`: `listPaymentSessions` /
  `listSettlements` / `listScheduleConfigs` / `listChargebacks` /
  `listAttempts` → `externalGiftCardPlatformContext()`.
- WINDELS gateway `validateGiftCard` / `getGiftCardTransactionStatus`
  stay on `gatewayPlatformContext()` (module 16 — not duplicated).

**FORCE-readiness consequence:** `gift_cards`, `gift_card_templates`,
`gift_card_listings`, `gift_card_redemptions`,
`external_payment_sessions`, `merchant_settlements` (mall + admin +
by-code paths) are now FORCE-flippable.

## 24. Module 28 — Reviews/ratings read posture (2026-08-12, this session)

Product-review listing is a PUBLIC cross-tenant mall surface (any
tenant's PUBLISHED reviews must show on the product page).
listMyReviews is the USER's OWN data served to header-less clients.
Admin moderation listing + app-store reviews/averages are
PLATFORM-wide / public product-facing. Post-FORCE an unscoped base
read returns zero rows and every product review rail would empty.

**Probe (`scripts/pg-evidence/review-read-probe.mjs`):**
```
owner tenant context reads its OWN reviews
NULL-GUC read sees NO reviews (guardrail)
platform context sees BOTH tenants' product reviews + app reviews
FORCE: owner tenant context still reads its OWN reviews
FORCE: platform context still sees BOTH tenants' product reviews + app reviews
FORCE: tenant 2 cannot see tenant 1 reviews under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 4 tests):**
- `review.service.ts`: `listProductReviews` / `adminListReviews` →
  `reviewPlatformContext()`; `listMyReviews` →
  `reviewUserContext(<user tenant>)` via `resolveReviewUserTenant()`.
- `appReview.service.ts`: `listAppReviews` / `getAppReview` /
  `getAppReviewByUser` / `getAverageRating` →
  `appReviewPlatformContext()`.

**FORCE-readiness consequence:** `reviews`, `review_helpful`,
`app_reviews` (public + user + admin paths) are now FORCE-flippable.

## 25. Module 29 — Wishlist read posture (2026-08-12, this session)

Wishlist items are the USER's OWN data served to header-less clients
(mobile, API). Post-FORCE a NULL-GUC read returns zero rows and the
wishlist would silently empty.

**Probe (`scripts/pg-evidence/wishlist-read-probe.mjs`):**
```
owner tenant context reads its OWN wishlist + membership check
NULL-GUC read sees NO wishlist (guardrail)
platform context sees BOTH tenants' wishlist items
FORCE: owner tenant context still reads its OWN wishlist + membership check
FORCE: tenant 2 cannot see tenant 1 wishlist under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 2 tests):**
- `wishlist.service.ts`: `getMyWishlist` / `isInWishlist` →
  `wishlistUserContext(<user tenant>)` via `resolveWishlistUserTenant()`.

**FORCE-readiness consequence:** `wishlist_items` (user read paths)
are now FORCE-flippable.

## 26. Module 30 — Nigerian Services read posture (2026-08-12, this session)

Public catalog + quote page is a marketplace surface. listMyOrders /
order logs / eSIM ownership are the USER's OWN data. Admin usage +
reconciliation dashboards are PLATFORM-wide. Webhook lookup by
provider ref is by-credential. Post-FORCE an unscoped base read
returns zero rows and the services shop / my-orders page would empty.

**Probe (`scripts/pg-evidence/nigerian-service-read-probe.mjs`):**
```
owner tenant context reads its OWN service orders
NULL-GUC read sees NO service orders (guardrail)
platform context sees BOTH tenants' catalog + orders
FORCE: owner tenant context still reads its OWN service orders
FORCE: platform context still sees BOTH tenants' catalog + orders
FORCE: tenant 2 cannot see tenant 1 service orders under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 3 tests):**
- `nigerianService.service.ts`: `listCatalog` / `getPurchaseQuote` /
  `resolveCatalog` / `applyProviderWebhookResult` /
  `serviceReconciliationDashboard` / `usageDashboard` →
  `nigerianServicePlatformContext()`; `listMyOrders` / `getOrderLogs` /
  `resumeMyGatewayService` / `ownedEsimOrder` →
  `nigerianServiceUserContext(<user tenant>)`.

**FORCE-readiness consequence:** `nigerian_service_catalog`,
`nigerian_service_orders`, `nigerian_service_logs` (public + user +
admin paths) are now FORCE-flippable.

## 27. Module 31 — Forum / Community discussions read posture (2026-08-12, this session)

Categories / topics / posts are a PUBLIC marketplace surface (any
tenant's discussion must show on `GET /forum/*`). By-id ownership
checks use the topic/post id as the credential. Paid-community
member + post listings are public by-product-id. Post-FORCE an
unscoped base read returns zero rows and the forum / community
space would empty.

**Probe (`scripts/pg-evidence/forum-read-probe.mjs`):**
```
owner tenant context reads its OWN forum topics
NULL-GUC read sees NO forum rows (guardrail)
platform context sees BOTH tenants' forum + community discussion rows
FORCE: owner tenant context still reads its OWN forum topics
FORCE: platform context still sees BOTH tenants' forum + community discussion rows
FORCE: tenant 2 cannot see tenant 1 forum topics under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 3 tests):**
- `forum.service.ts`: `listCategories` / `listTopics` / `getTopic` /
  `listPosts` / `uniqueTopicSlug` / `assertTopicAuthor` /
  `assertPostAuthor` → `forumPlatformContext()`. Nested
  `uniqueTopicSlug` from `createTopic` reuses the outer tenant tx.
- `communityMember.service.ts`: `listMembers` / `listPosts` →
  `communityMemberPlatformContext()`.
- `communityPlatform.service.ts` has no discussion reads (writers-only).

**FORCE-readiness consequence:** `forum_categories`, `forum_topics`,
`forum_posts`, `community_members`, `community_posts` (public +
by-id paths) are now FORCE-flippable.

## 28. Module 32 — Blog / CMS / Page Builder read posture (2026-08-12, this session)

Blog categories / published posts / by-slug detail, published pages,
landing-page catalog, and published FAQ are PUBLIC marketplace CMS
surfaces. `getPost` moved off the ambient `getServiceContext` wrapper
so header-less clients resolve any tenant's post. Post-FORCE an
unscoped base read returns zero rows and the blog / pages / FAQ
would empty.

**Probe (`scripts/pg-evidence/blog-read-probe.mjs`):**
```
owner tenant context reads its OWN blog posts
NULL-GUC read sees NO blog/page rows (guardrail)
platform context sees BOTH tenants' blog + pages + landing + FAQ
FORCE: owner tenant context still reads its OWN blog posts
FORCE: platform context still sees BOTH tenants' blog + pages + landing + FAQ
FORCE: tenant 2 cannot see tenant 1 blog posts under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 4 tests):**
- `blog.service.ts`: `listCategories` / `listPosts` / `getPost` /
  `uniqueSlug` → `blogPlatformContext()`. Nested `uniqueSlug` from
  `createPost` reuses the outer tenant tx. Census 864 → 863.
- `pageBuilder.service.ts`: `listPages` / `getPage` →
  `pageBuilderPlatformContext()`.
- `cms.service.ts`: `listLandingPages` / `listFaq` →
  `cmsPlatformContext()`.

**FORCE-readiness consequence:** `blog_categories`, `blog_posts`,
`pages`, `page_blocks`, `landing_pages`, `faq_items` (public +
by-slug paths) are now FORCE-flippable.

## 29. Module 33 — Coupons / Flash Sales / Promotions read posture (2026-08-12, this session)

By-code coupon validation is a checkout seam (code is the credential).
Public flash-sale deals + promotion listing are mall surfaces.
Vendor coupon lists are the vendor's OWN data. Campaign listing +
analytics are ADMIN consoles. Post-FORCE an unscoped base read
returns zero rows and checkout coupon apply / deals pages / campaign
consoles would empty.

**Probe (`scripts/pg-evidence/promo-read-probe.mjs`):**
```
owner tenant context reads its OWN coupons
NULL-GUC read sees NO coupon/flash/promo rows (guardrail)
platform context sees BOTH tenants' coupons + flash sales + promotions + campaigns
FORCE: owner tenant context still reads its OWN coupons
FORCE: platform context still sees BOTH tenants' promo-engine rows
FORCE: tenant 2 cannot see tenant 1 coupons under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 5 tests):**
- `coupon.service.ts`: `validateCouponForUser` + admin `listCoupons` →
  `couponPlatformContext()`; vendor `listCoupons` →
  `couponUserContext(<vendor tenant>)`. Nested validate from
  `createOrder` reuses the outer tenant tx.
- `flashSale.service.ts`: `listFlashSales` → `flashSalePlatformContext()`.
  `claimFlashStock` / `releaseFlashStock` stay caller-scoped.
- `promotion.service.ts`: `listPromotions` / `validateAndApply` /
  `promotionAnalytics` / unique slug → `promotionPlatformContext()`.
- `campaign.service.ts`: `listCampaigns` / `campaignAnalytics` →
  `campaignPlatformContext()`. `activateScheduledCampaigns` stays
  unwrapped (batch loop).

**FORCE-readiness consequence:** `coupons`, `coupon_usages`,
`flash_sales`, `promotions`, `promotion_usages`, `campaigns`
(public + by-code + admin paths) are now FORCE-flippable.

## 30. Module 34 — Appointments / Bookings / Courses / Learning read posture (2026-08-12, this session)

Vendor calendars + upcoming bookings + enrollments + course
progress are the USER's OWN data served to header-less clients.
Chapter listing is a PUBLIC by-product-id mall preview.
Tutorials / skill assessments / certification assessments /
AI-assistant logs are platform catalogs. Post-FORCE an unscoped
base read returns zero rows and booking / course / academy
surfaces would empty.

**Probe (`scripts/pg-evidence/learning-read-probe.mjs`):**
```
owner tenant context reads its OWN appointments + enrollments + progress
NULL-GUC read sees NO appointment/chapter/tutorial/assessment rows (guardrail)
platform context sees BOTH tenants' chapters + tutorials + skills + assessments + assistant logs
FORCE: owner tenant context still reads its OWN appointments + enrollments
FORCE: platform context still sees BOTH tenants' learning/catalog rows
FORCE: tenant 2 cannot see tenant 1 appointments under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 6 tests):**
- `appointment.service.ts`: `listVendorAppointments` / `upcomingForUser`
  → `appointmentUserContext(<user tenant>)` via
  `resolveAppointmentUserTenant()`.
- `courseLesson.service.ts`: `listChapters` → `coursePlatformContext()`;
  `hasCourseAccess` / `getEnrollment` → `courseUserContext(<user tenant>)`.
  Nested `hasCourseAccess` from `enrollCourse` reuses the outer tenant tx.
- `courseProgress.service.ts`: `getProgress` →
  `courseProgressUserContext(<user tenant>)`.
- `knowledgeLearning.service.ts`: `listTutorials` /
  `listSkillAssessments` → `knowledgeLearningPlatformContext()`.
- `assessment.service.ts`: `listAssessments` / `getAssessment` →
  `assessmentPlatformContext()`.
- `aiLearningAssistant.service.ts`: `listAiLearningAssistants` /
  `getAiLearningAssistant` → `aiLearningAssistantPlatformContext()`.
- `learningPlatform.service.ts` is writers-only (left unwrapped).

**FORCE-readiness consequence:** `appointments`, `course_chapters`,
`course_enrollments`, `digital_course_progress`, `tutorials`,
`skill_assessments`, `assessments`, `ai_learning_assistants`
(user + public + catalog paths) are now FORCE-flippable.

## 31. Module 35 — Digital products / creator read posture (2026-08-12, this session)

Vendor digital catalogs + buyer libraries + creator stats are the
USER's OWN data served to header-less clients. License-key verify
is a by-key lookup (the key is the credential). The creator
leaderboard is a PUBLIC mall ranking. Post-FORCE an unscoped base
read returns zero rows and the library / vendor catalog /
leaderboard would empty.

**Probe (`scripts/pg-evidence/creator-read-probe.mjs`):**
```
owner tenant context reads its OWN digital products + library
NULL-GUC read sees NO digital-product/license rows (guardrail)
platform context sees the license by key + BOTH tenants' digital products + access rows
FORCE: owner tenant context still reads its OWN digital products + library
FORCE: platform context still sees the license by key + BOTH tenants' digital products
FORCE: tenant 2 cannot see tenant 1 digital products under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 4 tests):**
- `digitalProduct.service.ts`: `verifyLicense` →
  `digitalProductPlatformContext()`; `listMyDigitalProducts` /
  `myLibrary` → `digitalProductUserContext(<user tenant>)`.
  `grantAccessForOrder` stays unwrapped (fulfillment writer).
- `creatorAnalytics.service.ts`: `creatorStats` →
  `creatorAnalyticsUserContext(<vendor tenant>)`;
  `creatorLeaderboard` → `creatorAnalyticsPlatformContext()`.
- `creatorOnboarding.service.ts` `getOnboarding` is get-or-create
  (writer, already ambient).

**FORCE-readiness consequence:** `digital_products`, `digital_access`,
`license_keys` (user + by-key + leaderboard paths) are now
FORCE-flippable.

## 32. Module 36 — Show Love read posture (2026-08-12, this session)

Received gifts are the USER's OWN inbox served to header-less
clients. Product like counts + vendor follower counts are PUBLIC
by-id mall counts. Post-FORCE an unscoped base read returns zero
rows and the gift inbox / social-proof counters would empty.

**Probe (`scripts/pg-evidence/showlove-read-probe.mjs`):**
```
owner tenant context reads its OWN received gifts
NULL-GUC read sees NO gift/like/follow rows (guardrail)
platform context sees BOTH tenants' likes + follows + gifts
FORCE: owner tenant context still reads its OWN received gifts
FORCE: platform context still sees BOTH tenants' likes + follows
FORCE: tenant 2 cannot see tenant 1 received gifts under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 3 tests):**
- `showLove.service.ts`: `productLikeCount` / `vendorFollowerCount`
  → `showLovePlatformContext()`; `listLoveReceived` →
  `showLoveUserContext(<user tenant>)`.

**FORCE-readiness consequence:** `product_likes`, `vendor_follows`,
`show_love_payments` (public + user paths) are now FORCE-flippable.

## 33. Module 37 — Warehouse / Inventory read posture (2026-08-12, this session)

Inventory history, low-stock, warehouses, stock, pick lists, and
transfers are the VENDOR's OWN fulfillment console served to
header-less clients. Bins-by-warehouse-id is a by-id lookup
(warehouse id is the credential). Post-FORCE an unscoped base
read returns zero rows and the warehouse console would empty.

**Probe (`scripts/pg-evidence/inventory-read-probe.mjs`):**
```
owner tenant context reads its OWN inventory + ledger + warehouses
NULL-GUC read sees NO inventory/warehouse rows (guardrail)
platform context sees BOTH tenants' inventory + bins + warehouses
FORCE: owner tenant context still reads its OWN inventory + warehouses + stock + picks
FORCE: platform context still sees BOTH tenants' bins + inventory
FORCE: tenant 2 cannot see tenant 1 inventory/warehouses under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 4 tests):**
- `productInventory.service.ts`: `inventoryHistory` / `listLowStock`
  → `inventoryUserContext(<vendor tenant>)`. `getOrCreateInventory`
  stays a get-or-CREATE writer. `decrementOrderStock` / `restockOrder`
  stay caller-scoped (InTx).
- `warehouse.service.ts`: `listWarehouses` / `listStock` /
  `listPickLists` / `listTransfers` → `warehouseUserContext(<vendor
  tenant>)`; `listBins` → `warehousePlatformContext()`.

**FORCE-readiness consequence:** `product_inventory`,
`product_inventory_transactions`, `warehouses`, `warehouse_items`,
`pick_lists`, `warehouse_bins` (vendor + by-id paths) are now
FORCE-flippable.

## 34. Module 38 — Animal Marketplace read posture (2026-08-12, this session)

Public listings, by-id detail, the active animal policy, and the
checkout seam are CROSS-TENANT mall surfaces. Admin analytics is
platform-wide. Post-FORCE an unscoped base read returns zero rows
and the animal shop would empty.

**Probe (`scripts/pg-evidence/animal-read-probe.mjs`):**
```
owner tenant context reads its OWN animal listing + policy + eligibility
NULL-GUC read sees NO animal listing/policy/eligibility rows (guardrail)
platform context sees BOTH tenants' listings + policies + by-id listing
FORCE: owner tenant context still reads its OWN animal listing + policy + eligibility
FORCE: platform context still sees BOTH tenants' listings + policies
FORCE: tenant 2 cannot see tenant 1 animal listing/policy under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 3 tests):**
- `animalMarketplace.service.ts`: `getActiveAnimalPolicy` /
  `listAnimalListings` / `getAnimalListing` /
  `assertAnimalCheckoutAllowed` / `animalAnalytics` →
  `animalPlatformContext()`. Nested policy reads from writers reuse
  the outer tenant tx. `searchAnimalAssistant` only delegates.

**FORCE-readiness consequence:** `animal_products`,
`animal_policies`, `animal_seller_eligibility` (public + checkout +
admin paths) are now FORCE-flippable.

## 35. Module 39 — App Store / Theme Studio read posture (2026-08-12, this session)

App catalog + by-id/slug + version list/by-id/by-key/latest are
PUBLIC mall surfaces. Theme packages + Theme parent listing are
public catalogs. Post-FORCE an unscoped base read returns zero
rows and the extension store / theme picker would empty.
`getBrandingFooterConfig` reads `platform_settings` (platform-global,
no tenant_id) and stays unwrapped.

**Probe (`scripts/pg-evidence/appstore-read-probe.mjs`):**
```
owner tenant context reads its OWN app + theme package
NULL-GUC read sees NO app/theme rows (guardrail)
platform context sees BOTH tenants' apps + versions + themes + packages
FORCE: owner tenant context still reads its OWN app
FORCE: platform context still sees BOTH tenants' app-store + theme catalogs
FORCE: tenant 2 cannot see tenant 1 apps/themes under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 4 tests):**
- `appStore.service.ts`: `listApps` → `appStorePlatformContext()`.
- `appStoreApp.service.ts`: `listAppStoreApps` / `getAppStoreApp` /
  `getAppStoreAppBySlug` → `appStoreAppPlatformContext()`.
- `appStoreVersion.service.ts`: `listAppStoreVersions` /
  `getAppStoreVersion` / `getAppStoreVersionByKey` /
  `getLatestVersion` → `appStoreVersionPlatformContext()`.
- `themeStudio.service.ts`: `listPackages` →
  `themeStudioPlatformContext()`. Branding footer stays unwrapped.
- `ecosystem.service.ts`: `listThemes` → `ecosystemPlatformContext()`.
  `listApps` only delegates to `appStore.listApps`.

**FORCE-readiness consequence:** `app_store_apps`,
`app_store_versions`, `themes`, `theme_packages` (public + by-id/slug
paths) are now FORCE-flippable.

## 36. Module 40 — Vendor Store / SLA / Success read posture (2026-08-12, this session)

SLA score, performance, and health are the VENDOR's OWN console
served to header-less clients. Marketplace revenue average is a
platform-wide benchmark. Post-FORCE an unscoped base read returns
zero rows and the vendor success center would empty.
`getStoreSettings` / `getSlaConfig` stay get-or-CREATE writers.

**Probe (`scripts/pg-evidence/vendor-read-probe.mjs`):**
```
owner tenant context reads its OWN sla + performance + health + store settings
NULL-GUC read sees NO vendor console rows (guardrail)
platform context sees BOTH tenants' performance + sla (marketplace benchmark)
FORCE: owner tenant context still reads its OWN sla + performance + health + store settings
FORCE: platform context still sees BOTH tenants' performance + sla
FORCE: tenant 2 cannot see tenant 1 sla/performance under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 4 tests):**
- `vendorSla.service.ts`: `getVendorSlaScore` →
  `vendorSlaUserContext(<vendor tenant>)`. Nested `getSlaConfig`
  reuses the outer vendor-tenant tx.
- `vendorSuccess.service.ts`: `getVendorPerformance` /
  `getHealthScore` / `aiBusinessCoachSuggestion` →
  `vendorSuccessUserContext(<vendor tenant>)`;
  `getAverageVendorRevenue` → `vendorSuccessPlatformContext()`.
  Nested average from `recordPerformance` reuses the outer tenant tx.
- `vendorStore.service.ts`: `getStoreSettings` stays get-or-CREATE.

**FORCE-readiness consequence:** `vendor_slas`,
`vendor_performances`, `vendor_health_scores`,
`vendor_store_settings` (vendor + marketplace-benchmark paths) are
now FORCE-flippable.

## 37. Module 41 — Media / Files read posture (2026-08-12, this session)

Product-page media is a PUBLIC by-product-id mall gallery. Asset
register + assignments are public read-only routes. DAM + document
library + EAM lists are AUTH but not user-filtered. Post-FORCE an
unscoped base read returns zero rows and every product media rail
/ asset register / DAM console would empty.

**Probe (`scripts/pg-evidence/media-read-probe.mjs`):**
```
owner tenant context reads its OWN product media + asset
NULL-GUC read sees NO media/files rows (guardrail)
platform context sees BOTH tenants' media + assets + assignments + DAM + documents
FORCE: owner tenant context still reads its OWN product media + asset
FORCE: platform context still sees BOTH tenants' media + assets + assignments + DAM + documents
FORCE: tenant 2 cannot see tenant 1 media/assets under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 4 tests):**
- `productMedia.service.ts`: `listMedia` →
  `productMediaPlatformContext()`.
- `asset.service.ts`: `listAssets` / `getAsset` →
  `assetPlatformContext()`.
- `assetAssignment.service.ts`: `listAssetAssignments` /
  `getAssetAssignment` / `getCurrentAssignment` →
  `assetAssignmentPlatformContext()`.
- `contentIntelligence.service.ts`: `listContentAssets` /
  `listTags` / `listClassifications` / `listTranscodeJobs` →
  `contentIntelligencePlatformContext()`.
- `documentManagement.service.ts`: `listDocuments` / `getDocument`
  → `documentManagementPlatformContext()`.
- `enterpriseAsset.service.ts`: `listAssets` / `listMaintenance`
  → `enterpriseAssetPlatformContext()`.

**FORCE-readiness consequence:** `product_media`, `assets`,
`asset_assignments`, `content_assets`, `managed_documents`
(public + by-id + AUTH-catalog paths) are now FORCE-flippable.

## 38. Module 42 — Livestream read posture (2026-08-12, this session)

Public livestream catalog + by-id detail are CROSS-TENANT mall
surfaces. vendorStreams is the VENDOR's OWN console. Post-FORCE an
unscoped base read returns zero rows and the live shop / vendor
console would empty. Product stream sessions stay on module 21.

**Probe (`scripts/pg-evidence/livestream-read-probe.mjs`):**
```
owner tenant context reads its OWN livestream
NULL-GUC read sees NO livestream rows (guardrail)
platform context sees BOTH tenants' livestreams (public catalog + by-id)
FORCE: owner tenant context still reads its OWN livestream
FORCE: platform context still sees BOTH tenants' livestreams
FORCE: tenant 2 cannot see tenant 1 livestreams under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 3 tests):**
- `livestream.service.ts`: `listStreams` / `getStream` →
  `livestreamPlatformContext()`; `vendorStreams` →
  `livestreamUserContext(<vendor tenant>)`. Writers stay ambient.

**FORCE-readiness consequence:** `live_streams`,
`live_stream_products` (public + vendor paths) are now
FORCE-flippable.

## 39. Module 43 — B2B read posture (2026-08-12, this session)

Admin / unscoped account + PO + quote lists are PLATFORM consoles.
Owner/vendor-filtered lists are the USER's OWN data. Public by-id /
by-reg / by-quote-number + quote consoles are mall/credential
lookups. Post-FORCE an unscoped base read empties the B2B desk.
`procurementDashboard` stays get-or-CREATE.

**Probe (`scripts/pg-evidence/b2b-read-probe.mjs`):**
```
owner tenant context reads its OWN account + PO + quote
NULL-GUC read sees NO b2b rows (guardrail)
platform context sees BOTH tenants' accounts + POs + quotes
FORCE: owner tenant context still reads its OWN account + PO + quote
FORCE: platform context still sees BOTH tenants' accounts + POs + quotes
FORCE: tenant 2 cannot see tenant 1 accounts/POs under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 4 tests):**
- `b2b.service.ts`: `listB2BAccounts` / `listPurchaseOrders` /
  `listQuotes` split platform vs `b2bUserContext(<owner/vendor
  tenant>)`; `listTeams` → `b2bPlatformContext()`.
- `b2bAccount.service.ts`: list / by-id / by-reg →
  `b2bAccountPlatformContext()`; by-owner →
  `b2bAccountUserContext(<owner tenant>)`.
- `b2bQuote.service.ts`: 7 public/console reads →
  `b2bQuotePlatformContext()`.
- `procurement.service.ts`: 4 list consoles →
  `procurementPlatformContext()`. Controller lists no longer
  construct a per-request `PrismaClient`.

**FORCE-readiness consequence:** `b2b_accounts`,
`purchase_orders`, `b2b_quotes` (public + owner + admin paths)
are now FORCE-flippable.

## 40. Module 44 — Omnichannel / POS edge read posture (2026-08-12, this session)

Channel catalog + channel-order lists are AUTH admin consoles
(channel names are globally unique). POS/edge device + offline-
queue lists are AUTH consoles (not user-filtered). Post-FORCE an
unscoped base read empties the omnichannel / POS desk.

**Probe (`scripts/pg-evidence/omnichannel-read-probe.mjs`):**
```
owner tenant context reads its OWN channel + order + POS device + queue
NULL-GUC read sees NO omnichannel/POS rows (guardrail)
platform context sees BOTH tenants' channels + orders + devices + queues
FORCE: owner tenant context still reads its OWN channel + order + device + queue
FORCE: platform context still sees BOTH tenants' channels + orders + devices + queues
FORCE: tenant 2 cannot see tenant 1 channels/orders under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 3 tests):**
- `omnichannel.service.ts`: `listChannels` / `listChannelOrders`
  → `omnichannelPlatformContext()`. Writers stay ambient.
- `edgeOffline.service.ts`: `listDevices` / `listQueue` →
  `edgeOfflinePlatformContext()`. Writers stay ambient.

**FORCE-readiness consequence:** `omnichannel_channels`,
`channel_orders`, `edge_devices`, `offline_queues` (admin
catalog paths) are now FORCE-flippable.

## 41. Module 45 — Image / Voice Search read posture (2026-08-12, this session)

`searchByImage` is a PUBLIC mall surface (any tenant's indexed
product must match). Voice STT has no Prisma and feeds
`searchProducts` (module 14). Post-FORCE an unscoped base read
empties visual search.

**Probe (`scripts/pg-evidence/imagesearch-read-probe.mjs`):**
```
owner tenant context reads its OWN visual index + product
NULL-GUC read sees NO visual-index/product rows (guardrail)
platform context sees BOTH tenants' visual indexes + products
FORCE: owner tenant context still reads its OWN visual index + product
FORCE: platform context still sees BOTH tenants' visual indexes + products
FORCE: tenant 2 cannot see tenant 1 visual index/product under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 3 tests):**
- `imageSearch.service.ts`: `searchByImage` →
  `imageSearchPlatformContext()` (hash/sharp stays outside the
  tenant tx). Writers stay ambient.
- `voiceSearch.service.ts`: `transcribeAudio` stays unwrapped
  (no Prisma; feeds module-14 `searchProducts`).

**FORCE-readiness consequence:** `product_visual_index` (public
image-search path) is now FORCE-flippable.

## 42. Module 46 — Customer Care / AI Workforce / Support Tickets
read posture (2026-08-12, this session)

CRM timeline + unified 360 view are the USER's OWN data.
Care-agent / escalation / analytics / supervision consoles and
AI-OS department/memory/tool + commerce-OS agent/task lists are
AUTH admin catalogs. `listCareConversations` splits customer vs
admin. `getOrCreate360Profile` stays get-or-CREATE.

**Probe (`scripts/pg-evidence/customercare-read-probe.mjs`):**
```
owner tenant context reads its OWN ticket + timeline + care conversation
NULL-GUC read sees NO care/workforce rows (guardrail)
platform context sees BOTH tenants' tickets + timelines + conversations + segments + departments
FORCE: owner tenant context still reads its OWN ticket + timeline + care conversation
FORCE: platform context still sees BOTH tenants' tickets + conversations + segments + departments
FORCE: tenant 2 cannot see tenant 1 tickets/conversations under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 4 tests):**
- `customer360.service.ts`: `getTimeline` →
  `customer360UserContext(<user tenant>)`. `getOrCreate360Profile`
  stays get-or-CREATE.
- `crm360.service.ts`: `listSegments` → `crm360PlatformContext()`;
  `customer360` → `crm360UserContext(<user tenant>)`.
- `customerCareWorkforce.service.ts`: 4 admin lists →
  `customerCarePlatformContext()`; `listCareConversations` split.
- `aiAgentOs.service.ts`: `listDepartments` / `listMemories` /
  `listTools` → `aiAgentOsPlatformContext()`.
- `commerceOS.service.ts`: `listAgents` / `listTasks` →
  `commerceOsAgentPlatformContext()`. Identity / contract /
  command-center lists stay for later modules.

**FORCE-readiness consequence:** `support_tickets`,
`customer_interactions`, `customer_care_conversations`,
`customer_segments`, `ai_agent_departments` (user + admin paths)
are now FORCE-flippable.

## 43. Module 47 — WhatsApp Commerce read posture (2026-08-12, this session)

wa_id federation is PLATFORM identity resolution. Cart +
order-by-number are the USER's OWN data. The WhatsApp channel
row is a globally unique catalog. `secret_entries` is
platform-global (no tenant_id). get-or-CREATE identity/care
writers stay ambient.

**Probe (`scripts/pg-evidence/whatsapp-read-probe.mjs`):**
```
owner tenant context reads its OWN federation + cart + order
NULL-GUC read sees NO whatsapp commerce rows (guardrail)
platform context sees BOTH tenants' federations + carts + orders
FORCE: owner tenant context still reads its OWN federation + cart + order
FORCE: platform context still sees BOTH tenants' federations (wa_id lookup)
FORCE: tenant 2 cannot see tenant 1 cart/order under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 4 tests):**
- `whatsApp.config.service.ts`: `getChannel` →
  `whatsAppConfigPlatformContext()`. `secret_entries` stays
  unwrapped.
- `whatsApp.identity.service.ts`: `resolveUserForWaId` /
  `isVerifiedIdentity` → `whatsAppIdentityPlatformContext()`.
  `resolveOrCreateIdentity` stays get-or-CREATE.
- `whatsApp.cart.ts`: `getCartForUser` →
  `whatsAppCartUserContext(<user tenant>)`.
- `whatsApp.shopping.service.ts`: `findOrderByNumber` →
  `orderUserContext(<user tenant>)`. Search/product/listOrders
  only delegate.

**FORCE-readiness consequence:** `identity_federations`,
`cart_sessions` (WhatsApp paths) are now FORCE-flippable.

## 44. Module 48 — Workflow / Governance read posture (2026-08-12, this session)

Workflow lists / runs / versions / audit logs are AUTH ADMIN+
consoles. Governance bodies / policies / SOPs / checklists /
risks / radar, policy versions / approvals / enforcements /
evidence, marketplace review cases, and command-center
dashboards / alerts are AUTH admin catalogs. Policy + body
names are globally unique, so lists span tenants.
`seedExampleWorkflows` stays a seed writer.
`upsertComplianceDashboard` stays get-or-CREATE. Identity /
contract lists stay for later modules.

**Probe (`scripts/pg-evidence/workflow-read-probe.mjs`):**
```
owner tenant context reads its OWN workflow + run + policy + body + checklist
NULL-GUC read sees NO workflow/governance rows (guardrail)
platform context sees BOTH tenants' workflows + runs + policies + bodies + checklists
FORCE: owner tenant context still reads its OWN workflow + run + policy + body + checklist
FORCE: platform context still sees BOTH tenants' workflows + runs + policies + bodies + checklists
FORCE: tenant 2 cannot see tenant 1 workflow/run/policy under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 5 tests):**
- `workflow.service.ts`: `listWorkflows` / `listRuns` /
  `listVersions` / `auditLogs` → `workflowPlatformContext()`.
  `seedExampleWorkflows` stays a seed writer.
- `governanceCharter.service.ts`: `listBodies` /
  `listCharterMembers` → `governanceCharterPlatformContext()`.
- `governanceRepository.service.ts`: 6 catalogs →
  `governanceRepositoryPlatformContext()`.
- `policyManagement.service.ts`: 4 lists →
  `policyManagementPlatformContext()`. `upsertComplianceDashboard`
  stays get-or-CREATE.
- `marketplaceGovernance.service.ts`: `listReviewCases` →
  `marketplaceGovernancePlatformContext()`.
- `commerceOS.service.ts`: `listDashboards` / `listAlerts` →
  `commerceOsCommandPlatformContext()`. Identity / contract
  lists stay for later modules.

**FORCE-readiness consequence:** `workflows`, `workflow_runs`,
`governance_policies`, `governance_bodies`,
`compliance_checklists` (admin catalog paths) are now
FORCE-flippable.

## 45. Module 49 — Data Platform / Mesh / Content Intelligence
read posture (2026-08-12, this session)

Data catalog / quality / compliance reports, data products /
contracts, twin assets / networks / replays, and knowledge-graph
nodes / edges / semantic search are AUTH admin catalogs.
Catalog + data-product names are globally unique, so lists span
tenants. Content-intelligence DAM lists stay on module 41. BI
reports stay on module 17. `semanticSearch` moved off ambient
`getServiceContext` (census 863 → 862). Controller quality /
compliance reports no longer construct `new PrismaClient()`.

**Probe (`scripts/pg-evidence/dataplatform-read-probe.mjs`):**
```
owner tenant context reads its OWN catalog + product + twin + node + network
NULL-GUC read sees NO data-platform rows (guardrail)
platform context sees BOTH tenants' catalogs + products + twins + nodes + networks
FORCE: owner tenant context still reads its OWN catalog + product + twin + node + network
FORCE: platform context still sees BOTH tenants' catalogs + products + twins + nodes + networks
FORCE: tenant 2 cannot see tenant 1 catalog/product/twin under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 4 tests):**
- `dataGovernance.service.ts`: `listCatalog` /
  `listQualityReports` / `listComplianceReports` →
  `dataGovernancePlatformContext()`. Controller no longer
  constructs `new PrismaClient()`.
- `dataMesh.service.ts`: `listDataProducts` /
  `listDataContracts` → `dataMeshPlatformContext()`.
- `digitalTwin.service.ts`: `listTwinAssets` →
  `digitalTwinPlatformContext()`.
- `digitalTwinPlatform.service.ts`: `listNetworks` /
  `listReplays` → `digitalTwinNetworkPlatformContext()`.
- `knowledgeGraph.service.ts`: `listNodes` / `listEdges` /
  `semanticSearch` → `knowledgeGraphPlatformContext()`.

**FORCE-readiness consequence:** `data_catalogs`,
`data_products`, `digital_twin_assets`,
`knowledge_graph_nodes`, `digital_twin_networks` (admin
catalog paths) are now FORCE-flippable.

## 46. Module 50 — Tax / AML / Financial Crime read posture
(2026-08-12, this session)

Tax-rule catalog + checkout tax resolution are PLATFORM
surfaces (jurisdiction+type unique). AML list / by-id /
high-risk / statistics and compliance-check lists are AUTH
control-center consoles. Financial overview + event-bus
list/get/dashboard are ADMIN consoles. Geo location stays
unwrapped (countries/states/cities are platform-global).
`replayFinancialEvent` stays a writer. Controller
`listChecks` no longer constructs `new PrismaClient()`.

**Probe (`scripts/pg-evidence/tax-aml-read-probe.mjs`):**
```
owner tenant context reads its OWN tax rule + AML row + compliance check + financial event
NULL-GUC read sees NO tax/AML rows (guardrail)
platform context sees BOTH tenants' tax rules + AML rows + checks + events
FORCE: owner tenant context still reads its OWN tax rule + AML row + check + event
FORCE: platform context still sees BOTH tenants' tax rules + AML rows + checks + events
FORCE: tenant 2 cannot see tenant 1 tax/AML/check under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 5 tests):**
- `taxIntelligence.service.ts`: `listTaxRules` /
  `resolveCheckoutTax` / `aiTaxRecommendation` →
  `taxPlatformContext()`. Geo location stays unwrapped.
- `amlTransactionMonitoring.service.ts`: 4 reads →
  `amlPlatformContext()`.
- `financialCrime.service.ts`: `listComplianceChecks` →
  `financialCrimePlatformContext()`. Controller no longer
  constructs `new PrismaClient()`. `operations.listComplianceChecks`
  delegates.
- `financialOverview.service.ts`: `getFinancialOverview` →
  `financialOverviewPlatformContext()`.
- `financialEvents.service.ts`: `listFinancialEvents` /
  `getFinancialEvent` / `financialEventDashboard` →
  `financialEventsPlatformContext()`. Replay stays a writer.

**FORCE-readiness consequence:** `tax_rules`,
`aml_transaction_monitorings`, `compliance_checks`,
`financial_domain_events` (checkout + admin paths) are now
FORCE-flippable.

## 47. Module 51 — Announcements read posture (2026-08-12, this session)

Public catalog + homepage bar are CROSS-TENANT mall surfaces.
analytics is an AUTH by-id console. `getActiveBar` moved off
ambient `getServiceContext` (census 862 → 861) so FORCE does
not empty the homepage rail. `resolveAudience` stays a
dispatch helper.

**Probe (`scripts/pg-evidence/announcement-read-probe.mjs`):**
```
owner tenant context reads its OWN announcement + impression
NULL-GUC read sees NO announcement rows (guardrail)
platform context sees BOTH tenants' announcements + bar + impressions
FORCE: owner tenant context still reads its OWN announcement + impression
FORCE: platform context still sees BOTH tenants' announcements (public bar)
FORCE: tenant 2 cannot see tenant 1 announcement/impression under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 3 tests):**
- `announcement.service.ts`: `listAnnouncements` /
  `getActiveBar` / `analytics` →
  `announcementPlatformContext()`. `resolveAudience` stays
  unwrapped.

**FORCE-readiness consequence:** `announcements`,
`announcement_impressions` (public + analytics paths) are now
FORCE-flippable.

## 48. Module 52 — Legal / Compliance pages read posture
(2026-08-12, this session)

Public ToS / privacy / cookie pages are CROSS-TENANT mall
surfaces. Acceptance status needs the full active catalog.
My data-requests + GDPR export + consents / privacy-requests
are the USER's OWN data. Accessibility list/get are PUBLIC;
audits + commerceOS contracts are AUTH admin consoles.
Identity lists stay for user-profile.

**Probe (`scripts/pg-evidence/legal-read-probe.mjs`):**
```
owner tenant context reads its OWN legal doc + data request + consent + a11y row
NULL-GUC read sees NO legal/compliance rows (guardrail)
platform context sees BOTH tenants' legal docs + requests + consents + a11y rows
FORCE: owner tenant context still reads its OWN legal doc + data request + consent + a11y row
FORCE: platform context still sees BOTH tenants' legal docs + a11y rows (public pages)
FORCE: tenant 2 cannot see tenant 1 data-request/consent under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 4 tests):**
- `legal.service.ts`: 4 catalog/admin reads →
  `legalPlatformContext()`; my-requests + export →
  `legalUserContext(<user tenant>)`.
- `consentPrivacy.service.ts`: consents + privacy-requests →
  `consentUserContext(<user tenant>)`.
- `accessibilityCompliance.service.ts` /
  `accessibilityFramework.service.ts`: list/get + audits →
  platform contexts.
- `commerceOS.service.ts`: `listContracts` →
  `commerceOsLegalPlatformContext()`.

**FORCE-readiness consequence:** `legal_documents`,
`data_requests`, `consent_records`,
`accessibility_compliances` (public + user + admin paths)
are now FORCE-flippable.

## 49. Module 53 — Monetization read posture (2026-08-12, this session)

Featured placements + banner ads are PUBLIC mall surfaces
and the admin banner console. API-pricing list / by-id /
by-api-id are PUBLIC. `quoteFeaturedPlacement` only reads
`platform_settings` (platform-global) and stays unwrapped.

**Probe (`scripts/pg-evidence/monetization-read-probe.mjs`):**
```
owner tenant context reads its OWN featured placement + banner + api pricing
NULL-GUC read sees NO monetization rows (guardrail)
platform context sees BOTH tenants' featured + live bar + banners + api pricing
FORCE: owner tenant context still reads its OWN featured + banner + api pricing
FORCE: platform context still sees BOTH tenants' featured + banners + api pricing
FORCE: tenant 2 cannot see tenant 1 featured/banner under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 3 tests):**
- `monetization.service.ts`: `listFeatured` / `listBanners` →
  `monetizationPlatformContext()`. Quote stays unwrapped.
- `apiMonetization.service.ts`: list / by-id / by-api-id →
  `apiMonetizationPlatformContext()`.

**FORCE-readiness consequence:** `featured_placements`,
`banner_ads`, `api_monetizations` (public + admin paths)
are now FORCE-flippable.

## 50. Module 54 — User profile read posture (2026-08-12, this session)

`GET /users/profile` is the USER's OWN header-less profile.
`listUsers` / `getUserById` are ADMIN consoles. Digital
credentials + verifiable credentials are AUTH by-id catalogs
(identity id / holder userId is the credential). Provider
catalog is AUTH and not user-filtered. `listAttempts` splits
user vs admin. `commerceOS.listIdentities` is the leftover
AUTH unscoped catalog. Notification prefs stay get-or-CREATE;
2FA challenge stays auth-adjacent (module 12).

**Probe (`scripts/pg-evidence/userprofile-read-probe.mjs`):**
```
owner tenant context reads its OWN user + identity + credential + VC + attempt
NULL-GUC read sees NO user-profile rows (guardrail)
platform context sees BOTH tenants' users + identities + credentials + attempts + providers
FORCE: owner tenant context still reads its OWN user + identity + credential + VC + attempt
FORCE: platform context still sees BOTH tenants' users + identities + credentials + attempts
FORCE: tenant 2 cannot see tenant 1 user/identity under its own GUC
FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)
```

**Changes (pinned by 5 tests):**
- `user.service.ts`: `getUserProfile` →
  `userProfileUserContext(<user tenant>)` via
  `resolveUserProfileUserTenant()`; `listUsers` /
  `getUserById` → `userAdminPlatformContext()`.
- `digitalIdentity.service.ts`: `listCredentials` /
  `listVerifiableCredentials` →
  `digitalIdentityPlatformContext()`.
- `identityVerification.service.ts`: `listProviders` +
  unscoped `listAttempts` →
  `identityVerificationPlatformContext()`; user-scoped
  `listAttempts` → `identityVerificationUserContext`.
- `commerceOS.service.ts`: `listIdentities` →
  `commerceOsIdentityPlatformContext()` (distinct identity
  so module-46/48/52 pins stay put). Census stays 861.

**FORCE-readiness consequence:** `users`,
`digital_identities`, `digital_credentials`,
`verifiable_credentials`, `verification_attempts`,
`verification_providers` (own-profile + by-id + admin
paths) are now FORCE-flippable. This was the last
unfinished FORCE-RLS read-posture module.

