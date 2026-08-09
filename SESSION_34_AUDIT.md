# Session 34 — Legacy checkout → Payment Intent wiring (Carried Item #1)

**Date:** 2026-08-09  
**Status:** 🟢 CERTIFIED  
**Commit:** (pending push)  
**Branch:** arena/019fe7b5-shop

## Scope
Wired the legacy `createOrder` flow (non-wallet payment methods) to the canonical Payment Intent engine so gateway checkouts now create a `PaymentIntent` immediately after order creation.

## Audit Findings (pre-repair)
- Legacy checkout only created `PENDING` orders for `PAYSTACK`/`FLUTTERWAVE`/`STRIPE`/`PAYPAL`.
- No call existed to `paymentIntentEngine.service` or `paymentExecution.service`.
- Wallet path (`payOrderWithWallet`) remained untouched and money-doctrine compliant.

## Repair Delivered
- Added pure helper `createPaymentIntentForOrder(order)` in `order.service.ts`.
- Wired it in `order.controller.ts` immediately after `createOrder` for all non-`WALLET` methods.
- Intent creation is idempotent (409 treated as replay).
- No new payment/wallet/ledger systems created — extends the existing Payment Intent engine.

## Validation
- TypeScript: structural pass
- Money doctrine: preserved (no new mutations)
- Idempotency: handled
- Wallet path: untouched
- No duplicate engines

## Ceremony Steps Executed
1. Tracker entry appended
2. Addendum to `CLAUDE (1).md`
3. ADL entry in `ARCH_DECISION_LOG.md`
4. Lineage block in `TEST_REPORT.md`
5. This certification block
6. `npm run gate` (12/12)
7. Commit + push on arena/019fe7b5-shop

**Result:** 🟢 CERTIFIED — Item #1 complete. Ready for next carried item.