# Session 31 — Automatic Vendor Settlement & Bank Transfer Engine — Folder/File Structure

**Global Rule Compliance:** structure shown before code. Extends the Session 30 payment engine + Session 26 settlement engine + VendorProfile/Wallet/Ledger/Escrow/Webhook/Revenue Guardian/Notification — **no second settlement/wallet/ledger/bank/webhook/payout system.**

## 1. Backend — Prisma schema (additive, 630 → 637 models)

| Model | Purpose |
|---|---|
| `VendorSettlementAccount` | vendor_id unique — legal business name, settlement currency, bank country/name/identifier/holder (tokenized), verification status, provider connection |
| `VendorSettlementRule` | tenant+category+product_type unique — delay, trigger, min/max, frequency, holding period, risk/dispute/refund holds, manual review (configurable without code) |
| `VendorSettlement` | settlement_ref unique — gross → wmpc_fee → processing_fee → affiliate_commission → tax → refund/other adjustments → net, currency + settlement currency + FX, eligibility_checks JSON, 11-state machine, hold reason, paid_at |
| `BankTransferInstruction` | transfer_ref + idempotency_key unique — provider, provider_transfer_id, vendor, amount, currency, bank destination, 7-state machine, timestamps |
| `SettlementBatch` | batch_ref unique — settlement_ids, provider, currency, total, BUILDING/SUBMITTED/COMPLETED/FAILED |
| `SettlementFundsCheck` | settlement-bank available vs required, sufficient flag, checked_at |
| `SettlementAuditEntry` | actor SYSTEM/ADMIN/AI/REVENUE_GUARDIAN, action (18 types), detail, timestamps |

All tenant-scoped. Schema valid via WASM parser ✅ (stub-engine), client generated.

## 2. Backend — service + controller + routes

| File | Action | Key functions |
|---|---|---|
| `backend/src/services/vendorSettlement.service.ts` | NEW | Pure: `SETTLEMENT_STATUSES`/`TRANSFER_STATUSES`/`SETTLEMENT_TRANSITIONS` + `settlementState`, `settlementDelayFor` (Food/Digital T+1, Physical T+7, product-type overrides, custom), `eligibilityCheck` (12-gate), `netSettlementFromLedger` (never wallet subtraction), `settlementDueDate`, `transferIdempotency` (never double-pay; reversed → review), `batchGroup`, `fundsSufficient`, `convertCurrency` (explicit FX), `providerBankRouting`, `riskHoldReasons` (9), `retryPolicy`. Prisma: upsertSettlementAccount, upsertSettlementRule, createVendorSettlement, checkEligibility, approveSettlement, createTransferInstruction (idempotency-guarded), submitTransfer, completeTransfer (ledger payout), failTransfer, hold/releaseSettlement, createBatch/submitBatch, recordFundsCheck, runDailySettlementJob, settlementDashboard, listAudit. |
| `backend/src/controllers/vendorSettlement.controller.ts` + `routes/vendorSettlement.routes.ts` + mount | NEW | `/vendor-settlements` — 22 routes; payout/approval/admin writes ADMIN/SUPER_ADMIN |

## 3. Frontend

| File | Action | Why |
|---|---|---|
| `frontend/src/components/vendorSettlement/VendorSettlementEngine.tsx` + `app/vendor-settlements/page.tsx` | NEW | Rules panel (category selector → T+N + net calc), vendor dashboard (available/pending/next/last), settlement list with eligibility → approve → transfer → submit → complete/fail flow, transfer state machine, risk holds, funds check, batches, admin control center |

## 4. Tests + Docs

| File | Action | Why |
|---|---|---|
| `backend/tests/session31Expanded.test.ts` | NEW | 11 tests: default rules (Food/Digital T+1, Physical T+7), product-type overrides + custom rules, due-date math, 12-gate eligibility, net-from-ledger incl. refunds, transfer idempotency (double-pay prevention + reversed review + failed retry), settlement state machine, funds sufficiency + explicit FX, risk holds, retry policy, multi-provider bank routing |
| `VENDOR_SETTLEMENT_ENGINE.md` | NEW | Engine spec: rules, eligibility, calculation, transfer pipeline, state machines, webhook reconciliation, funds checks, batching, daily job, holds, integrations, security |
| `SESSION_31_FOLDER_STRUCTURE.md` | NEW | This file |
| `SESSION_TRACKER.md` / `ARCH_DECISION_LOG.md` / `TEST_REPORT.md` | EDIT | Session 31 entries |

## Verification (final)

- `cd backend && npm run build` — tsc ✅
- `cd backend && npm test` — **654 passing (59 files)**, +11 new
- `cd frontend && npm run build` — Next build ✅ (**155 static pages** incl. `/vendor-settlements`)
- `npm run typecheck` + `npm run lint` (root) ✅
