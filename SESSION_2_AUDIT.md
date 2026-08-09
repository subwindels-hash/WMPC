# WMPC SESSION 2 — DEEP AUDIT (Payments, Escrow & Wallet, Steps 6–10)

**Audit date:** 2026-08-08 · **Method:** repository-only verification (no trust in tracker/spec claims) · **Spec source:** `CLAUDE (1).md` §Session 2 · **Predecessor:** Session 1 🟢 CERTIFIED (`SESSION_1_AUDIT.md`)

---

## 1. Specification

**Steps 6–7:** Escrow system, payment protection, order settlement logic. Workflow: payment → funds held in escrow ledger → order fulfilled/confirmed → funds released (auto or manual admin override). Background jobs: **escrow release scheduler**, **failed-delivery refund trigger**.
**Steps 8–9:** Digital wallet, **double-entry ledger accounting (every transaction has credit + debit entries)**, immutable/tamper-proof transaction logs, transaction metadata (type, reference, timestamp, correlation ID), **balance reconciliation**.
**Step 10:** Fraud detection engine — real-time scoring, multi-account detection (device/IP), **gift card abuse detection**, **fake vendor detection**, admin review queue (approve/reject/investigate).
**Critical rule:** extend the existing Session 1 dashboard shells with escrow ledger views, wallet balances, fraud-review queues — not new dashboards.

## 2. Existing Implementation (verified)

| Surface | Evidence |
|---|---|
| Schema | `orders`, `order_items`, `order_status_history`, `escrow_ledger` + `escrow_events` (append-only), `wallets`, `wallet_ledger` (unique `reference`, Decimal(12,2)), `fraud_alerts`, `fraud_rules`, `device_fingerprints` — all indexed, FK'd ✅ |
| Backend | `wallet.service.ts` (302), `escrow.service.ts` (353), `fraud.service.ts` (398), `order.service.ts` (294) + 4 controllers + routes mounted `/orders`, `/escrow`, `/wallet`, `/fraud` (all authenticated; admin surfaces `requireRoles(ADMIN, SUPER_ADMIN)`, one SUPER_ADMIN-only escrow action) ✅ |
| Checkout flow | `createOrder` → WALLET path: `payFromWallet` + `holdInEscrow` inline ✅; status machine with valid-transition guard + history + audit ✅ |
| Jobs | `escrowRelease.job.ts` (atomic `$transaction` per release), `fraudScan.job.ts` (multi-device / high-value-order / rapid-deposit sweeps) — **exist on disk** |
| Fraud core | `calculateFraudScore` (device/IP/velocity/age/history), `evaluateAndAlert`, review queue service (`resolveFraudAlert`: APPROVED/REJECTED/ESCALATED/RESOLVED → auto-suspend + wallet freeze + audit), rules seeded in `seed.ts` ✅ |
| Frontend | Admin dashboard `#escrow` tab (`EscrowLedger`), `#fraud` tab (`FraudReviewQueue` + `FraudDashboard`), user `/wallet` page ✅ |

## 3. Missing

1. **Double-entry ledger (Steps 8–9).** `wallet_ledger` rows are single-sided; `payFromWallet` debits the customer with no contra credit leg anywhere; `fundWallet` credits with no source debit. No balanced-transaction invariant exists.
2. **Balance reconciliation (Steps 8–9).** No recompute-from-ledger / drift-report capability anywhere.
3. **Escrow release scheduler wiring.** `runEscrowReleaseJob` is never referenced by `index.ts`/`queue.ts` — dead code.
4. **Fraud scan scheduler wiring.** `runFraudScanJob` — same, dead code.
5. **Failed-delivery refund trigger (Steps 6–7).** Does not exist at all.
6. **Gift card abuse detection (Step 10).** `GIFT_CARD_ABUSE` enum value exists; no detection code path ever creates one (GiftCard/GiftCardRedemption models exist from Session 25 — unscanned).
7. **Fake vendor detection (Step 10).** `FAKE_VENDOR` enum value exists; no vendor-side detection signals.
8. **Escrow "is paid" precondition.** `holdInEscrow` comment says "verify order exists and is paid" — code checks existence only; escrow can be held on PENDING/CANCELLED orders.
9. **Unfreeze escrow.** `freezeEscrow` exists; FROZEN escrows can never again be released (release only accepts HELD/PARTIALLY_RELEASED) → funds permanently lockable with no release recovery.
10. **Order idempotency.** `order_number` = date + 4-digit random (collision-prone); no client idempotency key → client retry after a timeout creates duplicate orders → duplicate money movements (§20 violation).

## 4. Broken

1. **Double-pay race in `releaseEscrow`** — status check outside any transaction; two concurrent calls both see HELD → both credit the vendor. The multi-write sequence (escrow update, vendor wallet update, ledger row, customer pending decrement, audit) is **not atomic** — a mid-sequence crash marks escrow RELEASED without crediting the vendor.
2. **Double-refund race in `refundEscrow`** — same pattern.
3. **Non-atomic wallet ops** — `fundWallet`/`withdrawFromWallet` create the ledger row and update the balance in separate unguarded writes (no `$transaction`); crash = ledger/balance divergence.
4. **TOCTOU stale-balance math everywhere** — balance is read, arithmetic done in JS, then written back (`payFromWallet` even does this *inside* a `$transaction` but with values read *before* it) → concurrent requests double-spend.
5. **Checkout ordering** — wallet debit happens **before** `holdInEscrow`; if escrow insert throws (e.g. `ESCROW_EXISTS`), customer is debited with no escrow record.
6. **Alert spam** — `evaluateAndAlert` has no open-alert dedup; every scan cycle above threshold creates another alert for the same user/signal.
7. **Job silently strands funds** — `escrowRelease.job` skips vendors without a wallet with no error/event, leaving escrow HELD forever, invisible.
8. **Replay handling** — duplicate external `reference` on `fundWallet` surfaces as raw 500 (unique constraint) instead of an idempotent replay response.

## 5. Mixed Up
None structural. `commission.service` seam inside escrow release is the documented Step 22 integration (post-release, never-throw) — correctly layered, not Session-2-owned logic.

## 6. Duplicate
None. Session 30/31 payment/settlement engines are the roadmap's deeper evolution of these flows (§26 early-valid rule): Session 2 remains the owner of wallet/escrow/ledger primitives those engines consume.

## 7. Dependency Problems
None blocking. GiftCard/GiftCardRedemption models (Session 25) and Dispute/Refund models (Sessions 7–8) already exist for the Step 10 / refund-trigger integration points.

## 8. Integration Problems
- **Jobs never registered** in `startWorkers()` (only notification/financial-events/subscription/event workers are) — the Steps 6–7/10 "background job" spec line is functionally absent in production.
- Checkout wallet→escrow sequencing (Broken #5).
- Fraud scans never feed gift-card or vendor-signal paths (Missing #6/#7).

## 9. Security Problems
- RBAC + audit present on all admin surfaces ✅; zod validation on wallet/order controllers ✅.
- `performed_by: 0` system sentinel is hacky but consistent.
- No open-alert dedup enables noise-flooding the review queue (availability concern).

## 10. Data Problems
- Money representation correct: `Decimal(12,2)` everywhere; `wallet_ledger.reference` unique = idempotency anchor ✅.
- No drift-detection between `wallets.balance` and Σ(`wallet_ledger`) (reconciliation gap).
- No `idempotency_key` on `orders`.

## 11. API Problems
`fundWallet` replay → 500 (should be 200 idempotent); order create has no idempotency contract; (pagination/limits otherwise sane).

## 12. Frontend Problems
Escrow/fraud/wallet UIs exist on the correct Session 1 shells ✅; FROZEN escrows have no admin "unfreeze" recovery affordance (blocked by Missing #9 — backend first).

## 13. Testing Problems
**Zero direct tests** for `wallet.service`, `escrow.service`, `fraud.service`, `order.service` — the platform's financial core is the least-tested surface in the repo (services inline all arithmetic with no pure seams).

## 14. Deep Batch 2 Decision

# **YES — Deep Batch 2 required.**

Scope (strictly Session-2-owned — nothing pushed to later sessions):
1. Atomic, race-proof wallet mutations (conditional guarded updates + `$transaction`), idempotent reference replay.
2. Atomic, race-proof escrow release/refund (conditional status transition inside one transaction), paid-precondition on hold, unfreeze recovery path.
3. Checkout reordering (escrow-first for wallet payments).
4. Order `idempotency_key` (schema + controller) + stronger order-number entropy.
5. Ledger integrity kit: pure balance/transition/score helpers + balance reconciliation (drift-report, never auto-mutating) + double-entry contra-leg recording convention via metadata linkage (paired reference `…:A`/ counterpart rows where counterpart is a wallet — documented boundary: platform-side liability legs are represented by escrow ledger + settlement engines, not fabricated accounts).
6. Worker registration: escrow lifecycle worker (release + **failed-delivery refund trigger** — conservative: freeze + event + audit, refund execution remains Session 8's surface) + fraud scan worker, in `startWorkers()` per existing worker pattern.
7. Fraud completion: open-alert dedup, gift-card-abuse scan, fake-vendor scan (pure signal functions, DB-backed scanners).
8. Job refactor onto hardened service (DRY), stranded-funds visibility (error event + console).
9. Tests: `session2.test.ts` — pure-helper coverage of every repaired invariant.
10. Docs: this file + tracker + CLAUDE (1).md + ADL entry; full gate must remain 12/12.

---

## CERTIFICATION (2026-08-08) — 🟢 CERTIFIED

All Deep Batch 2 items delivered. Validation: tsc 0 errors (both apps) · ESLint 0 errors · **746/746 tests (63 files, +24)** · backend build ✅ · frontend typecheck ✅ · baseline migration regenerated + drift check ✅ · **release gate 12/12 PASS**. Records: `SESSION_TRACKER.md` certification entry · `CLAUDE (1).md` addendum · `ARCH_DECISION_LOG.md` Session 2 entry · `TEST_REPORT.md` append. **STOP per directive — Session 3 begins only on command.**
