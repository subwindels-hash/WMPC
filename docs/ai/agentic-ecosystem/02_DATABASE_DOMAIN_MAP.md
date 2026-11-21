# 02 — Business-Domain and Database Integration Map (Phase 0 Task 2)

**Verified:** 2026-11-21 at commit `ab59bff`. Method: inspection of `backend/prisma/domains/*.prisma`, `backend/prisma/migrations/`, `backend/prisma/schema.prisma`, and the tenant RLS foundation migration + verification script.

## 1. Schema organization

- Authoritative layout: **18 domain files** under `backend/prisma/domains/`, stitched by `backend/prisma/schema.prisma` (25 lines: generator/datasource + domain imports).
- **879 Prisma models** total (grep `^model ` across domain files, 2026-11-21). Freeze-baseline figure: 864 models / 114 enums plus approved PR #184 drift of +4 (`docs/ops/feature-freeze-baseline.json`).
- **156 migrations** under `backend/prisma/migrations/`. Key migrations:
  - `backend/prisma/migrations/000000000000_baseline/migration.sql` — full baseline DDL (352 tables at baseline).
  - `backend/prisma/migrations/20260811000000_tenant_rls_foundation/migration.sql` — `wmpc_runtime` role, `ENABLE/FORCE ROW LEVEL SECURITY`, `tenant_isolation` policies, helpers `app_current_tenant_id()` / `app_is_super_admin()`.
  - `20261017000000_ai_workforce_orchestration` — additive extension of `ai_agent_tasks` (idempotency, correlation, approval, retry, lineage columns).

## 2. Domain → directive business-area map

| Directive business area | Domain file | Models | Authoritative services (examples) |
|---|---|---|---|
| Authentication/authorization | `01_identity_orders_escrow_wallet.prisma` | 19 | `auth.service.ts`, `auth.middleware.ts`, `rbac.middleware.ts` |
| Tenants/organizations | 01 + platform services | — | `tenant.middleware.ts`, feature control |
| Customers/vendors | `01…`, `02_core_commerce_engagement_logistics.prisma` | 19 / 35 | vendor onboarding, customer services |
| Products/inventory | `06_unified_product_catalog_merchandising.prisma` | 65 | Unified Product Engine: single polymorphic `Product` + 12 business-model extensions; 14 shared services (pricing, inventory, media, SEO, collections) |
| Carts/checkout | `02…` | 35 | multi-vendor cart splitting services |
| Orders/fulfilment | `01…` + `16_delivery_dispatch_omnichannel_pos.prisma` | 19 / 45 | order, escrow, dispatch services |
| Payments/reconciliation | `13_ai_workforce_payments_vendor_settlements.prisma` | 52 | 5 gateway adapters (`backend/src/services/gateways/`), Payment Intent Engine (`paymentIntents`, `providerAccounts`, `geoBillingRules`, `paymentDisputes`, `reconciliationCases`) |
| Wallets/ledgers | `01…` | 19 | escrow ledger, wallet ledger, idempotency keys |
| Commissions/settlements | `13…` | 52 | Vendor Settlement: 12-gate eligibility, `vendor_settlement_accounts` / `vendor_settlement_rules` / `vendor_settlements` / `bank_transfer_instructions`, batched, risk holds |
| Delivery/logistics | `02…` + `16…` | 35 / 45 | `GLOBAL_LOGISTICS.md`, delivery services |
| Marketing/promotions | `03_storefront_food_marketing_governance.prisma` | 42 | `campaign.service.ts`, consent services (`consentPrivacy.service.ts`) |
| Analytics/reporting | `07_commerce_intelligence_pricing.prisma`, `11_platform_intelligence_commerce_os.prisma`, `17_visitor_intelligence.prisma` | 60 / 90 / 6 | BI, commerce intelligence services |
| Administration/security | `05_enterprise_ai_security_communications.prisma`, `08_enterprise_platform_services.prisma`, `15_security_healthcare_regulated_invoicing.prisma` | 17 / 80 / 45 | audit, feature control, compliance |
| **Existing AI infrastructure** | `05…`, `11_platform_intelligence_commerce_os.prisma`, `13…` | 17 / 90 / 52 | See `03_AI_INFRASTRUCTURE_REUSE.md` |
| Gift cards/travel/auctions/trading | `14_gift_card_network_travel_auctions_trading.prisma` | 62 | gift card network, auctions, trading |
| Nigerian services/store builder/creator | `04_nigerian_services_store_builder_creator.prisma` | 39 | airtime/data/bills provider abstraction |
| Platform ecosystem/extensibility | `09_platform_ecosystem_extensibility.prisma` | 35 | app marketplace, webhooks |
| Global commerce/operations | `10_enterprise_operations_global_commerce.prisma` | 110 | enterprise operations services |
| Standards/delivery framework/gift store | `12_standards_delivery_framework_gift_store.prisma` | 74 | standards services |
| Visitor intelligence / barcode studio | `17…`, `18_barcode_label_studio.prisma` | 6 / 3 | analytics, label studio |

## 3. Agent ledger schema (the record of execution)

`model AiAgentTask` — `backend/prisma/domains/11_platform_intelligence_commerce_os.prisma` (verified lines ~702–735):

- Identity/lineage: `correlation_id` (unique), `idempotency_key` (unique, SHA-256 of tenant+actor+client key), `parent_task_id`, `session_key`.
- Lifecycle: `status` String — `PENDING | AWAITING_APPROVAL | RUNNING | COMPLETED | FAILED | CANCELLED`; `started_at`, `completed_at`, `cancelled_at`.
- Approval: `approval_status` (`NOT_REQUIRED | PENDING | APPROVED | REJECTED`), `approved_by`, `approved_at`, `approval_note`.
- Retry: `attempt_count`, `max_attempts` (default 3), `error_code`, `error_message`.
- Cost: `cost_units` (Int) — **the only AI spend meter today** (see gap G-04).
- Tenancy: `tenant_id` + `@@index([tenant_id])`, `@@index([agent_id, status])`, `@@index([status, created_at])`; covered by a `tenant_isolation` RLS policy.

Registry neighbours in the same domain file: `AiAgent` (line ~683), `AiAgentDepartment` (~833), `AiAgentMemory` (~847), `AiAgentTool` (~863), `AiAgentSession` (~878), `AiAgentPermission` (~911, `@@unique(agent_id, resource, action)`), `AiAgentMetric` (~924); `AgentSupervisionEvent` verified by `AI_WORKFORCE_AUDIT.md` §1.

## 4. Tenant isolation status (database layer)

- Every covered table: `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY` (owner bypass disabled); all grants to `wmpc_runtime` (NOLOGIN); requests run `SET LOCAL ROLE "wmpc_runtime"` + GUCs (`app.tenant_id`, `app.user_id`, `app.platform_role`, `app.tenant_role`, `app.service_identity`).
- Policy predicate (USING/WITH CHECK) binds `tenant_id` to the request GUC; super-admin bypass via `app_is_super_admin()`.
- Coverage growth: 29 policies at the 2026-08-11 foundation (`ARCHITECTURE.md` §3.3) → **648 `tenant_isolation` policies** at the 2026-10-17 census (`AI_WORKFORCE_AUDIT.md` §1/§4; verification script `backend/scripts/tenant-rls-verify.sql`, incl. two-tenant negative tests and cross-tenant insert block).
- Remaining uncovered tables are tracked by binding order in `GAP_ANALYSIS.md` §3.

## 5. Integration rules for the Agentic AI Ecosystem (from this audit)

1. **Agents must never write business tables directly.** All state changes flow through the authoritative domain services (orders, payments, wallets, settlements), which already own validation, idempotency and ledger integrity.
2. **Every agent read/write must run inside `withTenantContext`** so ALS → GUC → RLS applies; direct module-level Prisma calls are the historical source of cross-tenant leaks (defects D10/D13 in `AI_WORKFORCE_AUDIT.md`).
3. **`ai_agent_tasks` is the single task ledger.** New orchestration features extend this table additively (as `20261017000000_ai_workforce_orchestration` did) rather than creating parallel task stores.
4. **Migration discipline:** additive-only, baseline migration regenerated via `db:migrate:baseline`, RLS policy added in the same migration as any new tenant-scoped table.
5. **Open question Q-01 (recorded):** the master specification's "eleven specialized agents" roster is not present in this repository. The registry currently holds 16 governed workforce profiles + 4 executive reporting profiles (`backend/src/services/aiWorkforce.service.ts`). Phase 1 must reconcile the two rosters before Milestone 6 introduces any agent.
