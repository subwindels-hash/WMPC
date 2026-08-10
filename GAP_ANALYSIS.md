# WMPC Gap Analysis — 2026-08-11

> Snapshot: branch `arena/019fecdd-shop` branched from `3edfaa59` (main).
> Previous session's `arena/019feab8-shop` (14 additive tenant migrations, 108 test files, 1136 tests, 228 RLS policies) was **not available remotely** due to GitHub App `workflows` permission rejection. The new sandbox started from `origin/main` only, so unpushed commits were lost. This document re-baselines from the actual workspace state and maps the remaining gaps.

## 1. Implementation Inventory (verified 2026-08-11)

| Metric | This workspace (after RLS foundation) | Handoff claim (lost snapshot) |
|---|---|---|
| Prisma models | 652 | 653 |
| Prisma enums | 68 | 68 |
| Frozen baseline tables | 652 | 652 |
| Additive migrations | **1** (`20260811000000_tenant_rls_foundation`) | 14 |
| Columns | 5,424 | 5,557 |
| Unique indexes | 328 | 330 |
| Regular indexes | 644 | 774 |
| Foreign keys | 266 | 387 |
| Tables with `tenant_id` | **45 / 652 (6.9%)** | ~290 claimed |
| RLS policies | **45** (29 foundation + 10 core commerce + 6 communication) | 228 |
| Backend test files | **94** (93 existing + 1 new) | 108 |
| Backend tests | **~1015** (1003 + ~12 new) | 1,136 |
| Frontend pages | 162 (static) | 162 |
| Backend vuln | 0 | 0 |
| Frontend vuln | 0 | 0 |

Source validation:
```
npm --prefix backend run db:migrate:baseline:check  # ✅ CHECK PASSED (5,424 cols, 652 tables)
npm --prefix backend test                             # ✅ 94 files
npm run lint / typecheck / build                      # see TEST_REPORT.md
```

## 2. What Exists and Is Reused (MAP → VERIFY → REUSE)

- **Tenant registry**: `Tenant`, `TenantSubscription`, `TenantUsage`, `TenantBilling` — present in baseline, reused.
- **Financial domain tenant attribution**: 24 models already have nullable `tenant_id` (Revenue Guardian, Payment Intent Engine, Vendor Settlement). These are the 29 now under RLS.
- **Baseline DDL tooling**: `backend/src/utils/baselineDdl.ts` + `backend/scripts/generate-baseline-migration.ts` — authoritative, unchanged.
- **Commerce engine**: Unified Product Engine (12 product types on `Product` + extension tables), order/cart, escrow, wallet, payment gateways — all present but **not tenant-bound**.
- **Security & fintech**: 5 gateway adapters, escrow, fraud, 2FA — functional but not tenant-isolated.

## 3. What Is Missing — Tenant Isolation Gap (95.6% unbound)

### 3.1 Core Commerce (highest risk)
No `tenant_id` on: `User`, `VendorProfile`, `Product`, `Order`, `OrderItem`, `Wallet`, `WalletLedger`, `EscrowLedger`, `EscrowEvent`, `PaymentTransaction`, `ProductMedia`, `DigitalAsset`, `ServiceProduct`, `CourseProduct`, `BookingProduct`, `MembershipProduct`, `StreamProduct`, `CommunityProduct`, `ProductInventory`, `ProductBundle`, `BundleItem` — **requires backfill strategy** (legacy rows null → assign to default tenant or require manual classification).

### 3.2 Communication & Collaboration
`Conversation`, `ConversationParticipant`, `ChatMessage`, `ChatAttachment`, `Notification`, `NotificationInbox` — tenant leak risk if shared across tenants.

### 3.3 Analytics / BI / Data
`AnalyticsEvent`, `BiReport`, `ApiAnalytics`, `ProductAnalytics`, `DataCatalog`, `DataLineage`, `EnterpriseReport`, `RevenueForecast`, `MarketplaceReport` — must be tenant-scoped for GDPR/billing.

### 3.4 Media / Files
`DigitalAsset`, `ProductMedia`, `ProductVideo`, `ProductDocument`, `Product360Image`, `Product3DModel`, `ArAsset`, `Asset`, `AssetAssignment` — current `DigitalAsset` has **no tenant_id** (contrary to handoff's "authoritative media architecture" claim). Needs tenant binding.

### 3.5 Events / Community / Learning
`Event`, `EventTicket`, `TicketPurchase`, `Forum*`, `Community*`, `Course*`, `Appointment`, `StreamSession` — unbound.

### 3.6 Affiliate / Commission (vendor identity)
`AffiliateProgram`, `AffiliateLink`, `AffiliateReferral`, `AffiliatePayout`, `CommissionRule`, `CommissionRecord` — vendor-controlled programs must be tenant-isolated per vendor.

### 3.7 Subscription / Gift Card / Payments
`SubscriptionPlan`, `UserSubscription`, `SubscriptionInvoice`, `GiftCard`, `GiftCardTransaction`, `PaymentTransaction` — payment rails share wallets across tenants currently.

### 3.8 Customer Care / AI Workforce
`AiAgent`, `AiAgentTask`, `AiAgentSession`, `AiAgentMemory`, `SupportTicket`, `ConversationReport`, `InvestigationCase` — AI workforce is tenant-shared.

### 3.9 Data Platform / Governance / Mesh
`DataCatalog`, `DataLineage`, `KnowledgeGraph`, `ContentIntelligence`, `DigitalTwin*` — only `DataCatalogSharing.shared_with_tenant_id` has tenant awareness.

### 3.10 RLS Coverage vs Handoff
- Current: 29 policies on nullable `tenant_id` tables.
- Handoff claimed 228 policies — **199 policies of gap**.
- Remaining tables (623) have no RLS; a privileged `wmpc_runtime` connection without tenant GUC could still read cross-tenant if policies were absent (but now mitigated by `FORCE ROW LEVEL SECURITY` on covered tables).

## 4. Shared Tenant / RLS Architecture — Status After This Session

| Component | Expected (handoff) | Actual before | Actual after |
|---|---|---|---|
| `backend/src/config/database.ts` | AsyncLocalStorage, shared tx, SET LOCAL ROLE, GUCs | **missing** | ✅ created (ALS, withTenantContext, post-commit hooks, sanitize) |
| `backend/src/middleware/tenant.middleware.ts` | X-Tenant-ID header, subdomain, inactive check | **missing** | ✅ created (header + slug fallback, 404/403, subdomain) |
| `backend/src/middleware/databaseContext.middleware.ts` | final wrapper, AsyncLocalStorage.run | **missing** | ✅ created (bridges req.tenant → ALS) |
| `backend/src/index.ts` wiring | tenant → databaseContext ordering | absent | ✅ wired before routes |
| Frontend `X-Tenant-ID` | header from `wmpc_tenant_id` | absent | ✅ `api.ts` interceptor + `tenantStorage.ts` + `useTenant.ts` |
| Frontend key | `wmpc_tenant_id` | absent | ✅ constant `TENANT_STORAGE_KEY` |
| RLS migration | additive, idempotent, rollback docs | absent | ✅ `20260811000000_tenant_rls_foundation` (29 policies) |
| Operational SQL | verify + rollback + two-tenant tests | absent | ✅ `backend/scripts/tenant-rls-verify.sql` |

## 5. Remaining Modules — Prioritized Roadmap

**P0 — Data integrity & isolation (must precede any new feature)**
1. ✅ **Core Commerce Tenant Binding (DONE — 2026-08-12)** — `tenant_id` added to `User`/`VendorProfile`/`Product`/`Order`/`OrderItem`/`Wallet`/`WalletLedger`/`EscrowLedger`/`DigitalAsset`/`ProductMedia` in the Prisma schema, baseline regenerated (5434 cols), additive RLS migration `20260811000001_tenant_rls_core_commerce` applies ENABLE RLS + `tenant_isolation` policies (WITH CHECK) to all 10 tables, with `withTenantId` stamped on the primary create paths (auth, product, order+items, wallet, escrow, product media), backfill audit + verify + rollback scripts, and 19 tests. **NOTE:** RLS is ENABLE (not FORCE) because core services use the raw base Prisma client; FORCE + full `withTenantContext` service adoption is the documented remaining hardening step before prod.
2. ✅ **Chat / Notification / File Isolation (DONE — 2026-08-12)** — `tenant_id` added to `Conversation`/`ConversationParticipant`/`ChatMessage`/`ChatAttachment`/`Notification`/`NotificationInbox`, baseline regenerated (5440 cols), additive RLS migration `20260811000002_tenant_rls_communication` (ENABLE RLS + `tenant_isolation` WITH CHECK), `withTenantId` stamped on chat conversation/participant/message creates and notification-worker tenant attribution, backfill audit + verify + rollback scripts, 12 tests. ENABLE-not-FORCE (base client) — FORCE pending per-service `withTenantContext` adoption.

**P1 — Platform isolation parity**
3. **Analytics / BI tenant scoping** — `AnalyticsEvent`, `BiReport`, `ApiAnalytics`.
4. **Affiliate / Commission tenant binding** — vendor programs.
5. **Subscription / Gift Card tenant binding**.

**P2 — Enterprise governance**
6. **Customer Care / AI workforce tenant binding**.
7. **Data Platform / Mesh / Content Intelligence tenant binding**.
8. **Workflow / Search Intelligence / Governance tenant binding**.

Each module requires: schema additive migration (nullable `tenant_id` + index), backfill audit (classify legacy nulls), RLS policy, service `withTenantId` + `withTenantContext`, API tenant param, frontend tenant selector integration, tests, docs.

## 6. Risks & Blockers

- **Legacy backfill classification**: 623 tables' existing rows have no tenant attribution — requires product decision (default tenant vs manual queue vs "orphan" holding tenant). P0 core-commerce backfill audit script shipped (`scripts/tenant-rls-core-commerce-backfill-audit.sql`) for the 10 newly-bound tables.
- **Two-tenant RLS negative tests**: need staging PostgreSQL with `wmpc_runtime` role; sandbox has no Docker/PG — evidence is **pending**.
- **Baseline freeze policy**: P0 required intentional baseline regeneration (owner approved this session) — `000000000000_baseline` now 5434 cols (+10 tenant_id, +10 indexes), `db:migrate:baseline:check` green. Further additive-only migrations remain the default.
- **FORCE RLS deferral on core commerce**: `users`/`products`/`orders`/`wallets`/etc. are ENABLE-not-FORCE because their services use the raw base Prisma client; migrating each to `withTenantContext` is the required follow-on before enabling FORCE (documented in the migration).
- **GitHub workflows permission**: `ci.yml` pushes still blocked unless Arena GitHub integration is reconnected with `Workflows: Read and write`.

## 7. Decision Log — This Session

- Chose to **re-anchor the foundation** rather than claim the 14 lost modules as done. Honest re-baseline > phantom certification.
- Implemented shared ALS + middleware + RLS on *existing* tenant columns only, keeping `baseline:check` green. Deferring full commerce binding to next module to avoid baseline drift without owner sign-off.
- Frontend contract: single key `wmpc_tenant_id`, header `X-Tenant-ID` — no duplicate tenant selectors.
- RLS policy uses `FORCE ROW LEVEL SECURITY` + `tenant_id::TEXT = NULLIF(GUC,'')` + `SUPER_ADMIN` bypass; `WITH CHECK` prevents cross-tenant inserts. Covers nullable legacy rows (visible only when GUC empty or super-admin).

## 8. Certification Stance

**NOT PRODUCTION CERTIFIED** — same as handoff, now with explicit 4.4% isolation gap quantified. Foundation is RLS-ready for covered tables; platform remains vulnerable to cross-tenant writes on the 623 unbound tables until P0 modules land. No staging PG evidence yet.

## 9. References

- `backend/prisma/schema.prisma` — 652 models, 68 enums, 5,424 columns
- `backend/prisma/migrations/000000000000_baseline/migration.sql` — frozen baseline SHA
- `backend/prisma/migrations/20260811000000_tenant_rls_foundation/migration.sql` — 29 policies
- `backend/src/config/database.ts`, `backend/src/middleware/tenant.middleware.ts`, `backend/src/middleware/databaseContext.middleware.ts`
- `frontend/src/lib/tenantStorage.ts`, `frontend/src/hooks/useTenant.ts`, `frontend/src/lib/api.ts` (tenant header)
- `backend/scripts/tenant-rls-verify.sql` — operational verify/rollback
- `backend/tests/tenantIsolation.test.ts` — foundation contracts
