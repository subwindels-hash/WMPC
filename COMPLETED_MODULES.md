# WMPC P3 Unfinished Modules — Completed One By One

## Completed Modules (2026-08-11 session)

1. **Media / Files extensions** (P3)
   - Schema: ProductVideo, ProductDocument, Product360Image, Product3DModel, ProductArAsset, ProductAiAsset, ThemeAsset, Asset, AssetAssignment, ContentAsset
   - RLS: covered by batch migrations 09–34
   - Services: productMedia.service.ts, themeStudio.service.ts, contentIntelligence.service.ts, asset.service.ts, assetAssignment.service.ts
   - Tests: backend/tests/tenantIsolationMediaFiles.test.ts
   - Rollback: backend/scripts/rollback-media-files-rls.sql
   - Verify: updated tenant-rls-verify.sql (subsection 2j)

2. **Events / Community / Learning** (P3)
   - Schema: Event, EventTicket, TicketPurchase, EventWaitlist, Appointment, StreamSession, LearningPath, LearningProgress, LearningAnalytics, CommunityWebinar
   - RLS: covered by batch migrations 09–12
   - Services: event.service.ts, appointment.service.ts, streamSession.service.ts, learningPlatform.service.ts, communityPlatform.service.ts
   - Tests: backend/tests/tenantIsolationEventsCommunity.test.ts
   - Rollback: backend/scripts/rollback-events-community-rls.sql

3. **Escrow / Order Lifecycle extensions** (P3)
   - Schema: EscrowEvent
   - RLS: covered by batch migrations (escrow_events)
   - Services: escrow.service.ts
   - Tests: backend/tests/tenantIsolationEscrowLifecycle.test.ts
   - Rollback: backend/scripts/rollback-escrow-lifecycle-rls.sql

4. **Loyalty / Referrals / Credits** (P3)
   - Schema: LoyaltyAccount, LoyaltyTransaction, ProductBundle, BundleItem
   - RLS: covered by batch migrations
   - Services: loyalty.service.ts, bundle.service.ts
   - Tests: backend/tests/tenantIsolationLoyaltyBundle.test.ts
   - Rollback: backend/scripts/rollback-loyalty-credits-rls.sql

5. **Storefront / Customization** (P3)
   - Schema: Homepage, FeaturedPlacement, BannerAd, PageBlock, Theme, ThemePackage, ThemeTemplate
   - RLS: covered by batch migrations
   - Services: storefront.service.ts (no new creates needed; updates handled)

6. **Webhooks / Integrations + FINAL unbound models** (P3 — 2026-08-11 session, THIS SESSION)
   - Repaired `20260811050000_tenant_rls_batch_remaining`: the generated file targeted 624 lowercased Prisma MODEL names (e.g. `"affiliatelink"`) that matched **0** real `@@map` table names; rewritten to cover exactly the 9 real tenant-bound baseline tables never reached by the named-module or numbered-batch migrations:
     `bank_transfer_instructions`, `external_chargebacks`, `kill_switches`, `merchant_settlements`, `reconciliation_records`, `routing_decisions`, `settlement_holds`, `settlement_schedule_configs`, `webhook_inbound_events`
   - RLS: 9 final policies (GRANTs + ENABLE RLS + DROP IF EXISTS + CREATE POLICY with `app.tenant_id` GUC / `app_is_super_admin()` bypass / WITH CHECK) → **645 total `tenant_isolation` policies, 645/664 tables = 97.1% (100% of tenant-bound tables)**
   - Services stamped with `withTenantId`: externalGiftCardPayment (merchantSettlement, settlementHold ×2, settlementScheduleConfig, externalChargeback), featureManagement (killSwitch), paymentIntentEngine (routingDecision + reconciliationRecord), vendorSettlement (bankTransferInstruction); webhook_inbound_events were already stamped in windels.events.service + paymentIntentEngine
   - Backfill audit: `backend/scripts/tenant-rls-webhooks-integrations-finish-backfill-audit.sql`
   - Rollback: `backend/scripts/rollback-batch-remaining-rls.sql` (rewritten for the 9 real tables)
   - Verify: `tenant-rls-verify.sql` subsection 2k — Expect **645 rows**
   - Tests: `backend/tests/tenantIsolationWebhooksIntegrationsFinish.test.ts` + `tenantRlsMigrationIntegrity.test.ts` now enforces a **completeness invariant**: every schema table with `tenant_id` (645) must be covered by exactly one policy target across all migrations, with zero phantom (nonexistent-table) policy targets anywhere
   - Ancillary repairs this session: prior codemod syntax corruption across 39 service files fully fixed; 6 AI/admin services rewritten onto the real frozen schema; 31 DB-dependent test files gated behind `WMPC_RUN_DB_TESTS=1` (`tests/dbGate.ts`) so the suite is honest offline; vitest forks-pool worker heap raised to 3 GB (OOM crash fix)

7. **AuditLog ad-hoc writes — full tenant attribution** (P3 hardening — 2026-08-12, THIS SESSION)
   - Final **11 of 31** ad-hoc `prisma.auditLog.create` call sites stamped:
     - Request-scoped (ALS-active) → `withTenantId`: storefront.controller (`activate_homepage`, `update_homepage_config`), rbac.middleware (`unauthorized_access`), chat.service (`chat_message_hidden`), escrow.service (`escrow_unfreeze`), order.service (`update_order_status`), wallet.service (`wallet_freeze` + `wallet_unfreeze`)
     - Out-of-request (no ALS context) → explicit record-derived `tenant_id`: paymentGateway.service `stock_decrement_failed` (from settled payment transaction), escrowRelease.job `escrow_failed_delivery_trigger` (from escrow ledger row), notification.worker `notification_dispatch` (from recipient user row)
   - Census: **31/31 tenant-attributed**; regression pin in `tests/tenantIsolationBatchAuditLog.test.ts` re-runs the census on every build (fails on any un-attributed site + requires explicit stamps in jobs/queue/webhook paths)
   - Docs: STAMPS_BATCH.md census section rewritten

8. **FORCE-RLS adoption phase 1 — money path withTenantContext (16 writer functions)** (hardening — 2026-08-12, THIS SESSION)
   - `config/database.ts`: new `getServiceContext(identity)` (ALS request context, else platform context tagged with the calling subsystem for jobs/workers/webhooks)
   - Writers wrapped in GUC-scoped tenant transactions (shadowed `prisma` alias — bodies unchanged): escrow.service (holdInEscrow, releaseEscrow, refundEscrow, freezeEscrow, unfreezeEscrow), wallet.service (ensureWallet, fundWallet, withdrawFromWallet, payFromWallet, payServiceWithWallet, freezeWallet, unfreezeWallet), paymentGateway.service (initializePayment, verifyPayment, settleGatewayPaymentSuccess, settleSuccessfulPayment)
   - Semantics preserved: provider network calls hoisted OUTSIDE the tenant tx (initialize/verify/webhookVerify); inner `prisma.$transaction` converted to IIFEs on the scoped tx (8 sites); payout notify is now a real `onPostCommit` hook
   - Contracts: `tests/tenantIsolationTenantContextAdoption.test.ts` pins the 16 wrappers, zero `prisma.$transaction` in money services, hoisted-network invariant, post-commit notify, and the global burn-down (46 → 38 base `$transaction` sites)
   - Runbook: `docs/ops/force-rls-cutover-plan.md` (phases 2–6, per-domain checklist, FORCE flip guardrails + staging evidence requirements)
   - **Phase 2 (same epic, 2026-08-12)**: order/checkout core — 40 more writer functions adopted across order.service (recordPromotionUsage, createOrder, payOrderWithWallet, updateOrderStatus), cartRecovery (upsertActiveCart, markConverted), refund (requestRefund, approveRefund, rejectRefund + 3 internal helpers — nested escrow refund now composes in one tx), paymentIntentEngine (15 CRUD writers; create-paths thread `input.tenantId` via new `getServiceContext` overrides slot — ambient request context always wins), subscription (8), subscriptionCommerce (2), giftCardCheckout (3). Intentional exclusions pinned in tests: sweepAbandonedCarts (batch loop), scheduleRenewal (queue-only), *InTx helpers (caller-scoped), createPaymentIntentForOrder (pure delegator). 11 more base `$transaction` sites converted (burn-down 38 → **27**). Contract: `tenantIsolationTenantContextAdoption.test.ts` (16 tests total) — **extended to 35 tests in phases 3+**
   - **Phase 3 (same epic, 2026-08-12)**: product/catalog + vendor + logistics + commission — 57 writer functions adopted across 15 services (product create/update/delete/category/bulk, productApproval transitions, productBrand, productInventory getOrCreate/adjust, productMedia 6, productPricing 3, productSeo 2, productTag 5, vendorSettlement 15 incl. emitSettlementEvent + tenantId-override create-paths, vendorSla, vendorStore, vendorSuccess, deliveryFramework 7, logisticsNetwork 5, commission 4). `productInventory` ship/restock helpers take caller `tx` — stay caller-scoped (pinned). Base `$transaction` burn-down 27 → **25**. Adoption contract now 35 tests
   - **Phase 4 (same epic, 2026-08-12)**: REMAINDER SWEEP — **all remaining service writers adopted** (755 net functions across 191 files; total **870 wrappers in 212/246 files**; the other 34 are read-only/pure). Fixed the risky shapes by hand: 8 array-form `$transaction([...])` batches → sequential in-tx statements (animalMarketplace, forum, pageBuilder, platformFeatureControl ×4, storefront); 4 `return prisma.$transaction(` shapes; removed whatsApp per-function dynamic prisma rebinds (were bypassing the scoped tx); un-wrapped the auto-adopted `sweepAbandonedCarts` per documented batch-loop exclusion; caught and fixed a phase-4 double-wrap on `initializePayment` (marker-beyond-probe-window). Base `prisma.$transaction(` census in src/: **0** (pinned). Adoption contract: 35 tests incl. census invariants
   - **Phase 5a (same epic, 2026-08-12)**: NON-SERVICE LAYERS — **every remaining direct DB call outside `src/services` adopted or scoped: 27 wrappers across 9 files** (jobs 17, queue 5, middleware 1, controllers 4). Two context shapes, both new doctrine: out-of-request jobs/workers run cross-tenant discovery reads under `getServiceContext('<id>', { platformRole: 'SUPER_ADMIN' })` (NULL-tenant GUC would hide tenant rows post-FORCE) and per-row writes under `{ tenantId: <row.tenant_id> }`; request-scoped middleware/controllers use bare `getServiceContext('<id>')` (ambient X-Tenant-ID authority always wins). Files: escrowRelease.job (releaseEscrow nested under the escrow's tenant; freeze+event+audit now ONE per-row tx; nested `status_history` + both `escrowEvent` creates tenant-stamped for WITH CHECK), eventReminder.job (notify enqueue hoisted before the waitlist-flag tx), subscriptionRenewal.job (per-sub tenant scope incl. worker-callback tenant resolution), fraudScan.job (5 platform-scoped discovery reads — jobs/queue now hold ZERO unscoped DB calls), notification.worker (recipient-scoped prefs/user lookups platform-wide; notification + dispatch-audit writes under recipient tenant; email/SMS never in tx), rbac.middleware (unauthorized_access audit), security.controller (revokeDevice atomic check+delete in one tx), storefront.controller (2 homepage audits), animalMarketplace.controller (getMyEligibility — also **removed its per-request `new PrismaClient()`**; all 5 job/worker files lost their stray module clients). Remaining base-client reads are request-scoped middleware user/tenant lookups — phase-6-adjacent per the read posture (auth-critical FORCE flip guardrail added to the cutover plan). Base `prisma.$transaction(` census in src/: still **0** (pinned). Adoption contract extended: **53 tests** (census pins 27 spans/9 files + both context shapes + guardrails)

9. **Embedded-PostgreSQL staging evidence** (P3 hardening — 2026-08-12, THIS SESSION)
   - Stood up a **real PostgreSQL 17.10 server in-sandbox** (embedded-postgres npm binaries — sandbox has no Docker and apt/mirror egress is blocked)
   - **52/52 migrations applied on a FRESH empty database** via `backend/scripts/pg-evidence/apply-migrations.mjs` (faithful `prisma migrate deploy` equivalent: `_prisma_migrations` bookkeeping, per-migration transactions, sha256 checksums) — **fixed pre-existing migration drift**: `20260811012000_animal_livestock_commerce` re-added FKs the regenerated baseline already owns (`ADD CONSTRAINT` → DROP-before-CREATE, 3 sites; announcement/gift-card/promotion migrations were already idempotent)
   - `backend/scripts/tenant-rls-verify.sql` executes green: 13 result sets / 791 rows; census **645 ENABLE · 29 FORCE · 645 `tenant_isolation` policies · 665 public tables**
   - **17/17 two-tenant negative tests** (`backend/scripts/pg-evidence/two-tenant-negative-tests.mjs`): read isolation across core-commerce/money/chat domains, cross-tenant INSERT/UPDATE/DELETE denial, NULL-tenant write denial, no-GUC zero rows, SUPER_ADMIN bypass, FORCE owner-bypass closed, foundation-FORCE runtime flow, EXPLAIN tenant-index scan, backfill dry-run
   - Findings: (a) runtime-role membership semantics — app role needs `WITH INHERIT + WITH SET` membership in `wmpc_runtime`; policies then apply to owner sessions too; (b) `homepages` premium seed row is NULL-tenant — product decision required before its phase-6 FORCE flip
   - Transcript: `docs/ops/embedded-pg-evidence-2026-08-12.md`; verification runner `backend/scripts/pg-evidence/verify-rls.mjs`; offline client generation fixed for engine-less sandboxes (`scripts/generate-client.mjs` — no-op engine download shim; WASM-only generation)
   - Offline certification trio re-run green: baseline:check ✅ · tsc ✅ · eslint ✅ · **139 files / 1,450 tests / 0 failures** (31 DB-gated suites still need the Prisma native engine — binaries.prisma.sh egress blocked in sandbox; they run on hosted CI/staging)

10. **Homepages platform-global classification** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Verified a live storefront bug**: the `homepages` NULL-tenant seed row (premium marketplace homepage) is invisible to tenant-scoped RLS sessions — tenant-admin `activateHomepage`/`updateHomepageConfig` 404'd, and logged-in tenants (frontend sends `X-Tenant-ID`) got `null` from public `GET /storefront/homepage`; after the phase-6 FORCE flip it would vanish for everyone
   - **Decision**: `homepages` are platform-admin-managed marketplace templates (one active template platform-wide, public reads, platform seed row) — classified platform-global, not tenant-owned
   - **Implementation** (`storefront.service.ts`): new `homepagePlatformContext()` (explicit `SUPER_ADMIN` GUC context — constructed directly because the ambient request context always wins over `getServiceContext` overrides); all 4 homepage functions (`listHomepages`, `getActiveHomepage`, `activateHomepage`, `updateHomepageConfig`) run inside it; non-homepage storefront writers stay tenant-ambient (2 wrappers intact)
   - **Evidence**: negative-test suite extended **17/17 → 20/20** (tenant session sees 0 homepages; platform context resolves the seed row; platform read returns `WMPC Premium Marketplace`); module-10 pin block in `tenantIsolationTenantContextAdoption.test.ts` (4 platform wrappers, 0 tenant-ambient on the surface); adoption census re-pinned **870 → 868**
   - **`homepages` phase-6 FORCE-flip prerequisite CLEARED** (cutover plan + GAP_ANALYSIS + PRODUCTION_READINESS updated)

11. **Legacy backfill classification tooling** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Closed audit-file coverage drift**: docs claimed "batches 09–34" backfill audits shipped — only the 9 named-module files existed, and the 29 foundation tables had NO audit file at all. Generated `backend/scripts/tenant-rls-batch-backfill-audit.sql` (540 tables = 511 batch + ab_test/animal/announcement + 29 foundation), regenerable via `backfill-classify.mjs --emit-sql`; executes green on real PG (counts 540 tables)
   - **New tool** `backend/scripts/pg-evidence/backfill-classify.mjs`: SELECT-only classifier for a copy of production data — buckets NULL-tenant rows into PLATFORM_GLOBAL (19 + known seeds, leave NULL) / INHERITABLE (FK-derived probe to attributed parent) / DEFAULT_TENANT / MANUAL_QUEUE; `--check-files` verifies every RLS table appears in exactly one audit file (645, no dupes/phantoms)
   - **Regression pin**: `tests/tenantRlsBackfillAuditCoverage.test.ts` (3 tests) locks the audit-coverage invariant — the file-level counterpart of the migration-integrity invariant
   - **Fresh-DB report**: only `homepages` has a NULL-tenant row (platform seed, module-10 classification); execution + per-table owner sign-off on the staging production copy remains the open item

12. **Auth identity read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Two live bugs verified + fixed** (probe `scripts/pg-evidence/auth-read-probe.mjs`): (a) **header-less login broken for tenant users** — the ambient-context auth wrappers (module 8/phase 4) run as `wmpc_runtime` with a NULL tenant GUC, and the `tenant_isolation` policy hides all tenant-attributed rows, so any client without `X-Tenant-ID` (curl, mobile, API, "forgot my tenant") could never sign in as a tenant user; (b) **cross-tenant duplicate emails** — the register collision check only saw NULL-tenant rows under a NULL GUC
   - **Fix**: identity-resolution reads are PLATFORM-LEVEL — `login`, `loginWithTwoFactor`, `refreshTokens`, `requestPasswordReset`, `resetPassword`, `register` collision check, and the auth/rbac/windels.auth middleware user lookups now run under the explicit `authIdentityContext()` (SUPER_ADMIN GUC, constructed directly because the ambient request context always wins inside `getServiceContext`); session WRITES run under `authUserWriteContext(<user.tenant_id>)` (record-derived attribution, phase-5a doctrine) so WITH CHECK passes post-FORCE (NULL-tenant writes are denied under a NULL GUC)
   - **FORCE-readiness**: `users`, `refresh_tokens`, `password_reset_tokens`, `vendor_profiles` (own-profile reads) are now FORCE-flippable — cutover-plan phase-6 guardrail 6 satisfied
   - **Evidence**: `auth-read-probe.mjs` 9/9 (incl. FORCE + platform-role checks); 8 new test pins in `tenantIsolationTenantContextAdoption.test.ts` (66 tests; adoption census 868 → 863); no base-client auth-table reads remain in middleware (pinned)

13. **Storefront/catalog read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **The marketplace catalog is a cross-tenant mall** — the public feed / product detail / recommendation endpoints have always shown every tenant's ACTIVE products (owner-bypass base reads). Under a tenant or NULL GUC the `tenant_isolation` policy hides other tenants' rows, so post-FORCE those unscoped reads would return **zero rows** and the marketplace would silently empty
   - **Fix**: all 7 catalog read functions (`getStorefrontFeed`, `enrichWithFlashSales`, `getRecommendations`, `getFrequentlyBoughtTogether`, `getCustomersAlsoViewed`, `getPersonalizedRecommendations`, `getRecentlyViewed`) now run inside the explicit `catalogPlatformContext()` (SUPER_ADMIN GUC; constructed directly — the ambient request context always wins inside `getServiceContext`). Personalized/recently-viewed still filter by the caller's OWN userId inside the platform scope — no cross-tenant disclosure
   - **recordProductView write fix (live bug)**: the previous ambient wrapper stamped `tenant_id NULL`, and WITH CHECK denies NULL-tenant creates under a NULL GUC — header-less view tracking **silently dropped every event** (best-effort catch hid it). Now the product's tenant is resolved under the catalog context and the view is created under `catalogWriteContext(product.tenant_id)` (record-derived, phase-5a doctrine)
   - **Evidence**: `scripts/pg-evidence/storefront-read-probe.mjs` — **10/10 PASS incl. FORCE simulation on products/product_views/flash_sales/order_items** (catalog context sees the whole mall under FORCE; tenant context sees own rows; NULL-GUC zero rows; view create under the product's tenant passes WITH CHECK, wrong/NULL tenant denied). Idempotent across re-runs
   - **FORCE-readiness**: `products`, `product_views`, `flash_sales`, `order_items` (catalog read paths) now FORCE-flippable — evidence doc §9
   - Pins: 5 new tests in `tenantIsolationTenantContextAdoption.test.ts` (71 tests; adoption census 863 → 862 — recordProductView left the ambient wrapper)

14. **Search/geo read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Search is a cross-tenant marketplace surface** (mall semantics, like the catalog — module 13): results, autocomplete, and trending span every tenant's ACTIVE products/analytics; post-FORCE unscoped base reads would return zero rows and search would return empty
   - **Fix** (`search.service.ts`): `searchProducts`, `autocomplete`, `trendingSearches` run under the explicit `searchPlatformContext()` (SUPER_ADMIN GUC); `recentSearches` (user's OWN RLS-bound history) gained a tenant-ambient wrapper so post-FORCE the tenant GUC serves the right rows; `recordSearchHistory`/`clearSearchHistory` were already ambient
   - **`searchIntelligence.service.ts`**: `listSearchIndexes` (admin panel) runs under `searchIndexPlatformContext()`
   - **`location.service.ts`**: the 4 product-owned public reads (`getProductDisplayRules`, `getRegionPricing`, `effectivePrice`, `enrichWithRegionPricing`) run under `locationPlatformContext()`; geo reference tables (countries/states/cities) are platform-global and stay unwrapped
   - **Evidence**: `scripts/pg-evidence/search-read-probe.mjs` — **8/8 PASS incl. FORCE simulation** on products/analytics_events/product_region_pricing/search_history/search_indexes (platform context sees the whole mall; tenant context sees own rows; NULL-GUC zero rows; user history readable under own tenant, invisible under another). Idempotent
   - **FORCE-readiness**: search-domain tables (`search_history`, `search_indexes`, `analytics_events`, `product_region_pricing` paths) now FORCE-flippable — evidence doc §10
   - Pins: 5 new tests (module-14 block; adoption census 863 — recentSearches added an ambient wrapper; suite 1,476 tests)

15. **Food/vendor-storefront read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **The PUBLIC vendor menu page** (`GET /food/vendors/:vendorId/menu`, no auth) shows a vendor's food_menus/menu_categories/dishes — tenant-owned rows served without any tenant header; post-FORCE an unscoped base read would return zero rows and every vendor menu page would empty
   - **Fix** (`food.service.ts`): `getVendorMenu` runs under the explicit `foodPlatformContext()` (SUPER_ADMIN GUC); vendor-authenticated reads (`listMenus`, `listKitchenQueue`) gained tenant-ambient wrappers; `assertFoodVendor` + `vendorStore.assertVendor` identity lookups use `authIdentityContext()` (module 12 doctrine)
   - **Evidence**: `scripts/pg-evidence/food-read-probe.mjs` — **6/6 PASS incl. FORCE simulation** on food_menus/menu_categories/dishes/kitchen_orders (platform context serves the public menu; tenant contexts see own rows; NULL-GUC zero rows). Idempotent
   - **FORCE-readiness**: food tables now FORCE-flippable — evidence doc §11
   - Pins: 4 new tests (module-15 block; adoption census 865 — listMenus + listKitchenQueue added ambient wrappers; suite 1,480 tests)

16. **WINDELS M2M gateway read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **The gateway is service-to-service** (WINDELS machine JWT): no browser tenant header, and its reads span tenants (a user in tenant A querying a product/gift card in tenant B). Post-FORCE, unscoped base reads would return zero rows
   - **Fix**: `product.service.getProduct` (public product page + gateway) → `catalogPlatformContext()`; `paymentIntentEngine.listProviderAccounts` (payment-method catalog) → platform context; gateway `validateGiftCard` + `getGiftCardTransactionStatus` (codes are platform-issued, redeemed cross-tenant) → `gatewayPlatformContext()`; `getCustomerContext` identity read → `authIdentityContext()`
   - **Guard hardening** (`windels.auth.middleware.ts`): `windelsTenantUserGuard` now derives `req.tenantId` from the user's OWN `tenant_id` when WINDELS omits the tenant header — record-derived (module-12 doctrine), so user-owned gateway rows resolve correctly post-FORCE
   - **Evidence**: `scripts/pg-evidence/gateway-read-probe.mjs` — **7/7 PASS incl. FORCE simulation** on products/provider_accounts/gift_cards/gift_card_redemptions (platform context serves cross-tenant product/gift card; tenant context sees own rows; NULL-GUC zero rows; record-derived tenant resolves user rows)
   - **FORCE-readiness**: `provider_accounts`/`gift_cards`/`gift_card_redemptions` (gateway paths) now FORCE-flippable — evidence doc §12
   - Pins: 5 new tests + `readerAliases` support in the money-path alias census (2 read-wrappers beyond writer lists); gateway unit-test mock updated; suite 1,485 tests

17. **Analytics/admin-reporting read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Vendor dashboards are the vendor's OWN data**: `vendorDashboard`/`vendorProductPerformance` resolve the vendor/product row under identity/catalog contexts (module-12 doctrine) then run all reads under `vendorAnalyticsContext(<tenant_id>)` (record-derived) — a header-less API client resolves its data post-FORCE (NULL GUC would return zero rows)
   - **Admin surfaces are platform-wide**: `adminPlatformStats` + `listAnalyticsEvents` + `resolveVendorForEntity` → `analyticsPlatformContext()`; `adminReporting.service` (revenueTimeSeries/payoutSummary/taxSummary/getRetentionCohorts — 4) → `adminReportingPlatformContext()`; `biReporting.service` (listBiReports/listScheduledReports/executiveSummary — 3) → `biReportingPlatformContext()` (all SUPER_ADMIN GUC)
   - **Evidence**: `scripts/pg-evidence/analytics-read-probe.mjs` — **7/7 PASS incl. FORCE simulation** on orders/analytics_events/bi_reports/scheduled_reports (vendor tenant sees own rows; admin platform context spans all; NULL-GUC zero rows; cross-tenant denial). Idempotent
   - **FORCE-readiness**: `orders`/`analytics_events`/`bi_reports`/`scheduled_reports` (analytics paths) now FORCE-flippable — evidence doc §13
   - Pins: 4 new tests (module-17 block; suite 1,489 tests)

18. **Chat/notification read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Conversations/messages/inbox are USER-owned rows** (participant/user-scoped) served to header-less clients (socket.io, mobile, API). Post-FORCE a NULL-GUC read returns zero rows — chat and the notification inbox would silently empty
   - **Fix**: reads resolve the caller's OWN tenant (record-derived via `authIdentityContext`, module-12 doctrine) then run under `chatUserContext(<user.tenant_id>)` / `notificationUserContext(<user.tenant_id>)`; the participant/ownership checks inside each function still enforce access
   - **Scope**: `chat.service.ts` — `getStreamChat`, `listMessages`, `getConversationForUser`, `listMyConversations` (4 reads); `notification.service.ts` — `getMyNotifications` (inbox read; history delegates to it). Writes were already ambient-wrapped
   - **Evidence**: `scripts/pg-evidence/chat-read-probe.mjs` — **6/6 PASS incl. FORCE simulation** on conversations/conversation_participants/chat_messages/notifications (user tenant sees own conversation+messages+notifications; NULL-GUC zero rows; cross-tenant denial; participant check works). Idempotent
   - **FORCE-readiness**: `conversations`/`conversation_participants`/`chat_messages`/`notifications` (user read paths) now FORCE-flippable — evidence doc §14
   - Pins: 3 new tests (module-18 block; suite 1,492 tests)

19. **Shipment/logistics read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Public tracking is cross-tenant**: `trackByNumber` (tracking number is the credential) + `getShipment` (public by-id) + `validateShippingZone` (checkout seam reads product/vendor location rules across the mall) → `shipmentPlatformContext()` (SUPER_ADMIN GUC)
   - **User-owned reads are record-derived**: `getShipmentByOrder` (order's own tenant), `deliveryJobs` (driver's tenant), `vendorShipments` (vendor's tenant) → `shipmentUserContext(<tenant_id>)` via `resolveShipmentUserTenant()` (authIdentityContext, module-12 doctrine); ownership checks stay enforced inside
   - **Admin catalogs**: `deliveryFramework.listRepositories` + `listReferenceImplementations` → `deliveryFrameworkPlatformContext()`; `logisticsNetwork.listCouriers` → `logisticsPlatformContext()`
   - **Evidence**: `scripts/pg-evidence/shipment-read-probe.mjs` — **7/7 PASS incl. FORCE simulation** on shipments/shipment_status_history/product_shipping_locations/vendor_default_locations (platform context reads any tenant's shipment by tracking number/id; owner tenant reads own; NULL-GUC zero rows; cross-tenant denial). Idempotent
   - **FORCE-readiness**: shipment tables (public + user paths) now FORCE-flippable — evidence doc §15
   - Pins: 5 new tests + readerAliases census updates (deliveryFramework +2, logisticsNetwork +1); suite 1,497 tests

20. **Fraud/AML read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **The fraud engine is a PLATFORM-level control center**: alert lists, stats, trends, breakdowns, and at-risk users span ALL tenants (a fraud actor crosses tenants by definition), and scoring reads device fingerprints/alerts/vendor profiles across the whole marketplace — post-FORCE unscoped base reads return zero rows
   - **Fix**: 6 platform-wide read surfaces → `fraudPlatformContext()` (SUPER_ADMIN GUC): `calculateFraudScore` (signal gathering), `listFraudAlerts`, `getFraudStats`, `getFraudTrend`, `getFraudBreakdown`, `getAtRiskUsers`; writes (`evaluateAndAlert`, scans, `resolveFraudAlert`, `recordDeviceFingerprint`, `updateFraudRule`) were already ambient-wrapped
   - **Evidence**: `scripts/pg-evidence/fraud-read-probe.mjs` — **5/5 PASS incl. FORCE simulation** on fraud_alerts/fraud_rules/device_fingerprints (platform context sees alerts+fingerprints from both tenants; tenant context sees own; NULL-GUC zero rows). Idempotent
   - **FORCE-readiness**: `fraud_alerts`/`fraud_rules`/`device_fingerprints` now FORCE-flippable — evidence doc §16
   - Pins: 2 new tests (module-20 block; suite 1,499 tests)

21. **Events/community read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Event listing + detail are PUBLIC cross-tenant marketplace surfaces** (any tenant's published event must show) — post-FORCE unscoped base reads return zero rows and the events marketplace would empty
   - **Fix**: `listEvents`/`getEvent`/`adminListEvents` → `eventPlatformContext()` (SUPER_ADMIN GUC); user/vendor-owned reads (`myTickets`, `vendorEvents`) → `eventUserContext(<owner tenant>)` via `resolveEventUserTenant()` (authIdentityContext, module-12 doctrine)
   - **Streams**: `streamSession.listSessions` (public product-facing) → `streamPlatformContext()`; `playbackSummary` (user's own playback) → `streamUserContext(<user tenant>)`
   - **Evidence**: `scripts/pg-evidence/event-read-probe.mjs` — **7/7 PASS incl. FORCE simulation** on events/event_tickets/ticket_purchases/stream_sessions (platform context sees both tenants' published events; owner tenant reads own tickets; NULL-GUC zero rows; cross-tenant denial). Idempotent
   - **FORCE-readiness**: events tables now FORCE-flippable — evidence doc §17
   - Pins: 3 new tests (module-21 block; suite 1,502 tests)

22. **Subscription/billing read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Plan listing is a PUBLIC cross-tenant surface** (any tenant's active plans must show on the pricing page) — post-FORCE unscoped base reads return zero rows and the pricing page would empty
   - **Fix**: `listPlans` + `adminListSubscriptions` → `subscriptionPlatformContext()` (SUPER_ADMIN GUC); user-owned reads (`getMySubscription`, `listMyInvoices`) → `subscriptionUserContext(<owner tenant>)` via `resolveSubscriptionUserTenant()` (authIdentityContext, module-12 doctrine); `installment.listCustomerPlans` (customer's own) → `installmentUserContext(<customer tenant>)`
   - **Evidence**: `scripts/pg-evidence/subscription-read-probe.mjs` — **7/7 PASS incl. FORCE simulation** on subscription_plans/user_subscriptions/subscription_invoices (platform context sees both tenants' active plans; owner tenant reads own subscription; NULL-GUC zero rows; cross-tenant denial). Idempotent
   - **FORCE-readiness**: subscription tables now FORCE-flippable — evidence doc §18
   - Pins: 3 new tests + readerAliases census (+4 subscription); suite 1,505 tests

23. **Affiliate/commission read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Program listing/detail + link-by-code are PUBLIC cross-tenant surfaces** (affiliate marketplace; the code is the credential) — post-FORCE unscoped base reads return zero rows and the affiliate marketplace would empty
   - **Fix**: `getProgram`/`listPrograms`/`getLinkByCode` → `affiliatePlatformContext()` (SUPER_ADMIN GUC); `myLinks`/`myReferrals` → `affiliateUserContext(<owner tenant>)` via `resolveAffiliateUserTenant()` (authIdentityContext, module-12 doctrine); `commission.resolveCommissionRate` (checkout seam) + `adminListCommissions` + `listRules` → `commissionPlatformContext()`; `vendorCommissionSummary` → `commissionUserContext(<vendor tenant>)`
   - **Evidence**: `scripts/pg-evidence/affiliate-read-probe.mjs` — **7/7 PASS incl. FORCE simulation** on affiliate_programs/affiliate_links/affiliate_referrals/commission_records (platform context sees both tenants' programs + any link by code; owner tenant reads own links; NULL-GUC zero rows; cross-tenant denial). Idempotent
   - **FORCE-readiness**: affiliate/commission tables now FORCE-flippable — evidence doc §19
   - Pins: 3 new tests + readerAliases census (+4 commission); suite 1,508 tests

24. **Loyalty/bundles read posture** (P3 hardening — 2026-08-12)
   - **Loyalty accounts/transactions are the USER's OWN data** served to header-less clients (mobile, API) — post-FORCE a NULL-GUC read returns zero rows and the loyalty wallet would silently empty
   - **Fix**: `getAccount` + `listTransactions` → `loyaltyUserContext(<user tenant>)` via `resolveLoyaltyUserTenant()` (authIdentityContext, module-12 doctrine; getAccount moved off the ambient wrapper); `bundle.listBundles` (public product-facing storefront data across the mall) → `bundlePlatformContext()` (SUPER_ADMIN GUC)
   - **Evidence**: `scripts/pg-evidence/loyalty-read-probe.mjs` — **7/7 PASS incl. FORCE simulation** on loyalty_accounts/loyalty_transactions/product_bundles
   - Pins: 2 tests; adoption census 865 → 864; suite 1,510 tests

25. **Wallet / Escrow / Payments read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Wallet balance + ledger + payment-transaction history are the USER's OWN data** served to header-less clients (mobile, API) — post-FORCE a NULL-GUC read returns zero rows and the wallet UI / payment history would silently empty
   - **Admin wallet/escrow totals + payment-engine consoles are PLATFORM-wide** — several engine tables (`payment_intents`, `payment_attempts`, `geo_billing_rules`, `reconciliation_*`, `payment_disputes`, `webhook_inbound_events`) already carry **foundation FORCE**, so an unscoped base read returns zero rows TODAY (live empty-console bug)
   - **Fix**: `getWallet` / `reconcileWallet` / `getTransactionHistory` → `walletUserContext(<user tenant>)` via `resolveWalletUserTenant()` (authIdentityContext, module-12 doctrine; nested `ensureWallet` reuses the user-tenant tx); `getWalletStats` → `walletPlatformContext()`; `listEscrow` / `getEscrowStats` → `escrowPlatformContext()`; `myPaymentTransactions` → `paymentUserContext(<user tenant>)`; 8 payment-engine list consoles (`listIntents` / `listAttempts` / `listHealth` / `listGeoRules` / `listReconciliations` / `listReconciliationCases` / `listDisputes` / `listWebhookEvents`) → `paymentIntentPlatformContext()` (SUPER_ADMIN GUC). Writers stay ambient-wrapped (phase 1)
   - **Evidence**: `scripts/pg-evidence/wallet-read-probe.mjs` — wallets/wallet_ledger/escrow_ledger/payment_transactions/payment_intents (owner tenant reads own; platform context spans all; NULL-GUC zero rows; FORCE simulation; cross-tenant denial)
   - **FORCE-readiness**: `wallets` / `wallet_ledger` / `escrow_ledger` / `payment_transactions` (user + admin paths) now FORCE-flippable — foundation payment-engine tables already FORCE, now readable via the platform context
   - Pins: 6 new tests (module-25 block; readerAliases census: wallet +3, escrow +2, paymentGateway +1, paymentIntentEngine 1→9; suite +6)

26. **Orders / Checkout read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **getOrder is a by-id lookup** (order id + RBAC is the credential) — post-FORCE an unscoped read 404s every order page
   - **listOrders for CUSTOMER/VENDOR is the user's OWN data**; ADMIN/SUPER_ADMIN lists are platform-wide. listRefunds/listReturns follow the same split. cartRecoveryAnalytics is a platform-wide admin console
   - **Fix**: `getOrder` + `resolveOrderPromotionDiscount` → `orderPlatformContext()`; `listOrders` → platform for ADMIN/SUPER_ADMIN, `orderUserContext(<user tenant>)` for CUSTOMER/VENDOR; `listRefunds`/`listReturns` → user vs admin contexts; `cartRecoveryAnalytics` → `cartRecoveryPlatformContext()`. `sweepAbandonedCarts` stays unwrapped (documented batch-loop exclusion). Writers stay ambient-wrapped (phase 2)
   - **Evidence**: `scripts/pg-evidence/order-read-probe.mjs` — orders/refunds/return_requests/cart_sessions (owner tenant reads own; platform context spans all; NULL-GUC zero rows; FORCE simulation; cross-tenant denial)
   - **FORCE-readiness**: `orders` / `refunds` / `return_requests` / `cart_sessions` (user + admin paths) now FORCE-flippable
   - Pins: 6 new tests (module-26 block; readerAliases: order +3, refund +1, cartRecovery +1; suite 122)

27. **Gift Cards read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Templates + marketplace listings are PUBLIC cross-tenant mall surfaces** (any tenant's active card design must show) — post-FORCE an unscoped read empties the gift-card shop
   - **validateCheckoutGiftCard is a by-code lookup** (the code is the credential, redeemed across tenants). When nested inside `createOrder` it reuses the outer tenant tx (no new SET LOCAL) — same nesting doctrine as `resolveOrderPromotionDiscount` (module 26). `redeemCheckoutGiftCardInTx` stays caller-scoped
   - **Admin/merchant consoles are PLATFORM-wide**: batches/cards/corporate/analytics/providers/external orders/onboardings + payment sessions/settlements/schedule configs/chargebacks/attempts
   - **Fix**: 9 `giftCardPlatform` lists → `giftCardPlatformContext()`; `validateCheckoutGiftCard` → `giftCardCheckoutPlatformContext()`; 5 `externalGiftCardPayment` lists → `externalGiftCardPlatformContext()` (all SUPER_ADMIN GUC). WINDELS gateway `validateGiftCard`/`getGiftCardTransactionStatus` stay on `gatewayPlatformContext()` (module 16 — not duplicated). Writers stay ambient-wrapped (phases 2/4)
   - **Evidence**: `scripts/pg-evidence/giftcard-read-probe.mjs` — gift_cards/gift_card_templates/gift_card_listings/gift_card_redemptions/external_payment_sessions/merchant_settlements (owner tenant reads own; platform context spans all; NULL-GUC zero rows; FORCE simulation; cross-tenant denial)
   - **FORCE-readiness**: gift-card + external-payment tables (mall + admin + by-code paths) now FORCE-flippable
   - Pins: 5 new tests (module-27 block; readerAliases: giftCardCheckout +1; suite 127)

28. **Reviews / Ratings read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Product-review listing is a PUBLIC cross-tenant mall surface** (any tenant's PUBLISHED reviews must show on the product page) — post-FORCE an unscoped read empties every product's review rail
   - **listMyReviews is the USER's OWN data** served to header-less clients (mobile, API) — record-derived tenant via `authIdentityContext` (module-12 doctrine)
   - **Admin moderation listing is PLATFORM-wide**. App-store reviews + average rating are public product-facing data (by-id / by-user lookups use the ids as credentials)
   - **Fix**: `listProductReviews` + `adminListReviews` → `reviewPlatformContext()`; `listMyReviews` → `reviewUserContext(<user tenant>)` via `resolveReviewUserTenant()`; `listAppReviews` / `getAppReview` / `getAppReviewByUser` / `getAverageRating` → `appReviewPlatformContext()`. Writers stay ambient-wrapped (phase 4)
   - **Evidence**: `scripts/pg-evidence/review-read-probe.mjs` — reviews/review_helpful/app_reviews (owner tenant reads own; platform context spans all; NULL-GUC zero rows; FORCE simulation; cross-tenant denial)
   - **FORCE-readiness**: `reviews` / `review_helpful` / `app_reviews` (public + user + admin paths) now FORCE-flippable
   - Pins: 4 new tests (module-28 block; suite 131)

29. **Wishlist read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Wishlist items are the USER's OWN data** served to header-less clients (mobile, API) — post-FORCE a NULL-GUC read returns zero rows and the wishlist would silently empty
   - **Fix**: `getMyWishlist` + `isInWishlist` → `wishlistUserContext(<user tenant>)` via `resolveWishlistUserTenant()` (authIdentityContext, module-12 doctrine). Writers stay ambient-wrapped (phase 4)
   - **Evidence**: `scripts/pg-evidence/wishlist-read-probe.mjs` — wishlist_items (owner tenant reads own; NULL-GUC zero rows; FORCE simulation; cross-tenant denial)
   - **FORCE-readiness**: `wishlist_items` (user read paths) now FORCE-flippable
   - Pins: 2 new tests (module-29 block; suite 133)

30. **Nigerian Services read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Public catalog + quote page is a marketplace surface** (any tenant's enabled airtime/bills/eSIM services must show) — post-FORCE an unscoped read empties the services shop
   - **listMyOrders / order logs / eSIM ownership / resume-my-gateway are the USER's OWN data** (record-derived tenant). Admin usage + reconciliation dashboards are PLATFORM-wide. Webhook lookup by provider ref is by-credential
   - **Fix**: `listCatalog` / `getPurchaseQuote` / `resolveCatalog` / `applyProviderWebhookResult` / `serviceReconciliationDashboard` / `usageDashboard` → `nigerianServicePlatformContext()`; `listMyOrders` / `getOrderLogs` / `resumeMyGatewayService` / `ownedEsimOrder` → `nigerianServiceUserContext(<user tenant>)`. Nested `resolveCatalog` from purchase writers reuses the outer tenant tx. Writers stay ambient-wrapped (phase 4)
   - **Evidence**: `scripts/pg-evidence/nigerian-service-read-probe.mjs` — nigerian_service_catalog/orders/logs
   - **FORCE-readiness**: Nigerian-service tables (public + user + admin paths) now FORCE-flippable
   - Pins: 3 new tests (module-30 block; suite 136)

31. **Forum / Community discussions read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Categories / topics / posts are a PUBLIC marketplace surface** (any tenant's discussion must show on `GET /forum/*`) — post-FORCE an unscoped read empties the forum
   - **By-id ownership checks** (`assertTopicAuthor` / `assertPostAuthor`) use the topic/post id as the credential. Slug uniqueness (`uniqueTopicSlug`) spans the mall (`@@unique([category_id, slug])`); nested calls from `createTopic` reuse the outer tenant tx
   - **Paid-community member + post listings are public by-product-id** (`GET /community/:id/members` and `/posts` have no auth). `communityPlatform.service` has no discussion reads (writers-only, left unwrapped)
   - **Fix**: `listCategories` / `listTopics` / `getTopic` / `listPosts` / `uniqueTopicSlug` / `assertTopicAuthor` / `assertPostAuthor` → `forumPlatformContext()`; `listMembers` / `listPosts` → `communityMemberPlatformContext()`. Writers stay ambient-wrapped (phase 4)
   - **Evidence**: `scripts/pg-evidence/forum-read-probe.mjs` — forum_categories/topics/posts + community_members/posts
   - **FORCE-readiness**: forum + community-discussion tables (public + by-id paths) now FORCE-flippable
   - Pins: 3 new tests (module-31 block; suite 139)

32. **Blog / CMS / Page Builder read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Blog categories / published posts / by-slug detail are a PUBLIC marketplace surface** (`GET /blog/*` has no auth) — post-FORCE an unscoped or tenant-ambient read empties the blog
   - **`getPost` moved off the ambient `getServiceContext` wrapper** (it was phase-4 wrapped because it also increments views) onto `blogPlatformContext()` so header-less clients resolve any tenant's post. Census **864 → 863**
   - **Page builder** (`GET /pages`, `GET /pages/:slug`) and **CMS** (`GET /cms/landing-pages`, `GET /cms/faq`) are public CMS surfaces. Slug uniqueness (`uniqueSlug`) spans the mall; nested from `createPost` reuses the outer tenant tx
   - **Fix**: `listCategories` / `listPosts` / `getPost` / `uniqueSlug` → `blogPlatformContext()`; `listPages` / `getPage` → `pageBuilderPlatformContext()`; `listLandingPages` / `listFaq` → `cmsPlatformContext()`. Writers stay ambient-wrapped (phase 4)
   - **Evidence**: `scripts/pg-evidence/blog-read-probe.mjs` — blog_categories/posts, pages/page_blocks, landing_pages, faq_items
   - **FORCE-readiness**: blog + page-builder + CMS tables (public + by-slug paths) now FORCE-flippable
   - Pins: 4 new tests (module-32 block; suite 143)

33. **Coupons / Flash Sales / Promotions read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **`validateCouponForUser` is a by-code checkout seam** (code is the credential, redeemed across tenants). Nested from `createOrder` reuses the outer tenant tx. `listCoupons` splits vendor-owned (record-derived) vs admin platform
   - **Public flash-sale deals + promotion listing are mall surfaces**. `validateAndApply` is by-id (promotion id is the credential). Campaign listing + analytics are ADMIN consoles. `activateScheduledCampaigns` stays unwrapped (batch loop, same exclusion as `sweepAbandonedCarts`). `claimCouponUsage` / `claimFlashStock` stay caller-scoped
   - **Fix**: `validateCouponForUser` + admin `listCoupons` → `couponPlatformContext()`; vendor `listCoupons` → `couponUserContext(<vendor tenant>)`; `listFlashSales` → `flashSalePlatformContext()`; `listPromotions` / `validateAndApply` / `promotionAnalytics` / unique slug → `promotionPlatformContext()`; `listCampaigns` / `campaignAnalytics` → `campaignPlatformContext()`. Writers stay ambient-wrapped (phase 4)
   - **Evidence**: `scripts/pg-evidence/promo-read-probe.mjs` — coupons/coupon_usages, flash_sales, promotions, campaigns
   - **FORCE-readiness**: coupon + flash-sale + promotion + campaign tables (public + by-code + admin paths) now FORCE-flippable
   - Pins: 5 new tests (module-33 block; suite 148)

34. **Appointments / Bookings / Learning / Courses read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Vendor calendars + upcoming bookings + enrollments + course progress are the USER's OWN data** served to header-less clients — record-derived tenant via `authIdentityContext` (module-12 doctrine)
   - **Chapter listing is a PUBLIC by-product-id mall preview** (`GET /:productId/chapters` is unauth; content stripped unless `includeContent`). Nested `hasCourseAccess` from `enrollCourse` reuses the outer tenant tx
   - **Tutorials / skill assessments are a platform academy catalog** (AUTH but not user-filtered). Certification assessments + AI-assistant logs are PUBLIC by-id / list surfaces. `learningPlatform.service` is writers-only (left unwrapped)
   - **Fix**: `listVendorAppointments` / `upcomingForUser` → `appointmentUserContext(<user tenant>)`; `listChapters` → `coursePlatformContext()`; `hasCourseAccess` / `getEnrollment` → `courseUserContext(<user tenant>)`; `getProgress` → `courseProgressUserContext(<user tenant>)`; `listTutorials` / `listSkillAssessments` → `knowledgeLearningPlatformContext()`; `listAssessments` / `getAssessment` → `assessmentPlatformContext()`; `listAiLearningAssistants` / `getAiLearningAssistant` → `aiLearningAssistantPlatformContext()`. Writers stay ambient-wrapped (phase 4)
   - **Evidence**: `scripts/pg-evidence/learning-read-probe.mjs` — appointments / course_chapters / course_enrollments / tutorials / assessments / ai_learning_assistants
   - **FORCE-readiness**: appointment + course + academy + assessment tables (user + public + catalog paths) now FORCE-flippable
   - Pins: 6 new tests (module-34 block; suite 154)

35. **Digital Products / Creator read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Vendor digital catalog + buyer library are the USER's OWN data** served to header-less clients — record-derived tenant via `authIdentityContext` (module-12 doctrine)
   - **`verifyLicense` is a by-key lookup** (license key is the globally unique credential). Creator leaderboard is a PUBLIC mall ranking. `creatorStats` is the vendor's OWN digital revenue
   - **`grantAccessForOrder` stays unwrapped** (fulfillment writer from payment/order settlement; per-item `grantAccess` already ambient-wraps). `getOnboarding` is get-or-create (writer, already ambient)
   - **Fix**: `verifyLicense` → `digitalProductPlatformContext()`; `listMyDigitalProducts` / `myLibrary` → `digitalProductUserContext(<user tenant>)`; `creatorStats` → `creatorAnalyticsUserContext(<vendor tenant>)`; `creatorLeaderboard` → `creatorAnalyticsPlatformContext()`. Writers stay ambient-wrapped (phase 4)
   - **Evidence**: `scripts/pg-evidence/creator-read-probe.mjs` — digital_products / digital_access / license_keys
   - **FORCE-readiness**: digital-product + access + license-key tables (user + by-key + leaderboard paths) now FORCE-flippable
   - Pins: 4 new tests (module-35 block; suite 158)

36. **Show Love read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Received gifts are the USER's OWN inbox** served to header-less clients — record-derived tenant via `authIdentityContext` (module-12 doctrine)
   - **Product like counts + vendor follower counts are PUBLIC by-id mall counts** (any tenant's social proof must show on the product/vendor page)
   - **Fix**: `productLikeCount` / `vendorFollowerCount` → `showLovePlatformContext()`; `listLoveReceived` → `showLoveUserContext(<user tenant>)`. Writers stay ambient-wrapped (phase 4)
   - **Evidence**: `scripts/pg-evidence/showlove-read-probe.mjs` — product_likes / vendor_follows / show_love_payments
   - **FORCE-readiness**: like / follow / gift tables (public + user paths) now FORCE-flippable
   - Pins: 3 new tests (module-36 block; suite 161)

37. **Warehouse / Inventory read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Inventory history + low-stock + warehouses/stock/picks/transfers are the VENDOR's OWN fulfillment console** served to header-less clients — record-derived tenant via `authIdentityContext` (module-12 doctrine)
   - **`listBins` is a by-warehouse-id lookup** (warehouse id is the credential). `getOrCreateInventory` is get-or-CREATE (writer, already ambient). `decrementOrderStock` / `restockOrder` stay caller-scoped (InTx)
   - **Fix**: `inventoryHistory` / `listLowStock` → `inventoryUserContext(<vendor tenant>)`; `listWarehouses` / `listStock` / `listPickLists` / `listTransfers` → `warehouseUserContext(<vendor tenant>)`; `listBins` → `warehousePlatformContext()`. Writers stay ambient-wrapped (phases 3/4)
   - **Evidence**: `scripts/pg-evidence/inventory-read-probe.mjs` — product_inventory / product_inventory_transactions / warehouses / warehouse_items / pick_lists / warehouse_bins
   - **FORCE-readiness**: inventory + warehouse tables (vendor + by-id paths) now FORCE-flippable
   - Pins: 4 new tests (module-37 block; readerAliases productInventory +2; suite 165)

38. **Animal Marketplace read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Public listings / by-id detail / active policy / checkout seam are CROSS-TENANT mall surfaces** — post-FORCE an unscoped read empties the animal shop
   - **`animalAnalytics` is a platform-wide admin console**. `searchAnimalAssistant` only delegates to `listAnimalListings`. Nested `getActiveAnimalPolicy` from create/ensure/upsert writers reuses the outer tenant tx
   - **Fix**: `getActiveAnimalPolicy` / `listAnimalListings` / `getAnimalListing` / `assertAnimalCheckoutAllowed` / `animalAnalytics` → `animalPlatformContext()`. Writers stay ambient-wrapped (phase 4). Controller `getMyEligibility` stays the phase-5a get-or-CREATE
   - **Evidence**: `scripts/pg-evidence/animal-read-probe.mjs` — animal_products / animal_policies / animal_seller_eligibility
   - **FORCE-readiness**: animal listing + policy + eligibility tables (public + checkout + admin paths) now FORCE-flippable
   - Pins: 3 new tests (module-38 block; suite 168)

39. **App Store / Theme Studio read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **App catalog + by-id/slug + version list/by-id/by-key/latest are PUBLIC mall surfaces** — post-FORCE an unscoped read empties the extension store
   - **Theme packages + Theme parent listing are public catalogs**. `getBrandingFooterConfig` reads `platform_settings` (platform-global, no tenant_id) and stays unwrapped. `ecosystem.listApps` only delegates to `appStore.listApps`
   - **Fix**: `listApps` → `appStorePlatformContext()`; `listAppStoreApps` / `getAppStoreApp` / `getAppStoreAppBySlug` → `appStoreAppPlatformContext()`; `listAppStoreVersions` / `getAppStoreVersion` / `getAppStoreVersionByKey` / `getLatestVersion` → `appStoreVersionPlatformContext()`; `listPackages` → `themeStudioPlatformContext()`; `listThemes` → `ecosystemPlatformContext()`. Writers stay ambient-wrapped (phase 4)
   - **Evidence**: `scripts/pg-evidence/appstore-read-probe.mjs` — app_store_apps / app_store_versions / themes / theme_packages
   - **FORCE-readiness**: app-store + theme catalog tables (public + by-id/slug paths) now FORCE-flippable
   - Pins: 4 new tests (module-39 block; suite 172)

40. **Vendor Store / SLA / Success read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **SLA score + performance + health are the VENDOR's OWN console** served to header-less clients — record-derived tenant via `authIdentityContext` (module-12 doctrine)
   - **`getAverageVendorRevenue` is a marketplace-wide benchmark** (platform scope). Nested from `recordPerformance` reuses the outer tenant tx. `getVendorBenchmark` is an orchestrator (two separate wrapped txs). `getStoreSettings` / `getSlaConfig` stay get-or-CREATE writers
   - **Fix**: `getVendorSlaScore` → `vendorSlaUserContext(<vendor tenant>)`; `getVendorPerformance` / `getHealthScore` / `aiBusinessCoachSuggestion` → `vendorSuccessUserContext(<vendor tenant>)`; `getAverageVendorRevenue` → `vendorSuccessPlatformContext()`. Writers stay ambient-wrapped (phases 3/4)
   - **Evidence**: `scripts/pg-evidence/vendor-read-probe.mjs` — vendor_slas / vendor_performances / vendor_health_scores / vendor_store_settings
   - **FORCE-readiness**: vendor SLA + success + store-settings tables (vendor + marketplace-benchmark paths) now FORCE-flippable
   - Pins: 4 new tests (module-40 block; readerAliases vendorSla +1, vendorSuccess +3; suite 176)

41. **Media / Files read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Product-page media is a PUBLIC by-product-id mall gallery** (`GET /catalog/media/:productId` has no auth) — post-FORCE an unscoped read empties every product's media rail
   - **Asset register + assignments are PUBLIC read-only routes**. Content-intelligence DAM + transcode jobs + managed documents + EAM lists are AUTH but not user-filtered
   - **Fix**: `listMedia` → `productMediaPlatformContext()`; `listAssets` / `getAsset` → `assetPlatformContext()`; `listAssetAssignments` / `getAssetAssignment` / `getCurrentAssignment` → `assetAssignmentPlatformContext()`; `listContentAssets` / `listTags` / `listClassifications` / `listTranscodeJobs` → `contentIntelligencePlatformContext()`; `listDocuments` / `getDocument` → `documentManagementPlatformContext()`; `listAssets` / `listMaintenance` → `enterpriseAssetPlatformContext()`. Writers stay ambient-wrapped (phases 3/4)
   - **Evidence**: `scripts/pg-evidence/media-read-probe.mjs` — product_media / assets / asset_assignments / content_assets / managed_documents
   - **FORCE-readiness**: product-media + asset + DAM + document tables (public + by-id + AUTH-catalog paths) now FORCE-flippable
   - Pins: 4 new tests (module-41 block; readerAliases productMedia +1; suite 180)

42. **Livestream read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Public catalog + by-id detail are CROSS-TENANT mall surfaces** (`GET /livestreams`, `GET /livestreams/:id` have no auth) — post-FORCE an unscoped read empties the live shop
   - **vendorStreams is the VENDOR's OWN console** served to header-less clients — record-derived tenant via `authIdentityContext` (module-12 doctrine). Product stream sessions stay on the module-21 wrappers
   - **Fix**: `listStreams` / `getStream` → `livestreamPlatformContext()`; `vendorStreams` → `livestreamUserContext(<vendor tenant>)`. Writers stay ambient-wrapped (phase 4)
   - **Evidence**: `scripts/pg-evidence/livestream-read-probe.mjs` — live_streams / live_stream_products
   - **FORCE-readiness**: live_streams + live_stream_products (public + vendor paths) now FORCE-flippable
   - Pins: 3 new tests (module-42 block; suite 183)

43. **B2B read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Admin / unscoped account + PO + quote lists are PLATFORM consoles**. Owner/vendor-filtered lists are the USER's OWN data (record-derived via `authIdentityContext`)
   - **Public account list / by-id / by-reg-number and quote list / by-id / by-number / by-account / by-vendor / follow-up / expired are PUBLIC read-only routes**. Procurement supplier/tender/bid/contract lists were unscoped `new PrismaClient()` controller reads — moved onto service platform wrappers. `procurementDashboard` stays get-or-CREATE
   - **Fix**: `listB2BAccounts` / `listPurchaseOrders` / `listQuotes` split `b2bPlatformContext()` vs `b2bUserContext(<owner/vendor tenant>)`; `listTeams` → `b2bPlatformContext()`; account list/by-id/by-reg → `b2bAccountPlatformContext()`; `getB2BAccountsByOwner` → `b2bAccountUserContext(<owner tenant>)`; 7 quote reads → `b2bQuotePlatformContext()`; 4 procurement lists → `procurementPlatformContext()`. Writers stay ambient-wrapped (phase 4)
   - **Evidence**: `scripts/pg-evidence/b2b-read-probe.mjs` — b2b_accounts / purchase_orders / b2b_quotes
   - **FORCE-readiness**: B2B account + PO + quote tables (public + owner + admin paths) now FORCE-flippable
   - Pins: 4 new tests (module-43 block; suite 187)

44. **Omnichannel / POS edge read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Channel catalog + channel-order lists are AUTH admin consoles** (`GET /omnichannel/channels`, `GET /omnichannel/orders`). Channel names are globally unique, so the catalog spans tenants — post-FORCE an unscoped read empties every channel desk
   - **POS/edge device + offline-queue lists are AUTH admin consoles** (`GET /edge/devices`, `GET /edge/queue`) — not user-filtered. POS reuses omnichannel channels (no second POS core)
   - **Fix**: `listChannels` / `listChannelOrders` → `omnichannelPlatformContext()`; `listDevices` / `listQueue` → `edgeOfflinePlatformContext()`. Writers stay ambient-wrapped (phase 4)
   - **Evidence**: `scripts/pg-evidence/omnichannel-read-probe.mjs` — omnichannel_channels / channel_orders / edge_devices / offline_queues
   - **FORCE-readiness**: omnichannel + POS/edge tables (admin catalog paths) now FORCE-flippable
   - Pins: 3 new tests (module-44 block; suite 190)

45. **Image / Voice Search read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **`searchByImage` is a PUBLIC mall surface** (`POST /search/image`, optional auth) — post-FORCE an unscoped read empties visual search across every tenant's indexed products
   - **Voice STT has no Prisma** (`transcribeAudio`) — it feeds `searchProducts` (already module-14 platform-scoped)
   - **Fix**: `searchByImage` → `imageSearchPlatformContext()` (hash/sharp stays outside the tenant tx). Writers stay ambient-wrapped (phase 4)
   - **Evidence**: `scripts/pg-evidence/imagesearch-read-probe.mjs` — product_visual_index / products
   - **FORCE-readiness**: `product_visual_index` (public image-search path) now FORCE-flippable
   - Pins: 3 new tests (module-45 block; suite 193)

46. **Customer Care / AI Workforce / Support Tickets read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **CRM timeline + unified 360 view are the USER's OWN data** served to header-less clients — record-derived tenant via `authIdentityContext` (module-12 doctrine)
   - **Care-agent profiles / escalations / analytics / supervision + AI-OS departments/memories/tools + commerce-OS agent/task lists are AUTH admin consoles**. `listCareConversations` splits customer-owned vs admin. `getOrCreate360Profile` stays get-or-CREATE
   - **Fix**: `getTimeline` → `customer360UserContext(<user tenant>)`; `listSegments` → `crm360PlatformContext()`; `customer360` → `crm360UserContext(<user tenant>)`; `listProfiles` / `listEscalations` / `listAnalytics` / `listSupervisionEvents` → `customerCarePlatformContext()`; `listCareConversations` split; `listDepartments` / `listMemories` / `listTools` → `aiAgentOsPlatformContext()`; `listAgents` / `listTasks` → `commerceOsAgentPlatformContext()`. Writers stay ambient-wrapped (phase 4)
   - **Evidence**: `scripts/pg-evidence/customercare-read-probe.mjs` — support_tickets / customer_interactions / customer_care_conversations / customer_segments / ai_agent_departments
   - **FORCE-readiness**: support-ticket + CRM-interaction + care-conversation + segment + department tables (user + admin paths) now FORCE-flippable
   - Pins: 4 new tests (module-46 block; suite 197)

47. **WhatsApp Commerce read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **wa_id federation is PLATFORM identity resolution** (the number is the credential). Cart + order-by-number are the USER's OWN data. The WhatsApp omnichannel row is a globally unique channel catalog
   - **`secret_entries` is platform-global** (no tenant_id) — stays unwrapped. `getOrCreateContext` / `resolveOrCreateIdentity` stay get-or-CREATE. Shopping search/product/listOrders delegate to already-wrapped services
   - **Fix**: `getChannel` → `whatsAppConfigPlatformContext()`; `resolveUserForWaId` / `isVerifiedIdentity` → `whatsAppIdentityPlatformContext()`; `getCartForUser` → `whatsAppCartUserContext(<user tenant>)`; `findOrderByNumber` → `orderUserContext(<user tenant>)`
   - **Evidence**: `scripts/pg-evidence/whatsapp-read-probe.mjs` — identity_federations / cart_sessions / orders
   - **FORCE-readiness**: identity-federation + WhatsApp cart + order-by-number paths now FORCE-flippable
   - Pins: 4 new tests (module-47 block; suite 201)

48. **Workflow / Governance read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Workflow lists / runs / versions / audit logs are AUTH ADMIN+ consoles** (`GET /workflows`, `GET /workflows/runs`) — post-FORCE an unscoped read empties every automation desk
   - **Governance bodies / policies / SOPs / checklists / risks / radar, policy versions / approvals / enforcements / evidence, marketplace review cases, and command-center dashboards / alerts are AUTH admin consoles**. Policy + body names are globally unique, so catalogs span tenants. `seedExampleWorkflows` stays a seed writer. `upsertComplianceDashboard` stays get-or-CREATE. Identity / contract lists stay for later modules
   - **Fix**: `listWorkflows` / `listRuns` / `listVersions` / `auditLogs` → `workflowPlatformContext()`; `listBodies` / `listCharterMembers` → `governanceCharterPlatformContext()`; 6 repository lists → `governanceRepositoryPlatformContext()`; 4 policy lists → `policyManagementPlatformContext()`; `listReviewCases` → `marketplaceGovernancePlatformContext()`; `listDashboards` / `listAlerts` → `commerceOsCommandPlatformContext()`. Writers stay ambient-wrapped (phase 4)
   - **Evidence**: `scripts/pg-evidence/workflow-read-probe.mjs` — workflows / workflow_runs / governance_policies / governance_bodies / compliance_checklists
   - **FORCE-readiness**: workflow + governance-policy + body + checklist tables (admin catalog paths) now FORCE-flippable
   - Pins: 5 new tests (module-48 block; suite 206)

49. **Data Platform / Mesh / Content Intelligence read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Data catalog / quality / compliance reports, data products / contracts, twin assets / networks / replays, and knowledge-graph nodes / edges / semantic search are AUTH admin consoles** — post-FORCE an unscoped read empties every data desk. Catalog + data-product names are globally unique
   - **Content-intelligence DAM lists stay on module 41**. BI reports / scheduled reports / executive summary stay on module 17. Controller `qualityReports` / `complianceReports` no longer construct per-request `new PrismaClient()`
   - **Fix**: `listCatalog` / `listQualityReports` / `listComplianceReports` → `dataGovernancePlatformContext()`; `listDataProducts` / `listDataContracts` → `dataMeshPlatformContext()`; `listTwinAssets` → `digitalTwinPlatformContext()`; `listNetworks` / `listReplays` → `digitalTwinNetworkPlatformContext()`; `listNodes` / `listEdges` / `semanticSearch` → `knowledgeGraphPlatformContext()`. `semanticSearch` moved off ambient `getServiceContext` (census 863 → 862). Writers stay ambient-wrapped (phase 4)
   - **Evidence**: `scripts/pg-evidence/dataplatform-read-probe.mjs` — data_catalogs / data_products / digital_twin_assets / knowledge_graph_nodes / digital_twin_networks
   - **FORCE-readiness**: data-catalog + data-product + twin + knowledge-graph tables (admin catalog paths) now FORCE-flippable
   - Pins: 4 new tests (module-49 block; suite 210)

50. **Tax / AML / Financial Crime read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Tax-rule catalog + checkout tax resolution are PLATFORM surfaces** (jurisdiction+type is unique; checkout must see the catalog regardless of who created the rule). Nested `resolveCheckoutTax` from `createOrder` reuses the outer tenant tx
   - **AML list / by-id / high-risk / statistics and compliance-check lists are AUTH control-center consoles** (a crime actor crosses tenants). Financial overview + event-bus list/get/dashboard are ADMIN consoles. `resolveAddressTaxLocation` stays unwrapped (countries/states/cities are platform-global). `replayFinancialEvent` stays a writer. Controller `listChecks` no longer constructs per-request `new PrismaClient()`
   - **Fix**: `listTaxRules` / `resolveCheckoutTax` / `aiTaxRecommendation` → `taxPlatformContext()`; 4 AML reads → `amlPlatformContext()`; `listComplianceChecks` → `financialCrimePlatformContext()`; `getFinancialOverview` → `financialOverviewPlatformContext()`; `listFinancialEvents` / `getFinancialEvent` / `financialEventDashboard` → `financialEventsPlatformContext()`. `operations.listComplianceChecks` delegates. Writers stay ambient-wrapped (phase 4)
   - **Evidence**: `scripts/pg-evidence/tax-aml-read-probe.mjs` — tax_rules / aml_transaction_monitorings / compliance_checks / financial_domain_events
   - **FORCE-readiness**: tax-rule + AML + compliance-check + financial-event tables (checkout + admin paths) now FORCE-flippable
   - Pins: 5 new tests (module-50 block; suite 215)

51. **Announcements read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Public catalog + homepage bar are CROSS-TENANT mall surfaces** (`GET /announcements`, `GET /announcements/bar`, optional auth) — post-FORCE an unscoped read empties every announcement rail
   - **analytics is an AUTH by-id console** (announcement id is the credential). `getActiveBar` moved off ambient `getServiceContext` (it also activates/expires scheduled rows under SUPER_ADMIN). `resolveAudience` stays a dispatch helper
   - **Fix**: `listAnnouncements` / `getActiveBar` / `analytics` → `announcementPlatformContext()`. Census 862 → 861. Writers stay ambient-wrapped (phase 4)
   - **Evidence**: `scripts/pg-evidence/announcement-read-probe.mjs` — announcements / announcement_impressions
   - **FORCE-readiness**: announcements + announcement_impressions (public + analytics paths) now FORCE-flippable
   - Pins: 3 new tests (module-51 block; suite 218)

52. **Legal / Compliance pages read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Public ToS / privacy / cookie / vendor-agreement pages are CROSS-TENANT mall surfaces** (`GET /legal/documents`, `GET /legal/documents/:type`) — post-FORCE an unscoped read empties every legal page. type+version is globally unique
   - **Acceptance status needs the full active catalog** (platform). My data-requests + GDPR export + consents / privacy-requests are the USER's OWN data. Accessibility list/get are PUBLIC; audits + commerceOS contracts are AUTH admin consoles. Identity lists stay for user-profile
   - **Fix**: `listDocuments` / `getActiveDocument` / `getAcceptanceStatus` / `listAllDataRequests` → `legalPlatformContext()`; `listMyDataRequests` / `exportUserData` → `legalUserContext(<user tenant>)`; `listConsents` / `listPrivacyRequests` → `consentUserContext(<user tenant>)`; accessibility list/get → `accessibilityCompliancePlatformContext()`; `listAccessibilityAudits` → `accessibilityFrameworkPlatformContext()`; `listContracts` → `commerceOsLegalPlatformContext()`. Writers stay ambient-wrapped (phase 4)
   - **Evidence**: `scripts/pg-evidence/legal-read-probe.mjs` — legal_documents / data_requests / consent_records / accessibility_compliances
   - **FORCE-readiness**: legal-document + GDPR-request + consent + accessibility-compliance tables (public + user + admin paths) now FORCE-flippable
   - Pins: 4 new tests (module-52 block; suite 222)

53. **Monetization read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **Featured placements + banner ads are PUBLIC mall surfaces** (`GET /monetization/featured`, `GET /monetization/banners`) and the admin banner console — post-FORCE an unscoped read empties every homepage rail
   - **API-pricing list / by-id / by-api-id are PUBLIC**. `quoteFeaturedPlacement` only reads `platform_settings` (platform-global, no tenant_id) and stays unwrapped
   - **Fix**: `listFeatured` / `listBanners` → `monetizationPlatformContext()`; `listApiMonetizations` / `getApiMonetization` / `getApiMonetizationByApiId` → `apiMonetizationPlatformContext()`. Writers stay ambient-wrapped (phase 4)
   - **Evidence**: `scripts/pg-evidence/monetization-read-probe.mjs` — featured_placements / banner_ads / api_monetizations
   - **FORCE-readiness**: featured-placement + banner-ad + API-pricing tables (public + admin paths) now FORCE-flippable
   - Pins: 3 new tests (module-53 block; suite 225)

54. **User profile read posture** (P3 hardening — 2026-08-12, THIS SESSION)
   - **`GET /users/profile` is the USER's OWN header-less profile** — post-FORCE a NULL-GUC read 404s every logged-in account page. `listUsers` / `getUserById` are ADMIN consoles (span tenants)
   - **Digital credentials + verifiable credentials are AUTH by-id catalogs** (identity id / holder userId is the credential; any auth user can pass any userId). Provider catalog is AUTH and not user-filtered. `listAttempts` splits: `?userId=` → record-derived owner tenant; unscoped → admin platform
   - **`commerceOS.listIdentities` is the leftover AUTH unscoped catalog** (`GET /identities`, authenticate only; controller never passes userId). Notification prefs stay get-or-CREATE (module 18 / writers). `twoFactor.checkTwoFactorChallenge` stays auth-adjacent (module 12). `platform_settings` / vendor store settings stay on earlier modules
   - **Fix**: `getUserProfile` → `userProfileUserContext(<user tenant>)` via `resolveUserProfileUserTenant()`; `listUsers` / `getUserById` → `userAdminPlatformContext()`; `listCredentials` / `listVerifiableCredentials` → `digitalIdentityPlatformContext()`; `listProviders` + unscoped `listAttempts` → `identityVerificationPlatformContext()`; user-scoped `listAttempts` → `identityVerificationUserContext(<user tenant>)`; `listIdentities` → `commerceOsIdentityPlatformContext()`. Writers stay ambient-wrapped (phase 4). Census stays **861**
   - **Evidence**: `scripts/pg-evidence/userprofile-read-probe.mjs` — users / digital_identities / digital_credentials / verifiable_credentials / verification_attempts / verification_providers
   - **FORCE-readiness**: user + digital-identity + verification-attempt tables (own-profile + by-id + admin paths) now FORCE-flippable
   - Pins: 5 new tests (module-54 block; suite 230). **This is the last unfinished FORCE-RLS read-posture module.**

55. **GraphQL schema — STEP 201/222 engineering artifact** (2026-08-15, session 37)
   - **Deliverable**: `backend/docs/windels-platform.graphql` (621 KB SDL) — **700 model types · 73 enums · 676 Query fields · 872 Mutation fields**, mirroring the entire REST surface 1:1. Before this module the audit row read "🔴 No `.graphql` file anywhere. REST-only."
   - **Derivation** (nothing invented): `backend/scripts/generate-graphql.mjs` builds the type system from `prisma/schema.prisma` via the offline WASM `getDMMF` (same parser as the baseline generator), and the operation surface from `docs/windels-platform.openapi.yaml` (itself router-derived): every GET → Query field, every POST/PUT/PATCH/DELETE → Mutation field, named from `operationId`; path/query params become typed args; JSON bodies become `input: JSON`; untyped `x-schema-derived: false` responses return the `JSON` scalar with an explicit docstring marker — the untyped gap is preserved, never papered over
   - **Drift guards**: `graphql:check` (byte-stable `--check`), `tests/graphqlSchema.test.ts` (5 tests — `buildSchema` validity, model/enum coverage vs `schema.prisma`, operation-surface parity vs OpenAPI counts, arg typing spot-checks, regeneration lock), CI step added to `docs/ops/ci-workflow.yml`, release-gate criterion **#13** (gate now 13 criteria)
   - **Deps added**: `yaml` (generator), `graphql` (guard tests) — SBOM regenerated (+2 components, 2,515 total)
   - **Repo-health repair (prerequisite)**: commit `3c91558` ("Steps 271–280 placeholders") had **overwritten the 15,141-line Prisma schema with a 24-line routes file** (`@@ -1,15141 +1,24 @@`) and a 77-file placeholder batch had broken the build (157 typecheck errors: `rbac` imports that don't exist, 4 controllers referenced but never created, services using models that were never migrated). Restored `schema.prisma` from `2f82bf6`, regenerated the client (690 stale-client errors → 0), reverted the broken batch (57 backend + 17 frontend files), kept the 21 step-spec docs (`docs/part-xvi/`, `docs/part-xxi/`), re-verified: baseline:check ✅ · typecheck 0 ✅ · lint 0 ✅ · offline suite 2,080 passing / 176 gated-skipped ✅ · SBOM/diagrams checks ✅
   - **Certification stance**: unchanged — still NOT PRODUCTION CERTIFIED; this module closes the last in-sandbox-completable 🔴 engineering artifact except IaC + SDKs

56. **Infrastructure as Code — STEP 206/226** (2026-08-15, session 38)
   - **Deliverable**: `infra/` — closes the audit row "🔴 No Terraform, no Helm charts, no Kubernetes manifests, no Dockerfile. Only a 38-line docker-compose.yml."
   - **Dockerfiles** (`infra/docker/`): `backend.Dockerfile` — multi-stage Node 22 alpine, Prisma client generated **offline** (WASM generator — builds in egress-restricted CI), `npm prune --omit=dev`, non-root `USER wmpc`, HEALTHCHECK on `/health`; `frontend.Dockerfile` — Next.js `standalone` output (`output: 'standalone'` added to `next.config.mjs`, no dev impact); `.dockerignore` pair
   - **Terraform** (`infra/terraform/aws/`, 9 files, ≥1.6 / AWS 5.x): VPC + NAT + public/private subnets + security groups; RDS PostgreSQL 16 (encrypted, backups, deletion-protection in prod, SSM DATABASE_URL); ElastiCache Redis 7 (TLS + auth token, SSM REDIS_URL); ECS Fargate backend (1024/2048) + frontend (512/1024) behind an ALB (HTTP→HTTPS redirect, `/api|/health|/socket.io` → backend); SSM SecureString JWT secrets + ECS task IAM policy; CPU target-tracking autoscaling; outputs (ALB DNS etc.)
   - **Helm** (`infra/helm/wmpc/`): backend + frontend Deployments (non-root securityContext, probes, limits), `prisma migrate deploy` Job with `pre-install,pre-upgrade` hook (failed migration aborts the release), ClusterIP Services, Ingress (path routing), HPAs, ConfigMap + placeholder Secret (external-secrets note for prod)
   - **Drift guard**: `backend/scripts/validate-infra.mjs` (`infra:check`) — required-file presence, pure-YAML parse, Helm template strip-and-parse (whole-line expressions wiped, inline tokenised, multi-doc aware), Dockerfile hygiene (non-root/EXPOSE/HEALTHCHECK), Terraform brace/block checks; pinned by `tests/infrastructureAsCode.test.ts` (5 tests), CI step, release-gate #13 (extended)
   - **Honest note**: sandbox has no terraform/helm/docker binaries and no HashiCorp/Helm egress — structure is validated, execution (`terraform validate` / `helm template` / `docker build`) is operational evidence on a provisioned runner and remains on the release blockers list
   - **Verification**: backend typecheck 0 · lint 0 · offline suite 2,085 passing / 176 gated-skipped · baseline/openapi/events/graphql/diagrams/sbom/infra checks green

57. **SDKs — STEP 217/222** (2026-08-15, session 39)
   - **Deliverable**: `sdk/` — closes the audit row "🔴 No `sdk/` directory." Five zero-dependency clients, each exposing **1,548 operations** (one method per REST operation, named from `operationId`; path params → arguments; JSON request bodies → body arguments; untyped `x-schema-derived: false` shapes stay untyped — nothing invented)
   - **TypeScript** (`sdk/typescript`): fetch-based (Node ≥ 18), `WmpcClient` + `WmpcApiError` + `Wmpc` facade; **typechecked clean with `tsc --noEmit`** (pinned by guard test)
   - **Python** (`sdk/python`): stdlib urllib, `WmpcClient`/`WmpcApiError`, `pip install ./sdk/python`; **AST-parse verified** (pinned)
   - **PHP** (`sdk/php`): stream contexts, PSR-4 `Windels\Wmpc\`, `WmpcClient`/`WmpcApiException`
   - **Java** (`sdk/java`): JDK 17 `HttpURLConnection` (zero deps), `WmpcClient.of()` param maps, `WmpcApiException`; Maven `pom.xml`
   - **.NET** (`sdk/dotnet`): net8.0 `HttpClient` + `System.Text.Json` (zero NuGet deps), `WmpcClient.Request` + `WmpcApiException`; `WmpcSdk.csproj`
   - **Derivation**: `backend/scripts/generate-sdk.mjs` reads `docs/windels-platform.openapi.yaml` (itself router-derived) — deterministic, byte-stable output; per-language keyword/sanitization tables (Python/PHP/Java/C# keywords, C# PascalCase, collision dedupe)
   - **Auth/tenant**: every runtime attaches `Authorization: Bearer` + `X-Tenant-ID` when configured; RLS stays server-side
   - **Drift guards**: `sdk:check` (byte-stable incl. GENERATED.md with source sha256), `tests/platformSdk.test.ts` (6 tests: per-language operation parity vs OpenAPI count, TS typecheck, Python AST, brace/namespace sanity for toolchain-less languages, regeneration lock), CI step, release-gate #13 (extended: GraphQL + IaC + SDKs)
   - **Honest note**: TS typechecked + Python AST-verified in-sandbox; Java/PHP/.NET structurally verified (no toolchains); end-to-end integration against a live deployment is operational evidence — recorded, not claimed
   - **Verification**: backend typecheck 0 · lint 0 · offline suite 2,091 passing / 176 gated-skipped · all drift checks (baseline/openapi/events/graphql/diagrams/sbom/infra/sdk) green

58. **Documentation portal — STEP 212/233** (2026-08-15, session 40)
   - **Deliverable**: closes the audit row "🟡 25 root `.md` files + `documentation_volumes`/`documentation_pages` tables, but no built portal"
   - **Single-file portal** (`docs/portal/index.html`): every committed markdown doc rendered to HTML (marked, build-time), searchable sidebar, 8 sections / 73 documents / 11 artifacts; zero network, zero runtime deps; opens via `file://` or any static host
   - **Catalog** (`docs/portal/index.json`; internal only — the public Help Center is hand-authored in `frontend/src/lib/helpCenter.ts`): machine-readable — titles, sources, headings, excerpts, rendered HTML, stats, source hash
   - **Frontend** (`/docs`, `/docs/[slug]`): sectioned index + 73 SSG content pages (`generateStaticParams`); **typechecked and `next build`-verified** — 251 static pages, shared First Load 87.5 kB (budget 250)
   - **DB seed** (`backend/scripts/seed-documentation-portal.ts`, DB-gated): populates the 16-volume `documentation_volumes`/`documentation_pages` library (existing `/api/v1/documentation/*` API) from the catalog via `volumeForTopic` + section fallback; `--dry-run`
   - **Derivation**: `backend/scripts/generate-docs-portal.mjs` scans root `*.md` + `docs/**` + `backend/docs/**` + `sdk/**`; deterministic output (no timestamps); new devDep `marked` (deterministic renderer); SBOM regenerated
   - **Drift guards**: `docs-portal:check` (byte-stable over all 3 artifacts), `tests/documentationPortal.test.ts` (6 tests: embed integrity, root-doc coverage, entry completeness, frontend-copy equality + pages, seed presence, regen lock), CI step, release-gate #13 (extended: GraphQL + IaC + SDKs + portal)
   - **Honest note**: content is derived from committed docs — any doc edit without a rebuild fails `--check`; the DB seed is database-gated (staging); portal HTML verified structurally by tests
   - **Verification**: backend typecheck 0 · lint 0 · offline suite 2,097 passing / 176 gated-skipped · frontend typecheck + build green · all drift checks green

59. **Component-library package — STEP 211/227** (2026-08-15, session 41)
   - **Deliverable**: `packages/wmpc-ui` (`@wmpc/ui`) — closes the audit row "Component-library package ⬜ PENDING (pages still styled ad hoc)"
   - **13 zero-dependency React primitives**: Button, Card, Badge, Input, Select, Textarea, Spinner, Skeleton, Alert, Modal, Tabs, StatCard, EmptyState — styled **exclusively from `var(--wmpc-*)` design tokens** (inline styles; no Tailwind at runtime; light/dark aware via the token stylesheet). Typed (strict), JSDoc'd, own package.json + tsconfig + README + `cn()` util + lockfile (react dev deps so it typechecks standalone)
   - **Token system extended honestly**: status palettes `danger/success/warning/info` (11 steps each) added to `tailwind.config.ts`; semantic status vars (`--success/--danger/--warning/--info` RGB triples, light+dark) added to `globals.css`; `generate-tokens.mjs` emits `--wmpc-success/danger/warning/info` → tokens now 65 palette steps + 14 semantic vars (80 refs; `tokens:check` green, still fully derived)
   - **Frontend wiring**: tsconfig `@wmpc/ui` alias + package include (frontend `typecheck` covers the package), tailwind content scan, tokens + keyframes loaded via `globals.css` `@import` (Next global-CSS rule), **`/design-system` showcase page** — live demos, token table (semantic + palette swatches), catalog cards with token chips; **`next build`-verified: 252 static pages, shared First Load 87.5 kB** (budget 250)
   - **Catalog**: `frontend/scripts/generate-component-catalog.mjs` derives `frontend/src/lib/component-catalog.json` (component name, JSDoc description, props interface, token references) — `ui:check` byte-stable
   - **Drift guards**: `tests/designSystemPackage.test.ts` (6 tests) incl. the **token drift lock** (every `var(--wmpc-…)` used by the package must exist in the derived token stylesheet; every status family consumed) and package+app `tsc --noEmit`; CI steps (component-library `npm ci`, `tokens:check`, `ui:check`); release-gate #13 extended
   - **Honest note**: typechecked + statically built in the monorepo; not published to a registry (no credentials — operational evidence)
   - **Verification**: backend typecheck 0 · lint 0 · offline suite 2,103 passing / 176 gated-skipped · frontend typecheck + build (252 pages) green · all drift checks green

60. **Parts XVI & XXI proper implementation — Steps 191–200 / 271–280** (2026-08-15, session 42)
   - **Context**: the placeholder batch for these ranges was reverted in session 37 (models without migrations, routes without controllers, 157 typecheck errors). The spec text (21 step files in `docs/part-xvi/` + `docs/part-xxi/`) is now implemented properly per AUDIT → MAP → REUSE → EXTEND
   - **Coverage map** (`docs/part-xvi-xxi-coverage.md`): all 20 steps audited; **18 already implemented by existing modules** with evidence (search/recommendations; promotion/coupon/flashSale; loyalty; affiliate; vendor analytics; workflow automation; subscriptions; gift cards native + external marketplace; omnichannel/WhatsApp/Telegram; API platform (apiKey/apiGateway/apiLifecycle/apiMonetization); developer portal (appStore ×3 + apiKey); webhooks/events (event bus + AsyncAPI + catalog + HMAC); integration hub (integrationGateway/Connector + provider adapters); multi-tenant (685-table RLS); AI agents (aiAgentOs/revenueGuardian/commerceOS); global commerce (currencyRates/location/taxIntelligence/globalReadiness); fraud/AML (fraud.service + fraudScan + aml); BI (adminReporting/biReporting/analytics + Prometheus seam); certification & DR (certificationFramework + DR drills + sign-off matrix))
   - **Step 191 — AI Commerce Assistant** (genuine gap): `CommerceAssistantSession`/`CommerceAssistantMessage` models (tenant-bound, RLS); `commerceAssistant.service.ts` — `classifyIntent` (11 intents: order status/tracking/search/product question/cart/refund/recommend/compare/loyalty/greeting/fallback), `buildGroundedReply` — **grounded doctrine**: replies composed ONLY from verified data via injected provider (search/product/order/loyalty services); unknown data → explicit not-found, never fabricated; session CRUD + history + per-message feedback (1–5 + comment) + escalation to human; routes `/api/v1/ai-commerce-assistant/*`
   - **Step 192 — Advanced Product Discovery** (genuine gap): `SimilarProduct`/`FrequentlyPurchasedWith` models (tenant-bound, RLS, no Prisma-level relation — additive-safe); `productDiscovery.service.ts` — deterministic fallback ranking (same-category boost + Jaccard tag overlap; live order-item co-occurrence) + `recomputeDiscovery()` (ADMIN) rebuilding both tables from REAL order history with per-product tenant attribution; routes `/api/v1/products/:id/similar` + `/frequently-bought-with` (public) + `/api/v1/discovery/recompute` (ADMIN)
   - **Full RLS/tenant discipline**: additive migration `20260815100000_parts_xvi_xxi_commerce` (CREATE TABLE IF NOT EXISTS + FKs + indexes + `tenant_isolation` policies) · baseline regenerated (704 models / 6,803 cols, baseline:check green) · rollback + backfill-audit scripts · FORCE cutover regenerated (**685 tenant tables / 656 candidates**) · census re-pins: migration integrity 681→685, cutover script (652→656 candidates), backfill-audit coverage (new audit file), adoption census **942→946 spans / 224→225 files** (commerceAssistant's 4 getServiceContext wrappers; productDiscovery uses explicit discoveryPlatformContext)
   - **Tests**: `tests/partsXviXxiCommerce.test.ts` — 23 tests: intent classification (order-id capture), GROUNDED invariants (unknown order → no fabricated status; verified price/stock/points only; fallback offers escalation), tag-overlap scoring, rankSimilar determinism, cooccurrence counts. Full offline suite **2,111 passing / 0 failing**
   - **Derived artifacts regenerated**: OpenAPI **1,192 paths / 1,557 operations** · SDKs ×5 (1,557 ops) · GraphQL (704 models · 680 Query · 877 Mutation) · diagrams (704 models) · docs portal (74 docs) · SBOM check green
   - **Spec-gap registry**: `GAP_ANALYSIS.md` §7a rows for Parts XVI/XXI flip ⬛ → ✅ (spec provided 2026-08-15; implemented this session) — nothing was invented; owner-supplied requirements were implemented
   - **Verification**: backend typecheck 0 · lint 0 · all drift checks green

61. **Frontend wiring for Steps 191/192** (2026-08-15, session 43)
   - **AI Commerce Assistant UI** (`/ai-commerce-assistant`): `CommerceAssistantChat.tsx` — session sidebar (create/list/select), message thread with user/assistant/system bubbles, typing indicator, suggested-reply chips, 1–5 star per-message feedback, escalate-to-human; consumes `/api/v1/ai-commerce-assistant/*`
   - **Product Discovery rails**: `DiscoveryRail.tsx` on the product detail page — "Similar products" + "Frequently bought with" grids from `/api/v1/products/:id/similar` + `/frequently-bought-with` (pair ids resolved via `GET /products/:id`); best-effort, never blocks the page
   - **Verification**: frontend typecheck 0 · `next build` green — **254 static pages, shared First Load 87.5 kB** · backend suite 2,116 passing / 0 failing (frontend-wiring guards added to `tests/partsXviXxiCommerce.test.ts`, 13 tests)
   - **PR #30** opened (`arena/01a00751-shop` → `main`) covering sessions 37–43

62. **FORCE-RLS evidence run + SBOM signing pipeline** (2026-08-16, session 44)
   - **Evidence on real PostgreSQL 17.10** (embedded PG, port 55432): 77/77 migrations on fresh DBs (685 RLS tables · 685 policies); verify SQL census 831 rows; two-tenant negative tests **20/20**; new **`parts-xvi-xxi-rls-tests.mjs` 11/11 under FORCE** for the Step 191/192 tables; FORCE cutover applied (**685/685 FORCE**) and the **entire backend suite green: 222 files · 2,806 tests · 0 failures** on a clean suite DB (documented fixture-contamination convention — negative tests seed `roles(1,'VENDOR')`; the vitest fixtures use `roles(9002,'VENDOR') ON CONFLICT (id)`, so the two must not share a database). Transcript: `docs/ops/embedded-pg-evidence-2026-08-16.md`
   - **Classifier fix**: `flight_airlines`/`flight_routes` (deterministic Nigerian airline/route seeds from `20260815040000_ng_services_completion`) added to the platform-seed allowlists in `backfill-classify.mjs` + `two-tenant-negative-tests.mjs` — backfill dry-run green
   - **SBOM signing pipeline (STEP 209/231)**: `sign-sbom.mjs` (`sbom:sign` — RSA/EC/Ed25519 auto-detect, detached sig + sha256 + meta) + `verify-sbom-signature.mjs` (`sbom:verify` — digest anchor + signature, exit 1 on drift); key-gated CI step (skipped, never faked, without a key); `tests/platformSbomSigning.test.ts` (4 tests: sign → verify → byte-drift failure → cleanup with a throwaway key). **Org key ⬜ PENDING (external)** — committed artifact stays unsigned; pipeline round-trip-proven
   - **CI activation re-attempt**: `.github/workflows/ci.yml` push rejected again (`workflows` permission) — reverted; still externally blocked

63. **Journal / Blog articles — publishing workflow, editorial UI and SEO** (2026-10-21)
   - **Audit first**: the repo already had `BlogPost`/`BlogCategory` (DRAFT/PUBLISHED/ARCHIVED, SEO fields, featured, tags, views) plus public reads and an admin form. Nothing was duplicated — the existing CMS was extended.
   - **Publication model**: additive migration `backend/prisma/migrations/20261021120000_blog_articles/migration.sql` adds `published_at` (backfilled from `created_at` for existing PUBLISHED rows) + `(status, published_at)` index; baseline regenerated (736 models / 7,394 columns, `baseline:check` green). `PUBLISHED` + future timestamp = **scheduled** (derived, no new enum). Visibility is enforced by `isPubliclyVisible` / `visibilityFilter` in `backend/src/services/blog.service.ts` and applied to listing, detail, related rails, category counts and the sitemap.
   - **API**: public `GET /blog/posts` (`q`, `category`, `categoryId`, `page`, `limit`), `GET /blog/posts/:slug` (404 for drafts/scheduled), `GET /blog/categories` (published counts); admin `GET /blog/admin/posts` (`status=ALL|DRAFT|PUBLISHED|SCHEDULED|ARCHIVED`), `GET /blog/admin/posts/:slug` (preview), `POST /blog/posts`, `PUT /blog/posts/:slug`, `POST /blog/categories`, `POST /blog/admin/media` (cover upload via the shared storage/malware pipeline). Slug conflicts `409`, unsafe cover URLs `400`, authors restricted to ADMIN/SUPER_ADMIN.
   - **Public UI**: `/blog` keeps its heading/introduction byte-for-byte and gains a server-rendered **Latest Articles** section (featured card, responsive grid, debounced search over title/excerpt/body, category filters with counts, pagination, state-aware empty views, URL-synced filters). `/blog/<slug>` is rebuilt: allow-listed Markdown renderer (`frontend/src/lib/blog/articleContent.ts`, no `dangerouslySetInnerHTML`, `javascript:`/`data:` rejected), related articles, share sheet + network links, author/date/reading time, `not-found.tsx`.
   - **Editor**: `/dashboard/admin/blog` rewritten as a real CMS surface — drafts, preview, publish/unpublish/archive, scheduling, inline category creation, author selection, featured image upload, SEO overrides and status/search filters.
   - **SEO**: per-article title/description/canonical/OG/Twitter, `BlogPosting` + `BreadcrumbList` JSON-LD, `Blog` schema, published-only sitemap with real publication dates.
   - **Content**: `backend/prisma/blog-sample-content.mjs` seeds 4 categories and 8 articles (6 published, 1 draft, 1 scheduled) describing behaviour that exists in this repo — attributed to the seeded super-admin account, relative dates, no invented news/authors, tagged `sample-content` and labelled **Sample article** in the UI. Deterministic covers from `backend/scripts/generate-blog-covers.mjs`.
   - **Tests**: `backend/tests/blogArticles.test.ts` (29) · `frontend/tests/blog/articleContent.test.ts` (17) · `frontend/tests/blog/blogArticles.test.tsx` (20). Tenant-adoption census updated 7→9 scoped entries in `backend/tests/tenantIsolationTenantContextAdoption.test.ts` (justified in-line). Derived artifacts regenerated: OpenAPI 1,354 paths / 1,751 operations · GraphQL 736 models / 762 Query / 989 Mutation · SDKs ×5 · diagrams · docs portal · public API reference (source fingerprints re-reviewed).
   - **Docs**: `docs/blog-journal.md` (feature + limitations). Verification: backend typecheck 0 · lint 0 · frontend typecheck 0 · build green.

## Remaining (as of 2026-08-15, after session 35)

- **19 platform-global tables intentionally without tenant binding** (by design, super-admin only): `certificate_entries`, `cities`, `countries`, `currencies`, `currency_rules`, `encryption_keys`, `feature_flags`, `feature_rollouts`, `fx_rates`, `permissions`, `platform_features`, `platform_feature_audits`, `platform_feature_states`, `platform_settings`, `roles`, `rotation_policies`, `secret_entries`, `states`, `tenants`
- **FORCE RLS + full-suite verification — DONE at code level (session 35, 2026-08-15).** All FORCE-RLS read-posture modules (10–54) plus `withTenantContext` adoption (phases 1–4, 5a) were already in. Session 35 executed phase 5b+6 on real PostgreSQL 17.10 (654/654 tables FORCE), retrofitted the 31 DB-gated legacy suites with the tenant-aware test harness, fixed a cross-request transaction-bleed bug in `withTenantContext` (module-level `activeTx` → ALS-only), adopted the platform read context in 19 services whose list/get/search/stats reads still used the raw base client, and verified **the entire 2,537-test suite green under FORCE** (`docs/archive/SESSION_35_AUDIT.md`). Remaining is purely operational: provisioned-staging re-run with the real Prisma CLI; hosted CI activation (workflow ready at `docs/ops/ci-workflow.yml`; push to `.github/workflows/` needs the GitHub App reconnected with `workflows: write`); provider credentials; DR / observability drills.

## Certification Stance
NOT PRODUCTION CERTIFIED — all P3 modules + the full FORCE-RLS read-posture sequence (modules 10–54) are code-complete: **645/664 tables (97.1%) under RLS; every tenant-bound table covered**; **31/31 auditLog create sites tenant-attributed**; baseline:check + tsc + eslint + backend tests green. FORCE flips + provisioned-staging re-run still pending (sandbox has no Docker/PG).
