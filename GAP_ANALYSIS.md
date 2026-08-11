# WMPC Gap Analysis — 2026-08-11

> Snapshot: branch `arena/019fed99-shop` branched from `73d8459` (main).
> Previous session's `arena/019feab8-shop` (14 additive tenant migrations, 108 test files, 1136 tests, 228 RLS policies) was **not available remotely** due to GitHub App `workflows` permission rejection. The new sandbox started from `origin/main` only, so unpushed commits were lost. This document re-baselines from the actual workspace state and maps the remaining gaps.

## 1. Implementation Inventory (verified 2026-08-11)

| Metric | This workspace (after P2-7) | Handoff claim (lost snapshot) |
|---|---|---|
| Prisma models | 652 | 653 |
| Prisma enums | 68 | 68 |
| Frozen baseline tables | 652 | 652 |
| Additive migrations | **9** (`20260811000000`–`20260811000008`) | 14 |
| Columns | 5,520 | 5,557 |
| Unique indexes | 328 | 330 |
| Regular indexes | 740 | 774 |
| Foreign keys | 266 | 387 |
| Tables with `tenant_id` / RLS | **125 / 652 (19.2%)** | ~290 claimed |
| RLS policies | **125** (29 foundation + 10 core commerce + 6 communication + 4 analytics/BI + 6 affiliate/commission + 18 subscription/gift-card/payments + 17 customer-care/AI + 18 data-platform/mesh/content + 17 workflow/search/governance) | 228 |
| Backend test files | **107** (98 existing + 9 tenant-isolation test files) | 108 |
| Backend tests | **~1214** (1064 + 150 tenant-isolation, all passing) | 1,136 |
| Frontend pages | 162 (static) | 162 |
| Backend vuln | 0 | 0 |
| Frontend vuln | 0 | 0 |

Source validation:
```
npm --prefix backend run db:migrate:baseline:check  # ✅ CHECK PASSED (5,520 cols, 652 tables)
npm --prefix backend test                             # ✅ 107 files / 1214 tests passing (incl. 9 tenantIsolation* / 150 tests)
npx tsc --noEmit                                      # ✅ clean
npm run lint / typecheck / build                      # see TEST_REPORT.md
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
- Current: **125 policies** on nullable `tenant_id` tables (29 foundation + 10 core commerce + 6 communication + 4 analytics/BI + 6 affiliate/commission + 18 subscription/gift-card/payments + 17 customer-care/AI + 18 data-platform/mesh/content + 17 workflow/search/governance). Coverage: **125/652 tables (19.2%)**.
- Handoff claimed 228 policies — **103 policies of gap** to reach handoff parity.
- Remaining tables (527) have no RLS; a privileged `wmpc_runtime` connection without tenant GUC could still read cross-tenant if policies were absent (mitigated by ENABLE RLS on covered tables; FORCE deferred per §6).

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

**P3 — Long-tail domains (not yet scheduled in §5 order; follow-up after P2 hardening):** media/files extensions, events/community/learning, escrow/order-lifecycle extensions, loyalty/referrals/credits, storefront/customization, webhooks/integrations, and any remaining unbound models. Each requires: schema additive migration (nullable `tenant_id` + index), backfill audit, RLS policy, service `withTenantId` + `withTenantContext`, API tenant param, frontend integration, tests, docs.

Each module requires: schema additive migration (nullable `tenant_id` + index), backfill audit (classify legacy nulls), RLS policy, service `withTenantId` + `withTenantContext`, API tenant param, frontend tenant selector integration, tests, docs.

## 6. Risks & Blockers

- **Legacy backfill classification**: 527 tables' existing rows have no tenant attribution — requires product decision (default tenant vs manual queue vs "orphan" holding tenant). Per-module backfill-audit scripts shipped for all 106 newly-bound tables across core commerce (10), communication (6), analytics/BI (4), affiliate/commission (6), subscription/gift-card/payments (18), customer-care/AI (17), data-platform/mesh/content (18), and workflow/search/governance (17). Note: the ~30 remaining ad-hoc `prisma.auditLog.create` call sites across other services write with NULL tenant_id and remain visible only to super-admin/no-tenant contexts until migrated to use the centralized `recordAdminAudit` helper.
- **Two-tenant RLS negative tests**: need staging PostgreSQL with `wmpc_runtime` role; sandbox has no Docker/PG — evidence is **pending**.
- **Baseline freeze policy**: Each tenant-isolation module intentionally regenerates baseline (nullable `tenant_id` + index additive columns) — `000000000000_baseline` now 5,520 cols (progressive +10, +6, +4, +6, +18, +17, +18, +17 across core commerce / communication / analytics-BI / affiliate-commission / subscription-giftcard-payments / customer-care-ai / data-platform-mesh-content / workflow-search-governance), `db:migrate:baseline:check` green between every module. RLS policies themselves land in separate additive, idempotent migrations (no further baseline drift).
- **FORCE RLS deferral**: All 125 RLS tables are ENABLE-not-FORCE because their services use the raw base Prisma client; migrating each writer to `withTenantContext` is the required follow-on before enabling FORCE (documented in each migration). The centralized `recordAdminAudit` helper wraps `audit_logs` writes, but ~30 ad-hoc `prisma.auditLog.create` call sites (middleware, jobs, service mutations) still write NULL `tenant_id`; these remain visible to super-admin / no-tenant contexts and should be migrated to the helper or wrapped directly as hardening progresses.
- **GitHub workflows permission**: `ci.yml` pushes still blocked unless Arena GitHub integration is reconnected with `Workflows: Read and write`.

## 7. Decision Log — This Session

- Chose to **re-anchor the foundation** rather than claim the 14 lost modules as done. Honest re-baseline > phantom certification.
- Implemented shared ALS + middleware + RLS on *existing* tenant columns only, keeping `baseline:check` green. Deferring full commerce binding to next module to avoid baseline drift without owner sign-off.
- Frontend contract: single key `wmpc_tenant_id`, header `X-Tenant-ID` — no duplicate tenant selectors.
- RLS policy uses `ENABLE ROW LEVEL SECURITY` (FORCE deferred) + `tenant_id::TEXT = NULLIF(GUC,'')` + `SUPER_ADMIN` bypass; `WITH CHECK` prevents cross-tenant inserts. Covers nullable legacy rows (visible only when GUC empty or super-admin).
- Out-of-scope sibling tables (semanticSearchIndex, transcodeJob, twinReplay) left without `tenant_id` to keep module boundary tight per GAP_ANALYSIS §5 list.
- For service methods that use `.upsert` (revenueForecast, searchHistory), only the `create:` payload is wrapped with `withTenantId`; the `update:` branch intentionally leaves `tenant_id` alone (it's already scoped via the WHERE-clause key plus RLS).
- For P2-8 AuditLog specifically, we wrapped the centralized `recordAdminAudit` helper (used from admin flows) rather than every ad-hoc `prisma.auditLog.create` call site; those ad-hoc callers continue to write NULL tenant_id (visible to super-admin / no-tenant contexts only) and can be migrated incrementally. This matches the pattern used for product_analytics/api_analytics in P1-3 where writers beyond the primary helper were left to future adoption.

## 8. Certification Stance

**NOT PRODUCTION CERTIFIED** — same as handoff, now with explicit 80.8% isolation gap quantified (125/652 tables under RLS, 19.2% coverage). Foundation is RLS-ready for covered tables (ENABLE not FORCE until per-service `withTenantContext` adoption); platform remains vulnerable to cross-tenant writes on the 527 unbound tables until P3 follow-on modules land and the ad-hoc `prisma.auditLog.create` call sites are migrated through the centralized `recordAdminAudit` helper. No staging PG evidence yet.

## 9. References

- `backend/prisma/schema.prisma` — 652 models, 68 enums, 5,520 columns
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
- `backend/scripts/tenant-rls-verify.sql` — operational verify/rollback (125 policies expected)
- `backend/tests/tenantIsolation*.test.ts` — foundation + per-module contracts (150 tests across 9 files)
