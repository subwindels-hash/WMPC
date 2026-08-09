# Session 29 — AI Revenue Guardian Module — Folder/File Structure

**Global Rule Compliance:** structure shown before code. Built as an extension of the existing WMPC financial/comms/AI/workflow/tenant systems — no duplicate financial, payment, wallet, customer, communication, AI-employee, workflow, or reporting system.

## 1. Backend — Prisma schema (additive, 608 → 619 models)

| Model | Purpose |
|---|---|
| `CustomerRevenueProfile` | customer_id unique — orders/invoices/paid/unpaid/outstanding/credit limit/credit score/avg delay/payment+collection history/account manager/AI employee/promises/broken promises/risk score+level/recovery status/LTV/revenue at risk (extends existing customer — no duplicate profile) |
| `RevenueRecoveryCase` | case_number unique — invoice/order refs, outstanding, days overdue, aging bucket, risk, AI + human assignees, communication + escalation history, 10-status machine, recovery amount |
| `PaymentPromise` | promised amount/date, notes, created_by/type (AI/HUMAN), AI employee, account manager, AI confidence, 5-status machine, fulfilled/broken timestamps |
| `RevenueRiskFactor` | explainable risk factors (profile/case scoped, weight, detail) |
| `RevenueLeakageAlert` | 10 anomaly types, severity, status OPEN/INVESTIGATING/RESOLVED — investigations never alter financial records |
| `RevenueGuardianActivity` | audit trail — actor type (AI/HUMAN/SYSTEM)/id, action, detail, result, workflow_id, timestamp |
| `RevenueCollectionForecast` | period/granularity (DAILY/WEEKLY/MONTHLY) — expected collections, at risk, recovery probability, bad debt, cash-flow impact |
| `RevenueAgingSnapshot` | period × bucket (CURRENT/1_30/31_60/61_90/91_120/120_PLUS) amount + count |
| `RevenueGuardianConfig` | per-tenant collection policies, risk thresholds, reminder schedule, contact frequency limits, escalation rules, payment-plan rules |
| `RevenueRecommendation` | title/detail/recommended action/expected recovery min-max/confidence/priority/is_estimate |
| `RevenueExecutiveSummary` | period — summary JSON + report refs, cited answers |

All tenant_id-scoped for multi-company isolation. Schema valid via WASM parser ✅ (stub-engine), client generated.

## 2. Backend — service + controller + routes

| File | Action | Key functions |
|---|---|---|
| `backend/src/services/revenueGuardian.service.ts` | NEW | Pure: `REVENUE_EMPLOYEES` (8), `AI_MAY`/`AI_MUST_NOT`, `CASE_STATUSES`/`PROMISE_STATUSES`/`AGING_BUCKETS`, `agingBucket`, `riskScoreFor` (0–100 + level + primary factors), `promiseStatus`, `expectedRecovery` (labeled estimate), `recoveryRate`, `collectionSuccessRate`, `forecastCollections`, `leakageSeverity`, `nextContactTiming` (frequency limits), `permissionGuard` (AI may/must-not + human approval), `routeToRevenueEmployee` (customer-care handoff), `recommendAction`, `executiveAnswer` (cited). Prisma: `registerRevenueWorkforce` (8 AiAgent configs + permissions), `upsertCustomerProfile`, `updateCustomerRisk`, `createRecoveryCase`, `updateCaseStatus`, `createPromise`, `monitorPromises`, `recordActivity`, `createLeakageAlert`/`resolve`, `upsertForecast`, `recordAgingSnapshot`, `upsertConfig`, `createRecommendation`, `createExecutiveSummary`, `dashboardSnapshot`. |
| `backend/src/controllers/revenueGuardian.controller.ts` + `routes/revenueGuardian.routes.ts` + mount | NEW | `/revenue-guardian` — 27 routes; sensitive writes ADMIN/SUPER_ADMIN |

## 3. Frontend

| File | Action | Why |
|---|---|---|
| `frontend/src/components/revenueGuardian/RevenueGuardian.tsx` + `app/revenue-guardian/page.tsx` | NEW | Executive dashboard (outstanding/overdue/at-risk/recovered/recovery rate), AI workforce (8 employees register), explainable risk engine with primary factors + aging bucket, AI permission matrix (may/must-not), recovery cases + promise monitor, leakage detection, AI recommendation with labeled estimate, executive Q&A |

## 4. Tests + Docs

| File | Action | Why |
|---|---|---|
| `backend/tests/session29Expanded.test.ts` | NEW | 13 tests per the spec's testing requirements: revenue detection (aging boundaries, risk scoring levels + explainability), AI recovery (promise status, labeled estimates, rates, forecast, contact timing), financial integration (permissionGuard escrow/refund/ledger, leakage severity), AI (8-employee registry, intent routing, recommendations, executive answers) |
| `REVENUE_GUARDIAN.md` | NEW | Module spec: architecture, capabilities, permissions, promises, risk, leakage, forecasting, exec Q&A, tenant isolation, auditability, customer-care handoff |
| `SESSION_29_FOLDER_STRUCTURE.md` | NEW | This file |
| `SESSION_TRACKER.md` / `ARCH_DECISION_LOG.md` / `TEST_REPORT.md` | EDIT | Session 29 entries |

## Verification (final)

- `cd backend && npm run build` — tsc ✅
- `cd backend && npm test` — **630 passing (57 files)**, +13 new
- `cd frontend && npm run build` — Next build ✅ (**153 static pages** incl. `/revenue-guardian`)
- `npm run typecheck` + `npm run lint` (root) ✅
