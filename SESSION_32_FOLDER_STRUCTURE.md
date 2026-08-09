# Session 32 — Production Hardening Pack — Folder/File Structure

**Global Rule Compliance:** structure shown before code. This session **extends** the existing systems — Session 30 Multi-Provider Payment & Geo-Billing Engine (Steps 17 gateway adapters reused), Session 29 Revenue Guardian (Agent OS Step 181 specialization), Session 31 Vendor Settlement Engine, Step 152 Notification Center, §16 BullMQ queue infra, Session 22 `deliveryFramework.releaseReadiness` 12-criteria gate — **no second payment/wallet/ledger/escrow/settlement/notification/messaging/event system, no new Part/Step numbers** (spec gaps 191–200 / 271–280 remain flagged, not invented).

Four vertical workstreams, each delivered backend + DB + frontend/ops together:

- **32.1 Real Provider Execution** — end-to-end wiring of the real Step 17 adapters (Paystack/Flutterwave/Stripe/PayPal/Blockonomics) into the Session 30 Payment Intent Engine: execution modes, provider-account sync, execute/confirm orchestration with idempotent attempts + failover, engine-level webhook gateway with signature verification + replay protection.
- **32.2 Financial Event Bus** — durable, idempotent, auditable domain-event layer connecting **Revenue Guardian ↔ Payment Intent Engine ↔ Vendor Settlement** (and future financial modules) over the existing notification/queue infrastructure; AI consumers only ever raise alerts/cases/recommendations — never touch ledger/escrow/refunds (AI_MUST_NOT unchanged).
- **32.3 Baseline DB Migration** — deterministic DDL generator + checked-in baseline migration for the full schema (637 → 638 models, 63+ enums) so `prisma migrate deploy` works in CI/staging/prod.
- **32.4 CI Release-Gate Pipeline** — codified 12-criteria production-readiness gate (extends Session 22 `releaseReadiness`) as a single local command + GitHub Actions workflow.

## 1. Backend — Prisma schema (additive, 637 → 638 models)

| Model | Purpose |
|---|---|
| `FinancialDomainEvent` | `event_key` unique (idempotent dedupe) — event_type, aggregate refs, tenant_id, payload, emitted_by (PAYMENT_ENGINE/SETTLEMENT_ENGINE/REVENUE_GUARDIAN/GIFT_CARD/WEBHOOK_GATEWAY), status RECEIVED/DELIVERED/PARTIAL/DEAD, deliveries JSON (per-consumer audit), attempts, last_error, occurred/delivered timestamps — the durable audit trail + replay source |

Appended at the end of `backend/prisma/schema.prisma`; all FK discipline preserved (no FK from existing tables to new); schema validated via WASM parser, client regenerated via stub-engine.

## 2. Backend — services

| File | Action | Key functions |
|---|---|---|
| `backend/src/services/paymentExecution.service.ts` | NEW (Session 30 engine module) | Pure: `PROVIDER_CAPABILITIES` (catalog per adapter), `executionMode` (LIVE/SANDBOX/UNAVAILABLE from adapter `isConfigured()`), `adapterForProvider`, `attemptKey`, `sandboxOutcome` (deterministic), `pickExecutionProvider` (geo-rule → smart score → failover exclusion), `webhookReferenceFor`. Prisma: `syncProviderAccounts` (idempotent upsert from env/capabilities), `executePaymentIntent` (state guard → routing → record attempt(idempotency) → adapter initialize/sandbox → REQUIRES_ACTION/PROCESSING), `confirmPaymentIntent` (adapter verify/sandbox → settle or fail), `processEngineWebhook` (signature verify → ingest dedupe → normalize → settle → mark processed → events emitted) |
| `backend/src/services/financialEvents.service.ts` | NEW | Pure: `FINANCIAL_EVENT_TYPES`, `eventKeyFor`, `routeEvent` (consumer matrix), `guardianReaction` (payment/settlement → alert/case/none), `settlementReaction` (succeeded payment → schedule settlement plan), `deliveryStatus`. Prisma: `registerFinancialConsumer`, `emitFinancialEvent` (dedupe by event_key → persist → dispatch → record deliveries), `replayFinancialEvent`, `listFinancialEvents`, `financialEventDashboard` (counts by status/type, DLQ, consumers) |
| `backend/src/services/financialEventConsumers.ts` | NEW | Default consumer registration (side-effect module imported once by app entry): `revenueGuardianConsumer` (failed/disputed/refunded/mismatch/held/reversed → leakage alerts, recommendations; customer risk signals — **never ledger/escrow/refund mutation**), `vendorSettlementConsumer` (payment_intent.succeeded w/ merchant/order → `createVendorSettlement` via existing engine), `revenueGuardianEmitters` wiring settlement.failed/held/reversed → guardian |
| `backend/src/services/paymentIntentEngine.service.ts` | EDIT (emit hooks only) | `updateIntentStatus` emits terminal/important transitions (`payment_intent.succeeded/failed/disputed/refunded`) through the bus; `createDispute` + `createReconciliation`/`createReconciliationCase` mismatch path emit `payment_intent.disputed` / `payment.reconciliation_mismatch` — payload carries customer/merchant/order/amount refs |
| `backend/src/services/vendorSettlement.service.ts` | EDIT (emit hooks only) | `approveSettlement`, `holdSettlement`, `releaseSettlement`, `completeTransfer`, `failTransfer`, `runDailySettlementJob` emit `settlement.*` events; every emit deduped by deterministic `event_key` |
| `backend/src/queue/queue.ts` | EDIT (additive) | `QUEUES.financialEvents = 'wmpc:financial-events'` + lazy `getFinancialEventQueue()` (same lazy pattern; async dispatch opt-in via `FINANCIAL_EVENTS_ASYNC`) |
| `backend/src/utils/baselineDdl.ts` | NEW (build tooling) | Pure DMMF → PostgreSQL DDL: `scalarTypeFor`, `columnDefaultFor`, `createTypeStatements`, `createTableStatement`, `indexStatements`, `foreignKeyStatements`, `buildBaselineSql(dmmf)` — deterministic ordering, `@map`/`@@map` aware, Prisma-type → PG type incl. `@db.*` native attributes |
| `backend/scripts/generate-baseline-migration.ts` | NEW | tsx runner — parses schema via WASM parser (`@prisma/internals`, offline), prints statement counts, writes `backend/prisma/migrations/000000000000_baseline/migration.sql` + `migration_lock.toml` |

## 3. Backend — controllers + routes

| File | Action | Surface |
|---|---|---|
| `backend/src/controllers/paymentExecution.controller.ts` + `routes/paymentExecution.routes.ts` | NEW | Under existing `/payment-intent-engine` mount: `POST /intents/:id/execute`, `POST /intents/:id/confirm`, `POST /providers/sync`, `GET /providers/execution` (mode matrix); engine webhook `POST /payment-intent-engine/webhooks/:provider` public with `express.raw` + signature verification (mirrors Step 17 pattern) |
| `backend/src/controllers/financialEvents.controller.ts` + `routes/financialEvents.routes.ts` | NEW | New mount `/financial-events`: `GET /` (filters), `GET /dashboard`, `GET /consumers`, `GET /:id`, `POST /:id/replay` — all `authenticate`, reads any staff role, replay ADMIN/SUPER_ADMIN |
| `backend/src/routes/index.ts` | EDIT | +3 mounts (`/payment-intent-engine` execution router merged, `/financial-events`); +1 side-effect import registering default consumers (`financialEventConsumers`) |

## 4. Frontend

| File | Action | Why |
|---|---|---|
| `frontend/src/components/financialEvents/FinancialEventBus.tsx` + `frontend/src/app/financial-events/page.tsx` | NEW | Financial event flow monitor: dashboard tiles (events by status/type, DLQ count), flow diagram (Payment Engine → Bus → Guardian/Settlement), event table w/ filters, per-event delivery detail + admin replay button, consumer registry status — same client-side token-fetch pattern as the Session 29/30/31 pages |

## 5. CI / ops

| File | Action |
|---|---|
| `scripts/release-gate.mjs` | NEW — codifies the 12 enterprise criteria: (1) API contract: schema parses, route-mount floor; (2) additive migrations: baseline exists/regenerates identically + lock file; (3) security gates: lint pass + helmet/rate-limit present + tracked-file secret scan; (4) AI safety: `AI_MUST_NOT`/`permissionGuard` intact + suite pass; (5) performance/build: backend tsc + frontend build succeed, bundle-budget scan; (6) WCAG: attestation present in readiness doc; (7) DR validation: DR/backup docs + models present; (8) observability: health/observability surfaces present; (9) docs updated; (10) compliance evidence: GAP_ANALYSIS/PRODUCTION_READINESS/TEST_REPORT present; (11) runbooks/ops docs present; (12) release attestation: tracker + arch log updated for current session. Prints matrix, exits non-zero on fail |
| `.github/workflows/release-gate.yml` | NEW — PR + push(main): node 20, npm cache, install both apps, prisma generate (offline fallback), `node scripts/release-gate.mjs` |
| `RELEASE_GATE.md` | NEW — criteria ↔ automation mapping, local usage, CI behavior, attestation model for manual criteria |
| `backend/package.json` + root `package.json` | EDIT — `db:migrate:baseline` script; root `gate` script |

## 6. Tests

| File | Tests |
|---|---|
| `backend/tests/session32.test.ts` | ~15 — execution: `executionMode` LIVE/SANDBOX/UNAVAILABLE, capabilities coverage (all 5 adapters), `pickExecutionProvider` (geo-priority > score > failover; succeeded never retried), `attemptKey`/`sandboxOutcome` determinism, `webhookReferenceFor` extraction. Events: `eventKeyFor` determinism, `routeEvent` matrix (succeeded→settlement+guardian, failed→guardian, disputed→guardian, settlement.failed/held/reversed→guardian), `guardianReaction` thresholds + AI-never-acts-on-ledger, `settlementReaction` plan, `deliveryStatus` aggregation. Migration: `scalarTypeFor` map, `columnDefaultFor` (now()/enum/list/dbgenerated), full-schema `buildBaselineSql` (≥637 CREATE TABLE / ≥63 CREATE TYPE, `financial_domain_events` present, `payment_intents.intent_key` UNIQUE, FK cascade preserved). Gate: registry exposes exactly 12 criteria |

## 7. Docs

| File | Action |
|---|---|
| `SESSION_32_FOLDER_STRUCTURE.md` | NEW (this file) |
| `FINANCIAL_EVENT_BUS.md` | NEW — event catalog, flow diagrams, idempotency/replay, AI-control guarantees, API surface, tests |
| `RELEASE_GATE.md` | NEW |
| `PAYMENT_INTENT_ENGINE.md` | EDIT — Session 32 addendum: execution wiring, modes, webhook gateway route, event emissions |
| `VENDOR_SETTLEMENT_ENGINE.md` | EDIT — Session 32 addendum: event emissions + bus consumers |
| `SESSION_TRACKER.md` / `ARCH_DECISION_LOG.md` | EDIT — Session 32 entry (CLAUDE.md §7 full format) |
