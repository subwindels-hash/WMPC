# WINDELS Marketplace Community — Architecture (2026-08-11)

## 1. Identity

Full name: **WINDELS MarketPlace Community (WMPC)** — Enterprise Commerce Operating System (marketplace + fintech + AI + governance). Spec v4.9 (290 Steps, 25 Sessions + v4.7–v4.9 no-duplication extensions). Stack: Next.js 14 App Router + Express 5 + Prisma 5 + PostgreSQL 15 + Redis/BullMQ + Socket.io. See `docs/archive/SPECIFICATION_V49_HISTORY.md` for complete spec history.

## 2. High-Level Topology

```
Browser (Next.js 14, Tailwind, Redux Toolkit, Recharts, Socket.io-client)
   │  X-Tenant-ID: wmpc_tenant_id (localStorage) + Authorization: Bearer
   ▼
Express 5 (Helmet, CORS, express.json with rawBody, cookieParser, morgan)
   │  tenantMiddleware → databaseContextMiddleware (AsyncLocalStorage)
   │  authenticate / rbac / validate / rateLimit / apiUsage
   ├─ /api/v1/* (120+ route modules, see backend/src/routes/index.ts)
   ├─ /health (public), /uploads (static), Socket.io
   ├─ Workers: BullMQ (notifications, subscriptions, events), financial event consumers
   └─ Platform Feature Control (in-memory registry + scheduler)

Prisma Client (PostgreSQL)  ← withTenantContext() wraps tx with SET LOCAL GUCs
   └─ PostgreSQL 15 (352 tables baseline + 29 RLS policies, wmpc_runtime role, GUCs app.*)
      Full baseline DDL: backend/prisma/migrations/000000000000_baseline/migration.sql
      Additive RLS:     backend/prisma/migrations/20260811000000_tenant_rls_foundation/migration.sql

External integrations (abstraction seams; most stubbed in sandbox):
  Payments: Paystack / Flutterwave / Stripe / PayPal / Blockonomics (gateway abstraction)
  Storage: S3 / R2 or local disk via middleware/upload.middleware
  Search: PostgreSQL keyword (authoritative filters) + Meilisearch relevance-backend seam (searchBackends/ router: SEARCH_BACKEND=postgres|meilisearch, graceful SQL fallback; post-commit product indexing + maintenance reindex), AI image/voice search
  Nigerian Services: airtime/data/bills/cable/internet/education/eSIM provider abstraction
```

## 3. Tenant Isolation — Authoritative Foundation (this session)

### 3.1 Single Authority Principle

- **Header authority**: `X-Tenant-ID` (browser: `frontend/src/lib/api.ts` interceptor reads `localStorage.wmpc_tenant_id`). Body `tenant_id` is **never** trusted.
- **Frontend key**: `wmpc_tenant_id` (`frontend/src/lib/tenantStorage.ts`, `frontend/src/hooks/useTenant.ts`) — one key, one behavior. Custom event `wmpc:tenant-changed` syncs same-tab listeners.
- **Backend resolution** (`backend/src/middleware/tenant.middleware.ts`): `X-Tenant-ID` (numeric id or slug) → `prisma.tenant.findUnique` → validates `status === ACTIVE` → `req.tenant` / `req.tenantId`. Fallback: subdomain (`acme.*` → slug acme). No implicit user→tenant mapping (multi-tenant users must send header explicitly).

### 3.2 Request → DB Context Propagation

```
tenantMiddleware → databaseContextMiddleware → route → service
     │                     │                       │
     └─ req.tenantId ─────┴─ AsyncLocalStorage ──→ withTenantContext(ctx, tx => {
                                                        SET LOCAL ROLE "wmpc_runtime"
                                                        SET LOCAL "app.tenant_id" = '…'
                                                        SET LOCAL "app.user_id" = '…'
                                                        SET LOCAL "app.platform_role" = '…'
                                                        SET LOCAL "app.tenant_role" = '…'
                                                        SET LOCAL "app.service_identity" = '…'
                                                        // ... user code with tx
                                                     })
```

- **Storage**: `tenantContextStorage = new AsyncLocalStorage<RequestContext>()` (`backend/src/config/database.ts`). Isolated per concurrent request.
- **Transaction routing**: `withTenantContext` reuses an existing interactive tx if already present (nested reuse), otherwise opens `prisma.$transaction({ isolationLevel: ReadCommitted, maxWait: 5s, timeout: 15s })` and issues GUCs via `$executeRawUnsafe` (values sanitized: `'` escaped, `;` stripped, 128-char cap).
- **Post-commit hooks**: `onPostCommit(fn)` collected in ALS array, fired after successful commit (used by financial event bus to dispatch domain events only after durably committing).
- **Read helpers**: `getTenantContext()`, `getCurrentTenantId()`, `getTenantPrisma()` (returns active tx or base client), `withTenantId(data)` (stamps `tenant_id` on create payloads).

### 3.3 RLS Policies

- **Role**: `wmpc_runtime` (NOLOGIN). All app tables `GRANT ... TO wmpc_runtime`; `SET LOCAL ROLE` scopes row policies.
- **Force**: every covered table `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY` (owner bypass disabled).
- **Policy count**: 29 × `tenant_isolation` (FOR ALL TO wmpc_runtime). See `backend/prisma/migrations/20260811000000_tenant_rls_foundation/migration.sql`.
- **Predicate**:
  ```sql
  USING (
    tenant_id::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR (tenant_id IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    tenant_id::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  )
  ```
  Helpers `app_current_tenant_id()` / `app_is_super_admin()` defined in the same migration. Special case `data_catalog_sharings.shared_with_tenant_id` allows NULL (unshared).
- **Verification**: `backend/scripts/tenant-rls-verify.sql` — RLS flags, policy list, two-tenant negative tests, cross-tenant insert block, super-admin bypass.

### 3.4 Coverage & Gaps

- **Covered**: 45 tables — 29 (Revenue Guardian, Payment Intent Engine, Vendor Settlement) + 10 P0 core commerce + 6 P0 communication (Conversations, Participants, Chat Messages, Chat Attachments, Notifications, Notification Inboxes).
- **Uncovered**: 607 tables (remaining Media, Analytics, Affiliate, Subscriptions, Gift Cards, Care/AI Workforce, Data Platform, etc.) — see §3 of GAP_ANALYSIS.md for prioritized binding order.
- **Invariant**: RLS on covered tables prevents tenant A from SELECT/INSERT on tenant B rows; WITH CHECK prevents forging `tenant_id`. Super-admin role can still operate platform-wide.

## 4. Commerce Engine (pre-existing, unchanged this session)

- **Unified Product Engine (Step 129 / Session 28)**: single polymorphic `Product` table (`product_type` enum) + 12 business-model extensions (General, Physical, Food, Digital, Service, Event Ticket, Subscription, Course, Booking, Bundle, Membership, Stream, Installment, Community). Shared foundation: 14 services (pricing, inventory, media, SEO, collections, etc.). Thin type-specific extension tables (e.g. `ServiceProduct`, `BookingProduct`).
- **Orders / Escrow / Wallet**: multi-vendor cart splitting, escrow ledger, wallet ledger, idempotency keys, promotion/coupon discounts.
- **Payments**: 5 provider adapters (`backend/src/services/gateways/`) + Payment Intent Engine (`paymentIntents` + `providerAccounts` + `geoBillingRules` + `paymentDisputes` + `reconciliationCases`) + Vendor Settlement (12-gate eligibility, `vendor_settlement_accounts` / `vendor_settlement_rules` / `vendor_settlements` / `bank_transfer_instructions`, idempotent, batched, risk holds).
- **Financial Domain Events**: `financial_domain_events` (durable, `event_key` deduped, `deliveries[]` audit) + registry `financialEventConsumers` + `paymentExecution` sandbox/real modes.
- **Storefront**: multi-homepage templates, weighted shuffle, location-aware product visibility, SEO (Metadata API, robots/sitemap/manifest, JSON-LD), PWA.
- **Media**: authoritative `DigitalAsset` (no duplicate file store). Upload, storage-provider selection, and authorised retrieval are implemented in `backend/src/middleware/upload.middleware.ts` (`getStorageDir`, `serveUpload`), mounted at `/uploads/:filename` in `backend/src/index.ts`. Files are written to the local storage directory in dev and to a private S3/R2 bucket in prod through the same abstraction.

## 5. Trust Boundaries & Auth

- **Auth**: JWT access + refresh (HTTP-only seam available), `verifyAccessToken` + `prisma.user` status check (`ACTIVE`). 2FA TOTP.
- **RBAC**: `requireRoles` / `requirePermission` (`backend/src/middleware/rbac.middleware.ts`) — role fetched from DB, not JWT claim; SUPER_ADMIN bypasses permission checks; audit log on forbidden.
- **Tenant authorization**: `tenant.middleware.ts` enforces tenancy at the edge; `withTenantContext` + RLS enforces it at the storage layer (defense in depth). No service may bypass by using the base `prisma` client for writes.

## 6. Reliability & Operations

- **Workers**: BullMQ queues (notifications, subscriptions, events) started via `startWorkers()` except in `NODE_ENV=test`; `startWorkers` gracefully handles missing Redis.
- **Feature flags**: Platform Feature Control System — registry + scheduled materializer (60s tick).
- **Observability**: health at `GET /health` (`healthPayload()`), detailed `/admin/system-health`, API usage in-memory window (`apiUsageMonitor`), Prometheus/Grafana seam (spec).
- **Baseline migration tooling**: `backend/src/utils/baselineDdl.ts` (DMMF + raw schema hybrid → deterministic Postgres DDL), `backend/scripts/generate-baseline-migration.ts` (write + --check), `backend/scripts/generate-client.mjs` + stub engine for offline CI.
- **Backups / DR**: tables present (`BackupRecord`, `BusinessContinuityPlan`) but backup-restore drill evidence is **pending**.

## 7. Frontend Architecture

- **App Router**: `frontend/src/app/*` — 162 static pages generated.
- **State**: Redux Toolkit (`authSlice`, `cartSlice`, future `tenantSlice` pattern via `useTenant` hook). Persistence: `localStorage` for cart + tenant id.
- **API layer**: `frontend/src/lib/api.ts` (axios, 30s timeout, 401 refresh queue, tenant header injection). `cartStorage.ts`, `checkout.ts`, constants, i18n, socket.
- **Shared first-load JS**: ~102 kB.

## 8. Decisions Made This Session — Conventions Log

- **Tenant key**: `wmpc_tenant_id` (snake, no alternative). Header: `X-Tenant-ID`.
- **Database context module**: `backend/src/config/database.ts` is the single ALS entry-point; never create a second `AsyncLocalStorage` or Prisma singleton.
- **Middleware order**: `tenantMiddleware` before `databaseContextMiddleware` before any `authenticate` — tenant resolution must not depend on auth.
- **GUC names**: `app.tenant_id`, `app.user_id`, `app.platform_role`, `app.tenant_role`, `app.service_identity` — exactly these five.
- **RLS role**: `wmpc_runtime` — `NOLOGIN`, `FORCE ROW LEVEL SECURITY`, per-table `tenant_isolation` policy.
- **Additive migration timestamp**: `20260811000000_tenant_rls_foundation` — continues the 20260810* chain; pure SQL so baseline DDL hash unchanged.
- **No duplicate tenant stores**: reuse `DigitalAsset`, reuse ALS, reuse header — extend before replacing.
- **Testing**: `backend/tests/tenantIsolation.test.ts` locks the contracts above; no DB required.

## 9. Verification Commands (authoritative)

```bash
npm --prefix backend run db:migrate:baseline:check   # ✅ frozen baseline check
npm --prefix backend test                              # ✅ 94 files
npm --prefix backend run lint && npm --prefix backend run typecheck
npm --prefix backend run build && npm --prefix frontend run build
# staging only:
npx --prefix backend prisma migrate deploy
psql "$DATABASE_URL" -f backend/scripts/tenant-rls-verify.sql
```

## 10. Certification Boundary

**NOT PRODUCTION CERTIFIED** — tenant RLS foundation on 45 tables (29 foundation + 10 P0 core commerce + 6 P0 communication) is deployed-ready (subject to staging PG negative tests), but 607 tables (remaining media, analytics, affiliate, subscriptions, gift cards, care/AI) remain unbound, legacy backfill unclassified (P0 backfill audits shipped), and operational evidence (backup restore, hosted CI, payout verification) pending. P0 core commerce + communication are ENABLE-not-FORCE RLS pending per-service `withTenantContext` adoption. See `GAP_ANALYSIS.md` and `PRODUCTION_READINESS.md`.

## 11. WhatsApp Commerce Channel (Session 33)

WhatsApp is a **channel** into the existing WMPC, not a second platform. The module
(`backend/src/services/whatsapp/*`, `src/routes/whatsApp.routes.ts`) adapts inbound/outbound
WhatsApp events and formats results, but every commerce fact comes from the authoritative
WMPC services: search, image/voice search, `CartSession` (one cart), `order.service.createOrder`,
payment-intent engine, settlement, notification, customer-care, `SecretEntry` secrets,
`OmnichannelChannel` config, `IdentityFederation` mapping, `AuditLog`, and `AnalyticsEvent`.
No second catalog/cart/checkout/payment/ledger/wallet/order/settlement/credential system.
See `WHATSAPP_COMMERCE.md`. Endpoints under `/api/v1/whatsapp` (public webhook + SUPER_ADMIN/ADMIN
config/health/analytics/usage). Verified: build + lint + 1055 backend tests (33 WhatsApp tests).

## 11c. Official Mobile Application (Session 36)

The **WMPC iOS/Android app** (`mobile/`, Expo + React Native + TypeScript) is a first-class
client of the same API Gateway as web, Telegram and WhatsApp. Bottom navigation:
Home · Shop · Wallet · Orders · Menu. Homepage mirrors the approved marketplace design
(announcement bar, delivery location, search/image/voice, categories, hero, Live Now,
trust bar, featured products, announcements, promos, top vendors). Auth tokens in
SecureStore; deep links `wmpc://` + HTTPS; feature flags from Platform Feature Control;
cart/checkout/wallet/orders/AI care call existing endpoints only. Docs: `MOBILE_APP.md`.

## 11b. Telegram Commerce Channel (Session 35)

Telegram is a **channel** into the existing WMPC, not a second platform. The module
(`backend/src/services/telegram/*`, `src/routes/telegram.routes.ts`) adapts inbound/outbound
Telegram Bot API updates and formats results, but every commerce fact comes from the authoritative
WMPC services: search, image/voice search, `CartSession` (one cart), `order.service.createOrder`,
payment intent engine, vendor settlement, AI customer care, analytics. Super Admin control center
at `/dashboard/admin/telegram`. Mini App at `/telegram-mini-app`. Docs: `TELEGRAM_COMMERCE.md`.

## 11d. Product Detail Page Data Flow (Session 43)

- `GET /api/v1/products/:id` (optional auth): returns media, videos, `images_360`, `shipping_rules`; media shaped by `utils/productMedia.ts` before flash and regional pricing.
- `GET /api/v1/products/:id/offers` (public): `productOffers.service.ts` returns only verified matches (same GTIN, or brand and model). It never merges inventory records.
- `GET /api/v1/reviews/product/:id`: `sort`, `rating`, `verified` validated by `reviewListOptions` (400 on invalid input). Distribution is always unfiltered.
- Purchase lines: `lineUnitPrice` in `ProductActions.tsx` mirrors `order.service` checkout pricing. Cart and checkout revalidate price, stock and vendor.

## 12. WINDELS AI OS Integration Gateway (Session 34)

A secure machine-to-machine boundary so the **WINDELS AI OS** (intelligence/orchestration)
can drive the authoritative **WMPC** (commerce/financial execution) without direct database,
ledger, wallet, payment-provider, gift-card or settlement access. Under `/api/v1/integrations/windels`.

- **Service identity**: `WINDELS_AI_OS` (FIRST_PARTY_SERVICE) with a capability scope. Client
  secret stored encrypted in the existing `SecretEntry` store; profile + capabilities in
  `PlatformSetting`. Credentials exchanged for short-lived scoped service JWTs
  (`windels.auth.service.ts`).
- **Authorization**: `requireCapability` middleware; protected ops (`ledger:write`,
  `wallet:write`, `settlement:write`, `payment_verification:override`, `admin:*`, …) are never
  grantable. Tenant + user + ownership are independently verified (`windels.auth.middleware.ts`).
- **Commerce APIs** (`windels.gateway.service.ts`): search, product, cart (single `CartSession`),
  checkout (authoritative totals via `order.service.createOrder`), payment methods
  (Geo-Billing/provider accounts), payment initiate + status (authoritative only — fake "paid"
  rejected), gift card validate/apply (WMPC gift-card ledger), orders, tracking, refund request,
  customer context. Prices/totals always from WMPC, never from the client.
- **Events** (`windels.events.service.ts` + `queue/windels.events.worker.ts`): reuses the existing
  BullMQ `events` queue; HMAC-signed delivery to `WebhookGateway` (`WINDELS_AI_OS`), idempotent,
  retry + backoff, audit rows in `WebhookInboundEvent`, admin replay.
- **Ops**: per-category rate limiting, request/correlation ids, `AuditLog`, standardized error
  contract, OpenAPI spec (`backend/docs/windels.openapi.yaml`). Verified: build + lint + 1083
  backend tests (28 WINDELS tests). Docs: `backend/docs/WINDELS_INTEGRATION.md`.

## 13c. Third-Party Gift Card Trading — Session 38

The separate card buyback/redemption module lives under `giftCardTrading.*`; it does not alter WMPC-native gift cards or the third-party gift-card sales marketplace. Its sole financial authority remains the existing `Wallet`/`WalletLedger` implementation (`creditWalletExactInTx` for settlement and immutable withdrawal/reversal entries). Customer beneficiary verification and payouts use Paystack/Flutterwave transfer adapters, while provider credentials use the existing encrypted `SecretEntry` vault. New trade, quote, status, webhook, reconciliation, verified-bank-account and withdrawal tables are additive and FORCE-RLS protected.

The provider boundary fails closed: issuance-only Reloadly cannot buy back or settle customer-submitted cards; generic REST capability flags default false; no brand/rate is seeded; quotes require the provider's exact current product code and a fresh rate; and the only wallet-credit trigger is a matched, final provider settlement reference/amount. No approved buyback contract, provider sandbox evidence, production credential or settlement approval was available at implementation time; all trade products/providers therefore remain disabled. Full mapping, migration/rollback, security, operational runbook and release limitations are in `GIFT_CARD_TRADING.md`.

## 13. File Map — Tenant Foundation (this session)

```
backend/src/config/database.ts                         # ALS + withTenantContext + GUCs
backend/src/middleware/tenant.middleware.ts             # X-Tenant-ID resolution
backend/src/middleware/databaseContext.middleware.ts    # ALS wrapper
backend/src/index.ts                                   # wiring (tenant → dbContext)
backend/prisma/migrations/20260811000000_tenant_rls_foundation/migration.sql  # 29 policies
backend/scripts/tenant-rls-verify.sql                  # operational verify/rollback
backend/tests/tenantIsolation.test.ts                  # foundation contracts
frontend/src/lib/tenantStorage.ts                      # wmpc_tenant_id constant + helpers
frontend/src/hooks/useTenant.ts                        # tenant hook
frontend/src/lib/api.ts                                # tenant header interceptor (modified)
GAP_ANALYSIS.md / RLS_DEPLOYMENT.md / ARCHITECTURE.md / PRODUCTION_READINESS.md / TEST_REPORT.md
```
