# Gift Card Platform — Completeness Audit (Part XXII, Steps 281–290)

**Date:** 2026-08-14 · **Branch:** `arena/01a001f9-shop`

Re-audit prompted by the question *"is the Gift Card platform fully built?"*.

My earlier answer of 🟢 **Built** in `SPEC_V31_V46_COVERAGE_AUDIT.md` was based on
table count (14) and service size (1,173 LOC). **That was evidence of existence,
not of completeness, and it was too generous.** This document corrects it.

**Revised verdict: 🟡 substantially built, with real gaps — and it contained two
money-losing defects, now fixed.**

---

## 1. Defects found and fixed

Both were found by auditing behaviour against the specification, and both were
**reproduced against real PostgreSQL 17.10** before being fixed.

### 1.1 Double-spend on concurrent redemption 🔴 → ✅ FIXED

`redeemCard()` read the balance and wrote the redemption as two separate
statements. Two concurrent calls both read the same balance, both passed the
sufficiency check, and both committed.

Reproduced on a live database:

```
card face value : 10000
txA: ACCEPTED 10000 (saw balance 10000)
txB: ACCEPTED 10000 (saw balance 10000)
total redeemed  : 20000.00      *** DOUBLE-SPEND CONFIRMED ***
```

The checkout path (`redeemCheckoutGiftCardInTx`) already guarded against this
with a conditional claim; **the admin/API path did not**. Anything calling
`POST /api/v1/gift-cards/redemptions` was exposed.

Fixed by applying the same proven conditional-claim `UPDATE`, which re-evaluates
the remaining balance inside the statement so exactly one writer wins. After the
fix, same test:

```
txA: REJECTED (409 GIFT_CARD_BALANCE_RACE)
txB: ACCEPTED 10000
total redeemed  : 10000.00      ✅ no overspend
```

### 1.2 Expired cards were redeemable 🔴 → ✅ FIXED

`redeemCard()` never consulted `expires_at`. The helper `cardStatusByTime()`
correctly derives `EXPIRED`, but redemption never called it — so a card past its
expiry date stayed spendable as long as its stored `status` still read `ACTIVE`.
Only the checkout path checked expiry.

Fixed: redemption now rejects with `GIFT_CARD_EXPIRED`.

### 1.3 Partial redemptions mis-filed 🟠 → ✅ FIXED

A partial redemption was written with `status: 'COMPLETED'` regardless of
remaining balance. It now records `PARTIAL` when a balance remains, matching the
checkout path and the STEP 282 lifecycle. Non-positive amounts are also now
rejected (`INVALID_AMOUNT`).

**Regression cover:** `tests/giftCardRedemptionSafety.test.ts` (11 tests).
Verified honest — **5 of them fail against the pre-fix code** and all 11 pass
after. Sequence proven live: 4,000 → 6,000 accepted, third redemption rejected,
card auto-transitions to `REDEEMED`.

---

## 2. What is genuinely built ✅

| Step | Capability | Evidence |
|---|---|---|
| 281 | Generation engine | `generateCardCode` (crypto-random), `generateBatchNumber`, batches, templates, denominations, multi-currency |
| 282 | Lifecycle | `cardLifecycle()` state machine with terminal states; `gift_card_lifecycle_events` audit trail |
| 283 | Distribution | `gift_card_distributions` — email/sms/print/link/pos channels; listings/marketplace |
| 284 | Wallet/checkout | `validateCheckoutGiftCard`, partial redemption, combine-at-checkout, release on failure |
| 285 | Vendor & corporate | `corporate_gift_card_programs` with budget/spent tracking; vendor listings |
| 286 | Security | `gift_card_security_checks`, `securityRiskScore()`, fraud/velocity/geofence/device-binding types |
| 287 | Redemption & payment | order payment, partial/split, refunds, chargebacks, settlement via ledger |
| 288 | AI | `aiRecommendAmount()`, `ai_gift_card_recommendations` |
| 289 | Analytics | `gift_card_analytics`, redemption rate, `analyticsSummary()` |
| 290 | API & integration | 26 REST endpoints, HMAC-signed webhooks (`signWebhook`/`verifyWebhook`), provider registry, external orders |

`externalGiftCardPayment.service.ts` (624 LOC) is notably thorough: idempotency
guards, hold reasons, settlement scheduling, chargeback resolution, environment
separation, currency conversion and explicit ledger legs.

---

## 3. Genuine gaps against the specification 🟡

Not present in code. Listed so the gap stays visible rather than assumed.

| Step | Missing | Impact |
|---|---|---|
| 281 | **PIN / activation codes** | Spec mandates "Secure PIN Generation". No `pin` column and no verification. The code alone is the credential — weaker than the spec requires for physical cards. |
| 281 | **QR / barcode / NFC generation** | Spec names QR, barcode and NFC card types. No generation or scan-redemption path. |
| 282 | **Reload / top-up** | `gift_cards.amount` is fixed; no reload path, though the lifecycle text names "Reloaded". |
| 284 | **Apple / Google Wallet passes** | No `.pkpass` or Google Wallet integration. |
| 288 | **Breakage forecasting** | Spec calls for unused-balance prediction; not implemented. |
| 284 | **Expiration reminders** | No scheduled reminder job. |
| 286 | **AML/KYC on issuance** | Present in the *external payment* service, not on corporate bulk issuance. |
| 285 | **Corporate approval workflow** | `corporate_gift_card_programs` tracks budget but has no multi-step approval; `spent` is not enforced against `budget`. |

### Schema-level observation

`gift_cards` has **no `balance` column** — remaining value is recomputed every
time by summing `gift_card_redemptions`. That is correct and auditable (the
ledger is the source of truth), but it means every balance read is an aggregate
query and correctness depends entirely on the conditional-claim guard. Worth a
denormalised `balance` column with a DB constraint if redemption volume grows.

---

## 4. Verdict

**Not "fully built".** It is a strong, genuinely functional implementation of
roughly **80% of Steps 281–290** — core generation, lifecycle, distribution,
checkout redemption, corporate programs, security scoring, analytics and the
external-provider payment rail are all real and working.

But it shipped with a **double-spend race on the redemption endpoint** and
**no expiry enforcement** on that same path. Both are now fixed and regression-
tested. The remaining gaps in §3 are feature gaps, not correctness bugs.

**Financial-integrity caveat:** the fix removes the race on the two paths that
exist today. Any *new* redemption path must reuse the conditional-claim guard —
a plain read-then-write will reintroduce the double-spend.
