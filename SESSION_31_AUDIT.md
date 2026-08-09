# SESSION 31 — AUDIT

**Session:** Session 31 — Automatic Vendor Settlement & Bank Transfer Engine
**Date:** 2026-08-09
**Method:** Verify the S31-era engine claims against the repo: 7 models (VendorSettlementAccount, VendorSettlementRule, VendorSettlement, BankTransferInstruction, SettlementBatch, SettlementFundsCheck, SettlementAuditEntry), `vendorSettlement.service.ts` (rules, 12-gate eligibility, net-from-ledger, transfer idempotency, 11-state machine, funds checks, FX, provider bank routing, risk holds, retry policy, daily job), the `/vendor-settlements` API, the FE engine, and VENDOR_SETTLEMENT_ENGINE.md — with the money doctrine applied to every transition.

---

## 1. Specification

From `ARCH_DECISION_LOG.md` (Session 31 entry) + `VENDOR_SETTLEMENT_ENGINE.md`: configurable per-category/product-type settlement rules (Food/Digital T+1, Physical T+7, triggers, min/max, holds, manual review — changeable by admins without code); **12-gate eligibility before any payout enters the queue** (payment succeeded · reconciled · order completed · escrow satisfied · no active refund · no dispute · no fraud hold · no compliance hold · vendor active · bank verified · payout valid · taxes calculated · ledger balanced · amount positive — failed settlements → REQUIRES_REVIEW, never auto-paid); net derived from the authoritative ledger (**never wallet subtraction**); `transferIdempotency` (COMPLETED/SUBMITTED/PROCESSING refuse a second transfer, REVERSED → manual review, FAILED/CANCELLED → retry); a failed transfer never marks the vendor paid; `fundsSufficient` prevents overdrafts; `convertCurrency` explicit FX (never silent); `providerBankRouting` multi-provider selection; `riskHoldReasons` (9 codes) never overridden by the default schedule; `retryPolicy`; `runDailySettlementJob` finds due settlements, **validates, groups, creates transfer instructions, submits, monitors, reconciles, notifies vendors**; SettlementBatch with individual per-vendor records + transfer references; SettlementAuditEntry (SYSTEM/ADMIN/AI/REVENUE_GUARDIAN, 18 actions); Revenue Guardian monitors pending settlements / failed-delayed-reversed transfers (AI never forces transfers).

## 2. Existing Implementation (verified from repo)

| Surface | Verified state |
|--------|----------------|
| Rules + delays | ✅ `settlementDelayFor` (Food/Digital T+1, Physical T+7, product-type overrides, custom rules) + `settlementDueDate` pure; `upsertSettlementRule` tenant×category×product-type unique |
| Net math | ✅ `netSettlementFromLedger` (gross − wmpc/processing/affiliate/tax − adjustments; rounded; never wallet subtraction) |
| 12-gate eligibility | 🟡 vacuous — see §4.1 |
| Daily job | 🟡 check-only with fake gates — see §4.2 |
| Transfer lifecycle | 🟡 unguarded fail/submit/create + P2002 → see §4.3/§4.4 |
| Payout ledger | ✅ (S30 DB2) guarded claims + canonical `debitWalletInTx` in one tx — never double-payable, never fabricated |
| Idempotency | ✅ `transferIdempotency` + unique `idempotency_key` (TRF-{settlement_ref}) + unique `transfer_ref`; P2002 → 409 after DB2 |
| State machine | ✅ 11-state `SETTLEMENT_TRANSITIONS`/`settlementState`; DB2 makes `checkEligibility` respect it |
| Funds checks | ✅ `fundsSufficient` + SettlementFundsCheck records + completion-time wallet-debit guard (hard overdraft stop) |
| FX / routing / risk / retry / batch | 🟡 dead/broken seams — see §4.5 |
| Audit + bus | ✅ SettlementAuditEntry; deterministic `stl:`/`trf:`/`dailyjob:` keys; feature-control holds (423); guardian alerts/recommendations only |

## 3. Missing

None blocking after Deep Batch 2. Docketed (owned): per-provider operating windows for the daily job; the spec's "submits" step remains human (the job queues instructions; money moves on admin submit+complete — the safe split); FE demo completion now requires a verified settlement account + funded vendor wallet (honest — refuses to pay money not in the books).

## 4. Broken

Deep Batch 2 was **required** — eight 🟡 findings, all repaired:

1. **🟡 The 12 gates were vacuous.** `checkEligibility` and `runDailySettlementJob` defaulted every flag to `true` (`flags.payment_succeeded ?? true`, all-true daily-job set) — any due PENDING settlement became ELIGIBLE with zero verification. *Repaired:* `deriveEligibilityFlags` derives real state (order status; intent status; escrow RELEASED; active refunds; open disputes; mismatched reconciliations; vendor account ACTIVE; bank account VERIFIED + payout-valid; wallet balance ≥ net; net > 0); gates with no authoritative source (fraud/compliance holds, taxes-calculated) derive **false** → REQUIRES_REVIEW until a human confirms (fail-closed, never auto-paid); explicit admin flags override via pure `resolveEligibilityFlags`; status writes are state-machine-validated guarded claims (REQUIRES_REVIEW→PENDING re-queue is the legal path; APPROVED can never be demoted).
2. **🟡 The daily job never created transfer instructions.** Spec: "validates, groups, creates transfer instructions, submits, monitors, reconciles, notifies vendors". The job only marked eligibility (with fake gates). *Repaired:* for due APPROVED settlements (already human-approved) it queues the bank transfer instruction via `createTransferInstruction`; summary/event gain `transfers_created`.
3. **🟡 `failTransfer` could fail a COMPLETED transfer.** After the payout ledger debit, an admin call could flip the transfer COMPLETED→FAILED and the settlement COMPLETED→FAILED — "unpaying" a paid settlement in the books. *Repaired:* guarded claim — only in-flight (SUBMITTED/PROCESSING) transfers may fail (409 otherwise); settlement TRANSFER_CREATED/PROCESSING → FAILED guarded.
4. **🟡 Unguarded transfer lifecycle.** `submitTransfer` plain-updated (double-submit possible); `createTransferInstruction` had a check-then-create TOCTOU on the idempotency key (concurrent creation → raw P2002 500) and an unguarded APPROVED→TRANSFER_CREATED write. *Repaired:* guarded claims (CREATED→SUBMITTED; APPROVED→TRANSFER_CREATED) + P2002→409 DUPLICATE_TRANSFER.
5. **🟡 Dead/broken seams.** `providerBankRouting`, `riskHoldReasons`, `retryPolicy`, `convertCurrency`, `batchGroup` had zero production callers — and `batchGroup` was broken (pushed `1` then discarded ids). *Repaired:* `providerBankRouting` wired into transfer creation (S30 ProviderAccount catalog + live health, fallback BANK_TRANSFER; provider optional on the route); `riskHoldReasons` into hold reasons (optional `riskFlags`); `retryPolicy` into failTransfer (backoff + cap recorded in audit/event); `convertCurrency` into settlement creation (optional `settlementCurrency`/`exchangeRate` → `settlement_currency`/`exchange_rate`, never silent); `batchGroup` fixed (real ids) and wired into `createBatch` (validation + group audit).
6. **🟡 State-machine bypass in eligibility writes.** `checkEligibility` wrote ELIGIBLE/REQUIRES_REVIEW unconditionally (could demote an APPROVED settlement; REQUIRES_REVIEW→ELIGIBLE isn't a legal edge). *Repaired:* §4.1's guarded, machine-validated writes.

*(Carried from S30 DB2, closed as this engine's own surface:* the fabricated `wallet_id: 0` payout ledger row + unguarded double-complete → guarded claims + real `debitWalletInTx` in one transaction.*)*

## 5. Mixed Up

- **"Gate that passes by default" vs "gate"** — an eligibility check that fills missing evidence with `true` is a rubber stamp. Evidence must be derived; absence of evidence must fail closed.
- **"Failed transfer" vs "reversal"** — failure is directional: only in-flight transfers fail; a paid transfer can only be reversed by a controlled process, never silently un-failed.
- **"Pure helper" vs "shipped behavior"** — a spec-claimed decision table with no registered caller is documentation; the audit treats it as a defect and wires it.

## 6. Duplicate

**None created.** Bank routing reads the S30 `ProviderAccount` catalog + live health (one provider system — no second catalog); the payout uses the canonical `debitWalletInTx` primitive; the bus is the existing S32 Financial Event Bus; no second settlement/wallet/ledger/bank/webhook system. The withdrawal-vs-settlement double-payout concern is **closed by design**: the derived `ledger_balanced` gate + the completion-time debit guard make a second payout impossible (a withdrawal merely blocks the payout until funds exist).

## 7. Deep Batch 2 — Pure-Helper Tests Added

`backend/tests/session31Deep.test.ts` (10 pure tests, DB-free): `resolveEligibilityFlags` (explicit override, empty = derived fail-closed, full admin confirmation), `batchGroup` (real ids preserved, multi-group, defaults), `retryPolicy` (backoff progression + cap), `fundsSufficient` (shortfall), `convertCurrency` (explicit FX, same-currency passthrough), `providerBankRouting` (best-provider pick, null fallback).

## 8. Validation (all PIPESTATUS-verified)

backend `tsc` 0 errors · backend ESLint 0 errors · frontend `tsc` 0 errors · frontend ESLint 0 errors (1 pre-existing non-blocking font warning) · backend build ✅ · frontend build ✅ (**158 static pages**) · **998/998 tests in 92 files (+10)** · baseline migration drift-check ✅ (652 tables · 68 enums · 5,424 columns · 328 uniques · 644 indexes · 266 FKs — unchanged, no schema change) · **release gate 12/12 PASS** (`npm run gate`).

## 9. Certification

**Session 31 — Automatic Vendor Settlement & Bank Transfer Engine — CERTIFIED 🟢** (2026-08-09). Deep Batch 2 required and executed (8 repairs). Tracker row + `CLAUDE (1).md` addendum + `ARCH_DECISION_LOG.md` entry + `TEST_REPORT.md` lineage appended. Money doctrine held: every payout transition is a guarded conditional claim + immutable ledger row in one transaction; deterministic unique references; 409 = retry signal; no fabricated ledger rows remain (`wallet_id: 0` grep clean); unverifiable gates fail closed — never auto-paid.
