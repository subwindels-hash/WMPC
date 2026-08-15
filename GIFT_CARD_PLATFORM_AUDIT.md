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

All were found by auditing behaviour against the specification, and all were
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

### 1.3 Distribution dead-ended at QUEUED 🔴 → ✅ FIXED

**The single most consequential defect in the pipeline: a purchased gift card
never reached its recipient.**

`createDistribution()` inserted a row with `status = 'QUEUED'` and returned.
There was no worker, no notification call, and **no code path anywhere in the
repository that ever moved a distribution off `QUEUED` or set `sent_at`.**
Repo-wide there were only four references to gift card distributions — the
service function, the controller, the route, and the schema — forming a closed
loop that wrote a record and forgot it.

Reproduced end to end on a live database (verbatim):

```
[CREATE] batch READY, cards minted:
   WMPC-E2E01  status=UNACTIVATED  amount=5000.00
[DISTRIBUTE] row written:
   channel=email recipient=buyer@example.com status=QUEUED sent_at=null
   -> stays QUEUED forever: no worker, no notification, sent_at never set
[REDEEM] card status is UNACTIVATED; redeemCard requires ACTIVE -> would fail
```

Two failures compounded here. Even if a code had been delivered, the card was
still `UNACTIVATED`, and the **only** route to `ACTIVE` was a human calling
`POST /cards/:id/activate`. Issuance was not automated at any point.

**The fix** is `src/services/giftCardDelivery.service.ts`, which performs the
delivery the old code only recorded an intention to perform:

| Concern | Behaviour |
|---|---|
| Transports | Reuses the existing `sendEmail` and the notification worker's HTTP SMS path — no new mechanism invented |
| Idempotency | A distribution already `SENT`/`DELIVERED` returns `alreadySent` and is never re-sent |
| Transaction hygiene | SMTP/HTTP I/O happens **outside** the PG transaction, so a third-party timeout cannot pin a pooled connection |
| Credential hygiene | The code *is* the bearer instrument (there is no PIN column), so only the last 4 characters are ever logged or stored in lifecycle metadata |
| Honest channels | `link`/`print`/`pos` resolve to `READY`, not a faked `SENT` |
| Failure states | A failed send writes `FAILED` + a `DELIVERY_FAILED` lifecycle event, never a silent stay at `QUEUED` |
| Activation | `issueAndDeliver()` activates `UNACTIVATED` → `ACTIVE` and refuses to resurrect terminal cards (`400 INVALID_TRANSITION`) |

Reachable over HTTP — a service with no callers would be the same dead-end
failure mode:

```
POST /api/v1/gift-cards/cards/:id/issue          issue + activate + deliver
POST /api/v1/gift-cards/distributions/:id/deliver  deliver one
POST /api/v1/gift-cards/distributions/process      drain the QUEUED backlog
```

Full chain verified on live PostgreSQL 17.10 after the fix:

```
CREATE     : WMPC-FULL-MSTMETTN (UNACTIVATED)
DISTRIBUTE : status=SENT delivered=true
REDEEM #1  : amount=2000 status=PARTIAL
REDEEM #2  : amount=3000 status=COMPLETED
REDEEM #3  : correctly rejected -> NO_BALANCE
FINAL      : card=REDEEMED  distribution=SENT sent_at=SET
AUDIT TRAIL: ACTIVATED -> DELIVERED -> REDEEMED -> REDEEMED
```

## 2. What is genuinely built ✅

Per-leg status of the create → distribute → redeem chain, after this audit:

| Leg | Before | After |
|---|---|---|
| CREATE (mint batch/cards) | 🟢 working | 🟢 working |
| DISTRIBUTE (deliver the code) | 🔴 dead-end write, never sent | 🟢 sends, records outcome, idempotent |
| ACTIVATE (make redeemable) | 🟡 manual admin call only | 🟢 automatic as part of issuance |
| REDEEM (spend at checkout) | 🟢 working, but racy | 🟢 working, race-guarded |
| PURCHASE (buy a listing → get a card) | 🔴 listing never issues a card | 🔴 **still a gap** — see §3 |


| Step | Capability | Evidence |
|---|---|---|
| 281 | Generation engine | `generateCardCode` (crypto-random), `generateBatchNumber`, batches, templates, denominations, multi-currency |
| 282 | Lifecycle | `cardLifecycle()` state machine with terminal states; `gift_card_lifecycle_events` audit trail |
| 283 | Distribution | `gift_card_distributions` + `giftCardDelivery.service.ts` — email/sms actually send, print/link/pos materialise; listings/marketplace. **Delivery was added by this audit (§1.3); before that only the table and the intent-write existed.** |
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
| 288 | **Breakage forecasting** | Spec calls for unused-balance prediction; not implemented. |
| 284 | **Expiration reminders** | No scheduled reminder job. |
| 286 | **AML/KYC on issuance** | Present in the *external payment* service, not on corporate bulk issuance. |
| 285 | **Corporate approval workflow** | `corporate_gift_card_programs` tracks budget but has no multi-step approval; `spent` is not enforced against `budget`. |
| 283 | **Purchase → issuance is not connected** | `createListing`/`listListings` expose gift cards for sale, but completing an order for a listing does **not** mint, activate or deliver a card. The buyer pays and receives nothing; an operator must issue manually via `POST /cards/:id/issue`. The delivery leg this audit added is the missing half of the fix — the order-completion hook that calls it is still absent. |

### Schema-level observation

`gift_cards` has **no `balance` column** — remaining value is recomputed every
time by summing `gift_card_redemptions`. That is correct and auditable (the
ledger is the source of truth), but it means every balance read is an aggregate
query and correctness depends entirely on the conditional-claim guard. Worth a
denormalised `balance` column with a DB constraint if redemption volume grows.

---

## 4. Verdict

**Not "fully built".** Core generation, lifecycle, checkout redemption,
corporate programs, security scoring and analytics are real and working.

But it shipped with three correctness defects, not two: a **double-spend race
on the redemption endpoint**, **no expiry enforcement** on that same path, and
— found later, and the most consequential of the three — a **distribution leg
that never delivered anything**. All are now fixed and regression-tested.

The earlier version of this document called distribution "real and working"
because the table, service, controller and route all existed. That was the
mistake this audit is meant to catch: **existence is not function.** Four
files of plausible code added up to a write that no consumer ever read.

**Financial-integrity caveat:** the fix removes the race on the two paths that
exist today. Any *new* redemption path must reuse the conditional-claim guard —
a plain read-then-write will reintroduce the double-spend.

---

## 5. Update 2026-08-15 (session 35) — Super Admin console shipped

The STEP 8 gap ("Super Admin management UI") is now **closed**:

- **Backend** — new role-gated surface at `/api/v1/gift-cards/admin/*`
  (`src/routes/giftCardAdmin.routes.ts`, `authenticate` +
  `requireRoles('ADMIN','SUPER_ADMIN')`), mounted ahead of the existing public
  router so nothing customer-facing changed:
  - `GET /summary` — cards by status, issued/redeemed value, outstanding
    balance (ledger-derived), redemption rate, queued deliveries, batch count
  - `GET /redemptions` (cardId/status filters) — redemption monitoring
  - `GET /distributions` + `POST /distributions/process` — delivery queue
  - `GET /security-checks` — fraud monitoring
  - `GET/POST /templates`, `GET/POST /batches`, `GET /cards` — generation &
    bulk creation (reusing the existing handlers)
  - Service reads live in `giftCardPlatform.service.ts`
    (`listRedemptions`, `listDistributions`, `listSecurityChecks`,
    `adminSummary`), all under `giftCardPlatformContext()` — FORCE-RLS safe.
- **Frontend** — `frontend/src/app/dashboard/super-admin/gift-cards`
  (summary cards, template creation, bulk generation form, batches, card
  ledger with status filter, redemption monitoring table, deliveries +
  security checks, queue-drain button); Super Admin sidebar entry 🎁 added.
- **Verification** — `tests/giftCardAdminConsole.test.ts` (4 tests, run
  against real PostgreSQL under FORCE RLS); adoption census updated 9 → 13
  platform-context reads; full backend suite **196 files · 2,541 tests ·
  0 failures** under FORCE; OpenAPI regenerated (1,082 paths) and check
  green; frontend build green.

Still open (unchanged): purchase → issuance hook (§3), PIN/QR/barcode,
reload/top-up, expiration reminders, wallet passes, corporate approval +
budget enforcement, breakage forecasting, AML/KYC on bulk issuance.

---

## 6. Update 2026-08-15 (session 35) — scope correction: WMPC-native first-party gift card

**Product decision:** the WMPC Gift Card is a native WINDELS Marketplace
Community store-value product. It is NOT an Apple Gift Card, Google Gift Card,
Apple Wallet pass or Google Wallet pass. Audit result: **no Apple/Google gift
card code exists anywhere in the repository** (services, controllers, routes,
schema, seeds, tests — zero hits). The only contamination was presentational
scope text, now removed:

- `frontend/src/components/giftCardPlatform/GiftCardPlatformManager.tsx` —
  dropped "Apple/Google Wallet (where supported)" from the WMPC feature list.
- `CLAUDE (1).md` Step 284 row — wallet-pass clause struck; authoritative
  scope-correction note added to the gift card section.
- This file — the "Apple/Google Wallet passes" gap row was removed from §3
  (out of scope, not a gap of the WMPC module). The `gift_card_providers`
  provider registry (`issuance|fulfillment|payment|wallet|distribution`) is
  generic third-party settlement infrastructure (v4.8 external gift card
  payment platform) — it contains no Apple/Google references and is a
  separate capability, kept per §11.

**First-party capabilities shipped under this correction** (all verified
against real PostgreSQL 17.10 under full FORCE RLS):

| Capability | Mechanism |
|---|---|
| WMPC sells gift cards | `ProductType.GIFT_CARD` + `issueGiftCardsForPaidOrder()` minted from `payOrderWithWallet` — buyer gets an ACTIVE card in their WMPC account; idempotent via `order_items.issued_card_id` |
| Ownership | `gift_cards.owner_id`; redemption + checkout validation enforce owner-only use (`GIFT_CARD_OWNERSHIP`) |
| Transfer / accept / decline | `gift_card_transfers` + lifecycle events; only the owner can transfer; only the recipient can accept/decline |
| Lock / unlock | `lockGiftCard` / `unlockGiftCard` (ACTIVE↔SUSPENDED) with lifecycle events + `recordAdminAudit` |
| Cancel + refund | `cancelGiftCard` — outstanding balance refunded to the owner wallet via the double-entry ledger (`REFUND` category) inside the same transaction |
| Hashed tokens | `gift_cards.code_hash` (sha256) set at mint and on purchase; checkout verifies code ↔ hash |
| Attempt monitoring | `gift_card_redemption_attempts` — every attempt (success/failure + reason) recorded in a **committed** transaction so failure evidence survives the redemption error |
| Suspicious-pattern detection | ≥5 failed attempts / 10 min → auto BLOCK security check + card suspension (admin review to unlock) |
| Rate limiting | `giftCardRedemptionLimiter` (30/min/IP) on redemption + transfer endpoints |
| Admin console | `/api/v1/gift-cards/admin/*` extended: lock/unlock/cancel, transfers, attempts, card search; Super Admin UI updated |

**Defects this audit surfaced and fixed (money-path, previously unexercised
under FORCE):** `payOrderWithWallet` wrote `order_status_history`, its wallet
ledger row and the escrow hold + event without tenant attribution — the first
real checkout under FORCE failed RLS; all stamped. `creditWalletInTx` ledger
write was likewise unstamped; fixed. `redeemCard` previously recorded failure
evidence inside the failing transaction (rolled back with the error); the
attempt/velocity evidence now commits independently.

**Verification:** `tests/giftCardFirstParty.test.ts` (10 tests) — mint+hash,
hash-mismatch rejection, 50k→15k→35k partial redemption, transfer/accept
ownership enforcement, decline, lock/unlock, cancel+ledger refund, velocity
auto-suspension, and the full purchase→issuance e2e through `payOrderWithWallet`.
Full backend suite under FORCE RLS: **197 files · 2,551 tests · 0 failures**.
RLS census 654 → **656** tenant-bound tables (all FORCE); backfill-audit
coverage extended (`tenant-rls-gift-card-first-party-backfill-audit.sql`);
OpenAPI regenerated.

---

## 7. Update 2026-08-15 (session 35) — External Merchant Payment Network shipped

The **External Merchant Payment API** (v4.8 spec direction that was previously
built in reverse — external issuers' cards accepted on WMPC) is now delivered
in the correct direction: **external websites, apps, marketplaces and
merchants accept WMPC Gift Cards as a payment method through the WMPC API.**
WMPC remains the central authority and source of truth for every card,
balance, authorization, redemption, payment transaction and audit trail. No
Apple/Google gift card functionality exists anywhere in the module.

| Requirement | Delivery |
|---|---|
| Merchant registration & credentials | `gift_card_merchant_onboardings` extended: client_id + client_secret (issued once via admin), webhook_url, allowed currencies, capabilities, per-transaction + daily limits, risk config. Auth middleware verifies credentials (timing-safe), environment gating, optional HMAC request signing (5-min skew), per-merchant sliding-window rate limit |
| Sandbox / production separation | `environment` on every intent; sandbox authorizations/captures carry `gift_card_id = NULL` and simulated balances — a sandbox transaction can **never** touch a real card (verified by test) |
| Payment intents | `gift_card_payment_intents` — CREATED with expiry, merchant reference, order id, idempotency key (unique → replay) |
| Authorization with holds | `gift_card_authorizations` + per-card `SELECT … FOR UPDATE` serialization; available = balance − active holds; specific declines (INVALID_CARD / EXPIRED / CARD_LOCKED / CARD_CANCELLED / INSUFFICIENT_BALANCE / RISK_REVIEW / MERCHANT_NOT_ALLOWED / CURRENCY_NOT_SUPPORTED / limits). Unknown codes and hash mismatches share one generic decline (anti-enumeration) |
| Capture | Conditional-claim UPDATE (never overspends), redemption row (merchant_payment_id link), payment record, settlement record, ledger CAPTURE row; capture > authorized rejected; double capture rejected |
| Void / expiry | Merchant void + 60-second expiry sweep release holds with ledger rows and webhooks |
| Refunds | Policy-controlled value restoration via negative redemption rows; never above face value; partial + full; over-refund rejected |
| Immutable ledger | `gift_card_payment_ledger` — AUTHORIZE / CAPTURE / VOID / EXPIRED / REFUND rows with previous/new available balance, idempotency key, merchant + WMPC references |
| Idempotency | Unique keys on intents, authorizations, payments, refunds — retries return the original result; reuse for a different request → 409 |
| Webhooks | `gift_card_webhook_events` — HMAC-SHA256 signed, unique event ids, 8 attempts with exponential backoff (1m → 24h), dead-letter after max attempts, merchant event log + admin queue processor; 30-second delivery sweep |
| Settlement | `gift_card_merchant_settlements` — gross / WMPC fee / net / batch / destination / reconciliation reference, separate from redemption; admin settle action (audit-logged) |
| Reconciliation | `reconcileMerchantNetwork` — ledger ↔ redemptions ↔ payments ↔ settlements, mismatch report |
| State machine | `intentTransition` / `authorizationTransition` / `paymentTransition` — DECLINED → CAPTURED and REFUNDED → CAPTURED are impossible (pinned by tests) |
| API surface | `/api/v1/gift-cards/payments/*` (merchant credentials): intents, authorize, capture, void, status, refund, lists, webhook-events; `/api/v1/gift-cards/admin/merchant-network/*` (JWT + ADMIN/SUPER_ADMIN): credentials issue, all lists, reconcile, settle, webhook queue |
| Documentation | `docs/external-gift-card-payment-api.md` — environments, auth + signing, idempotency, lifecycle, all endpoints, webhook verification, error codes, security notes |
| Admin UI | `/dashboard/admin/gift-card-network` — intents, payments, refunds, settlements + settle action, webhook events, reconciliation report; sidebar entry |
| Tests | `tests/giftCardMerchantApi.test.ts` (14) — the §24 matrix incl. concurrent-hold overspend prevention, sandbox isolation, idempotent replays, expiry release; `tests/giftCardMerchantAuth.test.ts` (9) — auth, tampered/stale signatures, environment gating, rate limiting |

**FORCE-RLS defects found & fixed while exercising this module:** the merchant
auth middleware originally read the onboarding on the bare base client (zero
rows under FORCE) — now platform-context; authorize idempotent replays now
precede the state guard. Also fixed the last same-millisecond `Date.now()`
fixture collisions in the app-store/ADR/assessment/asset suites that flaked
only under parallel load.

**Schema:** +7 tenant-bound tables (RLS + FORCE cutover regenerated: 663
tenant tables, 634 candidates), onboarding/redemption baseline columns with
idempotent ALTERs in the migration for existing databases, backfill audit,
rollback script. **Verification:** full backend suite under FORCE RLS on
PostgreSQL 17.10 — **199 files · 2,574 tests · 0 failures** (3 consecutive
clean runs; offline 2,027 pass / 33 gated-skipped); baseline:check, lint,
openapi:check (1,109 paths), events:check green; frontend build green.
