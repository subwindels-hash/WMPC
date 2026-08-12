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

## Remaining (as of 2026-08-11)
- **19 platform-global tables intentionally without tenant binding** (by design, super-admin only): `certificate_entries`, `cities`, `countries`, `currencies`, `currency_rules`, `encryption_keys`, `feature_flags`, `feature_rollouts`, `fx_rates`, `permissions`, `platform_features`, `platform_feature_audits`, `platform_feature_states`, `platform_settings`, `roles`, `rotation_policies`, `secret_entries`, `states`, `tenants`
- Cross-cutting hardening (not modules): FORCE RLS + per-service `withTenantContext` adoption; 11 un-stamped ad-hoc `prisma.auditLog.create` call sites; staging PostgreSQL two-tenant negative-test evidence; hosted CI (`workflows` permission).

## Certification Stance
NOT PRODUCTION CERTIFIED — both remaining P3 modules are now code-complete: **645/664 tables (97.1%) under RLS; every tenant-bound table covered**; baseline:check + tsc + eslint + 1,396 backend tests green. FORCE RLS deferred; staging PostgreSQL evidence still pending (sandbox has no Docker/PG).
