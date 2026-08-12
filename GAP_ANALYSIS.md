# WMPC Gap Analysis — 2026-08-11

> Snapshot: branch `arena/019fed99-shop` branched from `73d8459` (main).
> Previous session's `arena/019feab8-shop` (14 additive tenant migrations, 108 test files, 1136 tests, 228 RLS policies) was **not available remotely** due to GitHub App `workflows` permission rejection. The new sandbox started from `origin/main` only, so unpushed commits were lost. This document re-baselines from the actual workspace state and maps the remaining gaps.

## 1. Implementation Inventory (verified 2026-08-11)

| Metric | This workspace (after P3 finish, 2026-08-11) | Handoff claim (lost snapshot) |
|---|---|---|
| Prisma models | **664** | 653 |
| Prisma enums | **71** | 68 |
| Frozen baseline tables | **664** | 652 |
| Additive migrations | **40** (9 named modules `20260811000000`–`000008` + 26 numbered batches `09`–`34` + `20260811000009` ab_test + `20260811012000` animal + `20260811013500` announcement + `20260811050000` batch_remaining repaired + baseline regen) | 14 |
| Columns | **6,241** | 5,557 |
| Unique indexes | **335** | 330 |
| Regular indexes | **1,278** | 774 |
| Foreign keys | **276** | 387 |
| Tables with `tenant_id` / RLS | **645 / 664 (97.1%)** — 100% of tenant-bound tables; remaining 19 are intentionally platform-global | ~290 claimed |
| RLS policies | **645** distinct `tenant_isolation` policies (125 named-module + 520 numbered-batch + 9 final finish-module; the 13 `ab_test`/`animal`/`announcement` CREATE POLICY statements and 9 batch_remaining repairs overlap earlier targets — total `CREATE POLICY` statements 667, distinct tables 645) | 228 |
| Backend test files | **169** (138 run + 31 DB-gated via `tests/dbGate.ts`) | 108 |
| Backend tests | **1,396 passing + 522 gated-skipped, 0 failures** (incl. 19 tenantIsolation*/tenantRls* files / 196 tests) | 1,136 |
| Frontend pages | 162 (static) | 162 |
| Backend vuln | 0 | 0 |
| Frontend vuln | 0 | 0 |

Source validation:
```
npm --prefix backend run db:migrate:baseline:check  # ✅ CHECK PASSED (71 enums · 664 tables · 6,241 cols · 335 uniq · 1,278 idx · 276 FK)
npm --prefix backend test                             # ✅ 138 files passing | 31 DB-gated skipped · 1,396 tests · 0 errors
npx tsc --noEmit                                      # ✅ clean
npm --prefix backend run lint                         # ✅ clean
```

## 2. What Exists and Is Reused (MAP → VERIFY → REUSE)

- **Tenant registry**: `Tenant`, `TenantSubscription`, `TenantUsage`, `TenantBilling` — present in baseline, reused.
- **Financial domain tenant attribution**: 24 models already have nullable `tenant_id` (Revenue Guardian, Payment Intent Engine, Vendor Settlement). These are the 29 now under RLS.
- **Baseline DDL tooling**: `backend/src/utils/baselineDdl.ts` + `backend/scripts/generate-baseline-migration.ts` — authoritative, unchanged.
- **Commerce engine**: Unified Product Engine (12 product types on `Product` + extension tables), order/cart, escrow, wallet, payment gateways — all present but **not tenant-bound**.
- **Security & fintech**: 5 gateway adapters, escrow, fraud, 2FA — functional but not tenant-isolated.

## 3. What Is Missing — Tenant Isolation Gap (80.8% unbound)

### 3.1 Core Commerce (highest risk)
✅ **DONE (Session 35)**: `User`, `VendorProfile`, `Product`, `Order`, `OrderItem`, `Wallet`, `WalletLedger`, `EscrowLedger`, `DigitalAsset`, `ProductMedia` — tenant-scoped, RLS ENABLE'd (migration `20260811000001`).
Remaining unbound: `EscrowEvent`, `ServiceProduct`, `CourseProduct`, `BookingProduct`, `MembershipProduct`, `StreamProduct`, `CommunityProduct`, `ProductInventory`, `ProductBundle`, `BundleItem` — backfill per product decision.

### 3.2 Communication & Collaboration
✅ **DONE (Session 36)**: `Conversation`, `ConversationParticipant`, `ChatMessage`, `ChatAttachment`, `Notification`, `NotificationInbox` — tenant-scoped, RLS ENABLE'd (migration `20260811000002`).

### 3.3 Analytics / BI / Data
✅ **DONE (Session 37)**: `AnalyticsEvent`, `BiReport`, `ApiAnalytics`, `ProductAnalytics` — tenant-scoped, RLS ENABLE'd (migration `20260811000003`). Data-platform/mesh/BI-report/revenue-forecast scope handled in P2-7 (§3.9).

### 3.4 Media / Files
`DigitalAsset` ✅ / `ProductMedia` ✅ (core commerce). Remaining: `ProductVideo`, `ProductDocument`, `Product360Image`, `Product3DModel`, `ArAsset`, `Asset`, `AssetAssignment` — tenant binding pending.

### 3.5 Events / Community / Learning
`Event`, `EventTicket`, `TicketPurchase`, `Forum*`, `Community*`, `Course*`, `Appointment`, `StreamSession` — unbound.

### 3.6 Affiliate / Commission (vendor identity)
✅ **DONE (Session 38)**: `AffiliateProgram`, `AffiliateLink`, `AffiliateReferral`, `AffiliatePayout`, `CommissionRule`, `CommissionRecord` — tenant-scoped, RLS ENABLE'd (migration `20260811000004`). Service create paths stamped with `withTenantId` on both affiliate and commission services.

### 3.7 Subscription / Gift Card / Payments
✅ **DONE (Session 38)**: `SubscriptionPlan`, `UserSubscription`, `SubscriptionInvoice`, `PaymentTransaction`, `GiftCardTemplate`, `GiftCardBatch`, `GiftCard`, `GiftCardLifecycleEvent`, `GiftCardListing`, `GiftCardDistribution`, `GiftCardRedemption`, `CorporateGiftCardProgram`, `GiftCardSecurityCheck`, `AiGiftCardRecommendation`, `GiftCardAnalytics`, `GiftCardProvider`, `ExternalGiftCardOrder`, `GiftCardMerchantOnboarding` — tenant-scoped, RLS ENABLE'd (migration `20260811000005`). `withTenantId` stamped on subscription (createPlan, subscribe, plan change, renewal), gift-card platform (all create paths), payment gateway (initializePayment), payment execution (intent-sourced transaction create), and external gift-card payment (redemption + lifecycle) create paths.

### 3.8 Customer Care / AI Workforce
✅ **DONE (Session 40)**: `AiAgent`, `AiAgentTask`, `AiAgentSession`, `AiAgentMemory`, `AiAgentDepartment`, `AiAgentTool`, `AiAgentPromptVersion`, `AiAgentPermission`, `AiAgentMetric`, `AiAgentProfile`, `SupportTicket`, `ConversationReport`, `InvestigationCase`, `CustomerCareConversation`, `EscalationCase`, `CustomerCareAnalytics`, `AgentSupervisionEvent` — tenant-scoped, RLS ENABLE'd (migration `20260811000006_tenant_rls_customer_care_ai`). `withTenantId` stamped on all create paths across aiAgentOs, commerceOS, customer360 (supportTicket), customerCareWorkforce (care conv/analytics/escalation/profile/supervision), securityComm (conversationReport + investigationCase), revenueGuardian (aiAgent + permissions), and WhatsApp care bootstrap.

### 3.9 Data Platform / Governance / Mesh / Content Intelligence
✅ **DONE (Session 41)**: `DataCatalog`, `DataClassification`, `DataLineage`, `KnowledgeGraphNode`, `KnowledgeGraphEdge`, `KnowledgeGraphInsight`, `DigitalTwinAsset`, `DigitalTwinEvent`, `DigitalTwinMetric`, `DigitalTwinSimulation`, `DigitalTwinNetwork`, `DataProduct`, `DataContract`, `EnterpriseReport`, `RevenueForecast`, `ContentAsset`, `ContentTag`, `ContentClassification` (18 tables) — tenant-scoped, RLS ENABLE'd (migration `20260811000007_tenant_rls_data_platform_mesh_content`). `withTenantId` stamped on dataGovernance (dataCatalog + dataClassification; dataLineage has no service create yet), dataMesh (dataProduct + dataContract), digitalTwin (twin asset/event/metric/simulation), digitalTwinPlatform (digitalTwinNetwork; twinReplay out of scope), knowledgeGraph (node/edge/insight; semanticSearchIndex out of scope), contentIntelligence (contentAsset/contentTag/contentClassification; transcodeJob out of scope), and biReporting (revenueForecast upsert create-branch; enterpriseReport has no service-layer writer yet — future writers must adopt `withTenantId`). Backfill audit (joins via owner/asset_id/node inheritance; platform-catalog tables to default tenant) + verify (subsection 2h, expected policy count 108) + rollback scripts, 19 tests. ENABLE-not-FORCE (base client) — FORCE pending per-service `withTenantContext` adoption.

### 3.10 Workflow / Search Intelligence / Governance
✅ **DONE (Session 42)**: `Workflow`, `WorkflowRun`, `WorkflowVersion`, `WorkflowAuditLog`, `SearchHistory`, `SearchIndex`, `SearchSynonym`, `SearchSuggestion`, `SearchAnalytics`, `GovernancePolicy`, `ComplianceChecklist`, `PolicyVersion`, `PolicyApproval`, `PolicyEnforcement`, `GovernanceBody`, `ComplianceDashboard`, `AuditLog` (17 tables) — tenant-scoped, RLS ENABLE'd (migration `20260811000008_tenant_rls_workflow_search_governance`). `withTenantId` stamped on workflow.service (create/run/version/rollback audit paths), searchIntelligence (index/synonym/suggestion/analytics), search.service (searchHistory upsert create-branch), governanceCharter (governanceBody), governanceRepository (governancePolicy + complianceChecklist), policyManagement (policyVersion/approval/enforcement/complianceDashboard), and adminAudit centralized helper (auditLog). Out-of-scope siblings (charterMember, metadataSchema, sop, riskRegister, technologyRadar, evidenceItem, savedSearch) left untouched. Backfill audit + verify (subsection 2i, expected policy count 125) + rollback scripts, 19 tests. ENABLE-not-FORCE (base client) — FORCE pending per-service `withTenantContext` adoption.

### 3.11 RLS Coverage vs Handoff
- Current: **645 distinct `tenant_isolation` policies** covering **645/664 tables (97.1%)** — 125 named-module + 520 numbered-batch (26 × 20) + 9 finish-module; 100% of tables that carry `tenant_id` are covered.
- Handoff claimed 228 policies — **surpassed 2.8×**.
- The **19 uncovered tables are platform-global by design** (no `tenant_id` column): `certificate_entries`, `cities`, `countries`, `currencies`, `currency_rules`, `encryption_keys`, `feature_flags`, `feature_rollouts`, `fx_rates`, `permissions`, `platform_features`, `platform_feature_audits`, `platform_feature_states`, `platform_settings`, `roles`, `rotation_policies`, `secret_entries`, `states`, `tenants`. Super-admin / platform-scope only; RLS on them would break the registry itself.
- `tenantRlsMigrationIntegrity.test.ts` enforces the completeness invariant: every schema table with `tenant_id` (645) is covered by exactly one migration target, and **zero policy targets reference nonexistent tables** (regression lock for the batch_remaining repair).

### 3.12 Webhooks / Integrations + Final Unbound Models (finish module)
✅ **DONE (Session 43, 2026-08-11)**: Repaired `20260811050000_tenant_rls_batch_remaining` — the generator had emitted 624 policies aimed at lowercased Prisma MODEL names (`"affiliatelink"`-style) that match 0 real `@@map` table names; rewritten to the 9 genuinely-uncovered tenant-bound baseline tables: `bank_transfer_instructions`, `external_chargebacks`, `kill_switches`, `merchant_settlements`, `reconciliation_records`, `routing_decisions`, `settlement_holds`, `settlement_schedule_configs`, `webhook_inbound_events`. `withTenantId` stamped on externalGiftCardPayment (merchantSettlement/settlementHold×2/settlementScheduleConfig/externalChargeback), featureManagement (killSwitch), paymentIntentEngine (routingDecision/reconciliationRecord), vendorSettlement (bankTransferInstruction); webhook-inbound writers were already stamped. Backfill audit + rollback + verify subsection 2k ("Expect 645 rows") shipped; 19-file / 196-test tenant-isolation family green; `tenantIsolationWebhooksIntegrationsFinish.test.ts` pins the 9-table list + the 19 platform-global exceptions.

## 4. Shared Tenant / RLS Architecture — Status After This Session

| Component | Expected (handoff) | Actual before | Actual after |
|---|---|---|---|
| `backend/src/config/database.ts` | AsyncLocalStorage, shared tx, SET LOCAL ROLE, GUCs | **missing** | ✅ created (ALS, withTenantContext, post-commit hooks, sanitize) |
| `backend/src/middleware/tenant.middleware.ts` | X-Tenant-ID header, subdomain, inactive check | **missing** | ✅ created (header + slug fallback, 404/403, subdomain) |
| `backend/src/middleware/databaseContext.middleware.ts` | final wrapper, AsyncLocalStorage.run | **missing** | ✅ created (bridges req.tenant → ALS) |
| `backend/src/index.ts` wiring | tenant → databaseContext ordering | absent | ✅ wired before routes |
| Frontend `X-Tenant-ID` | header from `wmpc_tenant_id` | absent | ✅ `api.ts` interceptor + `tenantStorage.ts` + `useTenant.ts` |
| Frontend key | `wmpc_tenant_id` | absent | ✅ constant `TENANT_STORAGE_KEY` |
| RLS migration | additive, idempotent, rollback docs | absent | ✅ `20260811000000` through `20260811000008` (125 policies total) |
| Operational SQL | verify + rollback + two-tenant tests | absent | ✅ `backend/scripts/tenant-rls-verify.sql` (subsections 2b–2i) |

## 5. Remaining Modules — Prioritized Roadmap

**P0 — Data integrity & isolation (must precede any new feature)**
1. ✅ **Core Commerce Tenant Binding (DONE — 2026-08-12)** — `tenant_id` added to `User`/`VendorProfile`/`Product`/`Order`/`OrderItem`/`Wallet`/`WalletLedger`/`EscrowLedger`/`DigitalAsset`/`ProductMedia` in the Prisma schema, baseline regenerated (5434 cols), additive RLS migration `20260811000001_tenant_rls_core_commerce` applies ENABLE RLS + `tenant_isolation` policies (WITH CHECK) to all 10 tables, with `withTenantId` stamped on the primary create paths (auth, product, order+items, wallet, escrow, product media), backfill audit + verify + rollback scripts, and 19 tests. **NOTE:** RLS is ENABLE (not FORCE) because core services use the raw base Prisma client; FORCE + full `withTenantContext` service adoption is the documented remaining hardening step before prod.
2. ✅ **Chat / Notification / File Isolation (DONE — 2026-08-12)** — `tenant_id` added to `Conversation`/`ConversationParticipant`/`ChatMessage`/`ChatAttachment`/`Notification`/`NotificationInbox`, baseline regenerated (5440 cols), additive RLS migration `20260811000002_tenant_rls_communication` (ENABLE RLS + `tenant_isolation` WITH CHECK), `withTenantId` stamped on chat conversation/participant/message creates and notification-worker tenant attribution, backfill audit + verify + rollback scripts, 12 tests. ENABLE-not-FORCE (base client) — FORCE pending per-service `withTenantContext` adoption.

**P1 — Platform isolation parity**
3. ✅ **Analytics / BI Tenant Scoping (DONE — 2026-08-12)** — `tenant_id` added to `AnalyticsEvent`/`ProductAnalytics`/`BiReport`/`ApiAnalytics`, baseline regenerated (5444 cols), additive RLS migration `20260811000003_tenant_rls_analytics_bi` (ENABLE RLS + `tenant_isolation` WITH CHECK) for all 4 tables, `withTenantId` stamped on `analytics.trackEvent` and `biReporting.createBiReport` create paths (`product_analytics`/`api_analytics` have no service-layer writes yet — future writers must adopt `withTenantId`), backfill audit + verify (subsection 2d, expected policy count 49) + rollback scripts, 12 tests. ENABLE-not-FORCE (base client) — FORCE pending per-service `withTenantContext` adoption.
4. ✅ **Affiliate / Commission Tenant Binding (DONE — 2026-08-12)** — `tenant_id` added to `AffiliateProgram`/`AffiliateLink`/`AffiliateReferral`/`AffiliatePayout`/`CommissionRule`/`CommissionRecord`, baseline regenerated (5450 cols, +6 cols +6 indexes), additive RLS migration `20260811000004_tenant_rls_affiliate_commission` (ENABLE RLS + `tenant_isolation` WITH CHECK) for all 6 tables, `withTenantId` stamped on affiliate program/link/referral/payout creates and commission record/rule creates, backfill audit (joins via vendor/affiliate user tenant inheritance) + verify (subsection 2e) + rollback scripts, 14 tests. ENABLE-not-FORCE (base client) — FORCE pending per-service `withTenantContext` adoption.
5. ✅ **Subscription / Gift Card / Payments Tenant Binding (DONE — 2026-08-12)** — `tenant_id` added to `SubscriptionPlan`/`UserSubscription`/`SubscriptionInvoice`/`PaymentTransaction`/`GiftCardTemplate`/`GiftCardBatch`/`GiftCard`/`GiftCardLifecycleEvent`/`GiftCardListing`/`GiftCardDistribution`/`GiftCardRedemption`/`CorporateGiftCardProgram`/`GiftCardSecurityCheck`/`AiGiftCardRecommendation`/`GiftCardAnalytics`/`GiftCardProvider`/`ExternalGiftCardOrder`/`GiftCardMerchantOnboarding` (18 tables), baseline regenerated (5468 cols, +18 cols +18 indexes), additive RLS migration `20260811000005_tenant_rls_subscription_giftcard_payments` (ENABLE RLS + `tenant_isolation` WITH CHECK) for all 18 tables, `withTenantId` stamped on subscription (createPlan, subscribe, plan change, renewal), gift-card platform (all 16 create paths), payment gateway (initializePayment), payment execution (intent-sourced transaction create), and external gift-card payment (redemption + lifecycle) create paths. Backfill audit (joins via user_id / order_id / provider_id / batch_id inheritance; platform-catalog tables to default tenant), verify (subsection 2f, expected policy count 73), rollback scripts, 17 tests. ENABLE-not-FORCE (base client) — FORCE pending per-service `withTenantContext` adoption.

**P2 — Enterprise governance**
6. ✅ **Customer Care / AI Workforce Tenant Binding (DONE — 2026-08-12)** — `tenant_id` added to `AiAgent`/`AiAgentTask`/`AiAgentSession`/`AiAgentMemory`/`AiAgentDepartment`/`AiAgentTool`/`AiAgentPromptVersion`/`AiAgentPermission`/`AiAgentMetric`/`AiAgentProfile`/`SupportTicket`/`ConversationReport`/`InvestigationCase`/`CustomerCareConversation`/`EscalationCase`/`CustomerCareAnalytics`/`AgentSupervisionEvent` (17 tables), baseline regenerated (5485 cols, +17 cols +17 indexes), additive RLS migration `20260811000006_tenant_rls_customer_care_ai` (ENABLE RLS + `tenant_isolation` WITH CHECK), `withTenantId` stamped on aiAgentOs (dept/memory/tool/session/prompt/permission/metric/agent), commerceOS (agent/task), customer360 (supportTicket), customerCareWorkforce (profile/care conv/escalation/analytics/supervision), securityComm (conversationReport + investigationCase), revenueGuardian (aiAgent + permissions), and WhatsApp care bootstrap (customerCareConversation). Backfill audit + verify (subsection 2g, expected policy count 90) + rollback scripts, 19 tests. Full backend vitest 105 files / 1176 tests passing; tsc clean. ENABLE-not-FORCE (base client) — FORCE pending per-service `withTenantContext` adoption.
7. ✅ **Data Platform / Mesh / Content Intelligence Tenant Binding (DONE — 2026-08-12)** — `tenant_id` added to `DataCatalog`/`DataClassification`/`DataLineage`/`KnowledgeGraphNode`/`KnowledgeGraphEdge`/`KnowledgeGraphInsight`/`DigitalTwinAsset`/`DigitalTwinEvent`/`DigitalTwinMetric`/`DigitalTwinSimulation`/`DigitalTwinNetwork`/`DataProduct`/`DataContract`/`EnterpriseReport`/`RevenueForecast`/`ContentAsset`/`ContentTag`/`ContentClassification` (18 tables), baseline regenerated (5503 cols, +18 cols +18 indexes), additive RLS migration `20260811000007_tenant_rls_data_platform_mesh_content` (ENABLE RLS + `tenant_isolation` WITH CHECK), `withTenantId` stamped on dataGovernance (dataCatalog, dataClassification), dataMesh (dataProduct, dataContract), digitalTwin (asset/event/metric/simulation), digitalTwinPlatform (network), knowledgeGraph (node/edge/insight), contentIntelligence (asset/tag/classification), and biReporting (revenueForecast upsert create branch). Backfill audit (joins via owner/asset_id/node parent inheritance; enterprise reports + knowledge graph + digital twin network + data products default tenant per product decision) + verify (subsection 2h, expected policy count 108) + rollback scripts, 19 tests. Full backend vitest 106 files / 1195 tests passing; tsc clean. ENABLE-not-FORCE (base client) — FORCE pending per-service `withTenantContext` adoption.
8. ✅ **Workflow / Search Intelligence / Governance Tenant Binding (DONE — 2026-08-12)** — `tenant_id` added to `Workflow`/`WorkflowRun`/`WorkflowVersion`/`WorkflowAuditLog`/`SearchHistory`/`SearchIndex`/`SearchSynonym`/`SearchSuggestion`/`SearchAnalytics`/`GovernancePolicy`/`ComplianceChecklist`/`PolicyVersion`/`PolicyApproval`/`PolicyEnforcement`/`GovernanceBody`/`ComplianceDashboard`/`AuditLog` (17 tables), baseline regenerated (5520 cols, +17 cols +17 indexes), additive RLS migration `20260811000008_tenant_rls_workflow_search_governance` (ENABLE RLS + `tenant_isolation` WITH CHECK), `withTenantId` stamped on workflow.service (workflow/version/run/audit-log across create/trigger/version/rollback paths), searchIntelligence.service (index/synonym/suggestion/analytics), search.service (searchHistory upsert create-branch), governanceCharter.service (governanceBody), governanceRepository.service (governancePolicy + complianceChecklist), policyManagement.service (policyVersion/approval/enforcement/complianceDashboard), and adminAudit centralized helper (auditLog). Out-of-scope siblings (charterMember, metadataSchema, sop, riskRegister, technologyRadar, evidenceItem, savedSearch) intentionally left untouched per module boundary. Backfill audit (joins via created_by/user_id/workflow_id/policy_id parent inheritance; platform-catalog synonym/suggestion/body/checklist tables default tenant per product decision) + verify (subsection 2i, expected policy count 125) + rollback scripts, 19 tests. Full backend vitest 107 files / 1214 tests passing; tsc clean. ENABLE-not-FORCE (base client) — FORCE pending per-service `withTenantContext` adoption.

9. ✅ **Webhooks / Integrations + Final Unbound Models (DONE — 2026-08-11)** — see §3.12. Repaired `batch_remaining` (9 real tables), stamped 8 service create paths, completeness invariant now locked by tests. **All P3 module lists in this document are complete.**

**P3 — Long-tail domains: COMPLETE.** All originally-listed long-tail domains are done: media/files extensions ✅, events/community/learning ✅, escrow/order-lifecycle extensions ✅, loyalty/referrals/credits ✅, storefront/customization ✅, webhooks/integrations ✅, remaining unbound models ✅ (645/664 = 97.1% coverage; 19 platform-global tables intentionally unbound). What remains is cross-cutting hardening, not new modules: FORCE RLS + `withTenantContext` adoption (**phases 1–4 + 5a done 2026-08-12** — ALL service writers (870 wrappers / 212 files) AND all non-service DB calls (27 wrappers / 9 files: jobs, queue, middleware, controllers — discovery reads platform-scoped, per-row writes tenant-scoped; jobs/queue hold zero unscoped DB calls); zero base `$transaction` left in src/; phases 5b–6 **semantics evidenced in-sandbox on real PG 17.10 (2026-08-12)** — rollout + flips still on the provisioned staging instance per `docs/ops/force-rls-cutover-plan.md` + `docs/ops/embedded-pg-evidence-2026-08-12.md`), staging PostgreSQL evidence (**in-sandbox produced 2026-08-12: 52/52 migrations on fresh DB incl. a fixed migration-drift bug, verify SQL green, 17/17 negative tests**; provisioned-staging re-run pending), hosted CI activation (`docs/ops/ci-workflow.yml` ready; push still blocked on GitHub App `workflows` permission). (Audit-log attribution hardening completed 2026-08-12: all 31 ad-hoc `auditLog.create` sites tenant-stamped, census-regression pinned.)

Each module requires: schema additive migration (nullable `tenant_id` + index), backfill audit (classify legacy nulls), RLS policy, service `withTenantId` + `withTenantContext`, API tenant param, frontend tenant selector integration, tests, docs.

## 6. Risks & Blockers

- **Legacy backfill classification (tooling COMPLETE 2026-08-12 — module 11; execution pending on the production copy)**: all 645 covered tables' existing rows have no tenant attribution — requires product decision (default tenant vs manual queue vs "orphan" holding tenant). **Audit-file coverage gap closed**: docs claimed "batches 09–34" backfill audits shipped, but only the 9 named-module files existed — generated `backend/scripts/tenant-rls-batch-backfill-audit.sql` (540 tables = 511 batch + ab/animal/announcement + **29 foundation tables that never had an audit file**), regenerable via `scripts/pg-evidence/backfill-classify.mjs --emit-sql`; coverage invariant (every RLS table in exactly one audit file, no dupes/phantoms) pinned by `tests/tenantRlsBackfillAuditCoverage.test.ts` (3 tests) and `--check-files`. **Classification tool**: `backfill-classify.mjs` (SELECT-only, safe on a production copy) buckets NULL-tenant rows into PLATFORM_GLOBAL (19 tables + known seeds — leave NULL), INHERITABLE (FK-derived probe to the attributed parent), DEFAULT_TENANT, MANUAL_QUEUE, and prints the per-table probe SQL. Fresh-DB report: only `homepages` has a NULL row (platform seed, resolved module 10). Execution + per-table owner sign-off on the staging copy remains the open item.
- **`homepages` NULL-tenant seed row (RESOLVED 2026-08-12 — module 10)**: the seed migration inserts the premium marketplace homepage with `tenant_id = NULL`. Verified live as a REAL bug (tenant-scoped sessions read 0 homepages → tenant-admin `activateHomepage` 404'd and logged-in tenants got a null public homepage). Classification decision: `homepages` are **platform-admin-managed marketplace templates**; all four storefront homepage functions (public reads `listHomepages`/`getActiveHomepage` + ADMIN+ writes `activateHomepage`/`updateHomepageConfig`) now run under an explicit `homepagePlatformContext()` (SUPER_ADMIN GUC) — constructed directly because the ambient request context wins over `getServiceContext` overrides. Evidence: negative-test suite 20/20 (3 new homepages checks); pinned in `tests/tenantIsolationTenantContextAdoption.test.ts` module-10 block; adoption census 870 → 868.
- **Runtime-role membership semantics (NEW FINDING 2026-08-12)**: the app connection role must be a member of `wmpc_runtime` WITH INHERIT + WITH SET (PG 16+ syntax) or `SET LOCAL ROLE "wmpc_runtime"` is denied. With membership, `tenant_isolation` policies apply to owner-role sessions too — post-FORCE, base-client reads without a GUC return zero rows (phase-6 guardrail confirmed empirically). Evidence: `docs/ops/embedded-pg-evidence-2026-08-12.md` §4 finding 1.
- **Two-tenant RLS negative tests**: **17/17 PASS on real PostgreSQL 17.10 in-sandbox (2026-08-12)** — read isolation (3 domains), cross-tenant INSERT/UPDATE/DELETE denial, NULL-tenant denial, no-GUC zero rows, SUPER_ADMIN bypass, FORCE owner-bypass closed, foundation-FORCE flow, EXPLAIN index scan, backfill dry-run. Transcript: `docs/ops/embedded-pg-evidence-2026-08-12.md`; reproducible: `backend/scripts/pg-evidence/*`. **Provisioned-staging re-run still required** for sign-off (real Prisma CLI `migrate deploy` + psql transcripts), because the sandbox cannot download the Prisma native engines (binaries.prisma.sh egress blocked) and the 31 DB-gated vitest suites (522 tests) depend on them.
- **Baseline freeze policy**: `000000000000_baseline` is regenerated only for additive nullable `tenant_id` + index columns — it now carries 6,241 cols across 664 tables; `db:migrate:baseline:check` green after every module (verified again after the finish module: 71 enums · 664 tables · 6,241 cols · 335 uniq · 1,278 idx · 276 FK). RLS policies land in separate additive, idempotent migrations (no further baseline drift).
- **FORCE RLS deferral**: All 645 RLS tables are ENABLE-not-FORCE because most services use the raw base Prisma client; migrating each writer to `withTenantContext` is the required follow-on before enabling FORCE (documented in each migration). 31 ad-hoc `prisma.auditLog.create` call sites: 20 now wrapped with `withTenantId`, 11 still write NULL `tenant_id` (super-admin/no-tenant visibility only) — migrate to the centralized `recordAdminAudit` helper as hardening progresses.
- **GitHub workflows permission**: workflow content authored + verified (2026-08-12) at `docs/ops/ci-workflow.yml` (backend gates: baseline:check → typecheck → lint → tests, Node 22, WASM client gen). Activation pending: pushing to `.github/workflows/` is rejected until the Arena GitHub integration is reconnected with `Workflows: Read and write` — then just move the file.

## 7. Decision Log — This Session

- Chose to **re-anchor the foundation** rather than claim the 14 lost modules as done. Honest re-baseline > phantom certification.
- Implemented shared ALS + middleware + RLS on *existing* tenant columns only, keeping `baseline:check` green. Deferring full commerce binding to next module to avoid baseline drift without owner sign-off.
- Frontend contract: single key `wmpc_tenant_id`, header `X-Tenant-ID` — no duplicate tenant selectors.
- RLS policy uses `ENABLE ROW LEVEL SECURITY` (FORCE deferred) + `tenant_id::TEXT = NULLIF(GUC,'')` + `SUPER_ADMIN` bypass; `WITH CHECK` prevents cross-tenant inserts. Covers nullable legacy rows (visible only when GUC empty or super-admin).
- Out-of-scope sibling tables (semanticSearchIndex, transcodeJob, twinReplay) left without `tenant_id` to keep module boundary tight per GAP_ANALYSIS §5 list.
- For service methods that use `.upsert` (revenueForecast, searchHistory), only the `create:` payload is wrapped with `withTenantId`; the `update:` branch intentionally leaves `tenant_id` alone (it's already scoped via the WHERE-clause key plus RLS).
- For P2-8 AuditLog specifically, we wrapped the centralized `recordAdminAudit` helper (used from admin flows) rather than every ad-hoc `prisma.auditLog.create` call site; those ad-hoc callers continue to write NULL tenant_id (visible to super-admin / no-tenant contexts only) and can be migrated incrementally. This matches the pattern used for product_analytics/api_analytics in P1-3 where writers beyond the primary helper were left to future adoption.

## 8. Certification Stance

**NOT PRODUCTION CERTIFIED** — the isolation gap is now closed at the policy layer: **645/664 tables (97.1%) under RLS — every table that carries `tenant_id` is covered**; the 19 uncovered tables are intentionally platform-global. All P3 modules (media/files, events/community/learning, escrow lifecycle, loyalty/referrals/credits, storefront/customization, webhooks/integrations, remaining unbound models) are code-complete with backfill audits, rollbacks, verify SQL, and contract tests. Remaining before production: FORCE RLS + per-service `withTenantContext` adoption (ENABLE-not-FORCE today), staging PostgreSQL two-tenant negative-test evidence, hosted CI activation (`docs/ops/ci-workflow.yml` ready; needs `workflows: write`). (Audit-log attribution completed 2026-08-12: 31/31 sites stamped.) No staging PG evidence yet — certification stays blocked until that lands.

## 9. References

- `backend/prisma/schema.prisma` — 664 models, 71 enums, 6,241 columns
- `backend/prisma/migrations/000000000000_baseline/migration.sql` — frozen baseline SHA
- `backend/prisma/migrations/20260811000000_tenant_rls_foundation/migration.sql` — 29 policies
- `backend/prisma/migrations/20260811000001_tenant_rls_core_commerce/migration.sql` — 10 policies
- `backend/prisma/migrations/20260811000002_tenant_rls_communication/migration.sql` — 6 policies
- `backend/prisma/migrations/20260811000003_tenant_rls_analytics_bi/migration.sql` — 4 policies
- `backend/prisma/migrations/20260811000004_tenant_rls_affiliate_commission/migration.sql` — 6 policies
- `backend/prisma/migrations/20260811000005_tenant_rls_subscription_giftcard_payments/migration.sql` — 18 policies
- `backend/prisma/migrations/20260811000006_tenant_rls_customer_care_ai/migration.sql` — 17 policies
- `backend/prisma/migrations/20260811000007_tenant_rls_data_platform_mesh_content/migration.sql` — 18 policies
- `backend/prisma/migrations/20260811000008_tenant_rls_workflow_search_governance/migration.sql` — 17 policies
- `backend/src/config/database.ts`, `backend/src/middleware/tenant.middleware.ts`, `backend/src/middleware/databaseContext.middleware.ts`
- `frontend/src/lib/tenantStorage.ts`, `frontend/src/hooks/useTenant.ts`, `frontend/src/lib/api.ts` (tenant header)
- `backend/prisma/migrations/20260811011356_tenant_rls_batch_09..34/migration.sql` — 520 policies (26 × 20)
- `backend/prisma/migrations/20260811050000_tenant_rls_batch_remaining/migration.sql` — **repaired 2026-08-11**: 9 final policies on real `@@map` table names (bank_transfer_instructions, external_chargebacks, kill_switches, merchant_settlements, reconciliation_records, routing_decisions, settlement_holds, settlement_schedule_configs, webhook_inbound_events)
- `backend/scripts/tenant-rls-webhooks-integrations-finish-backfill-audit.sql` — finish-module backfill audit
- `backend/scripts/rollback-batch-remaining-rls.sql` — finish-module rollback
- `backend/scripts/tenant-rls-verify.sql` — operational verify/rollback (**645 policies expected**, subsection 2k)
- `backend/tests/tenantIsolation*.test.ts` + `tenantRlsMigrationIntegrity.test.ts` — foundation + per-module contracts + completeness invariant (**196 tests across 19 files**)
- `backend/tests/dbGate.ts` — `WMPC_RUN_DB_TESTS=1` gate for the 31 live-DB suites (skipped offline, run on staging)
