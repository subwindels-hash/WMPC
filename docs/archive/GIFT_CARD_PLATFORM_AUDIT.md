# Gift Card Platform — Completeness Audit (Part XXII, Steps 281–290)

**Date:** 2026-08-14 · **Branch:** `arena/01a001f9-shop`

Re-audit prompted by the question *"is the Gift Card platform fully built?"*.

My earlier answer of 🟢 **Built** in `docs/archive/SPEC_V31_V46_COVERAGE_AUDIT.md` was based on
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
| 281 | ~~PIN / activation codes~~ ✅ **CLOSED 2026-08-15** | `pin_hash` (sha256, never plaintext), set/change/reset/unlock, enforced on ALL four redemption paths (checkout, first-party redeem, wallet settlement, merchant authorize), 5-failure velocity suspension. |
| 281 | ~~QR / barcode / NFC~~ ✅ **CLOSED 2026-08-15** | QR + Code128 barcode PNG endpoints + NFC NDEF payload — all encode the PUBLIC serial, never the secret; authenticated scan-resolution endpoint. |
| 282 | ~~Reload / top-up~~ ✅ **CLOSED 2026-08-15** | `reloadGiftCard` (owner wallet-funded or admin platform-funded), `gift_card_reloads` ledger, idempotent, reloaded value usable immediately. |
| 288 | ~~Breakage forecasting~~ ✅ **CLOSED 2026-08-15** | Deterministic age-decay model over the platform redemption rate; snapshot rows + admin tile. |
| 284 | ~~Expiration reminders~~ ✅ **CLOSED 2026-08-15** | 6-hour sweep, policy-configurable window (default 7 days), one guarded notification per card (in-app + email, best-effort delivery). |
| 286 | ~~AML/KYC on issuance~~ ✅ **CLOSED 2026-08-15 (corporate)** | `aml_threshold` + `kyc_status` on corporate programs; issuance beyond the threshold requires approved KYC. |
| 285 | ~~Corporate approval workflow~~ ✅ **CLOSED 2026-08-15** | `gift_card_program_issuances` (PENDING_APPROVAL → APPROVED/ISSUED/REJECTED), guarded budget claims, admin approve/reject with audit. |
| 283 | ~~Purchase → issuance~~ ✅ **CLOSED 2026-08-15 (first-party session)** | Paid GIFT_CARD product orders mint/activate/deliver the card automatically (`issueGiftCardsForPaidOrder`, idempotent). |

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
- `docs/archive/SPECIFICATION_V49_HISTORY.md` Step 284 row — wallet-pass clause struck; authoritative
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

---

## 8. Update 2026-08-15 (session 35) — Gift Card → WMPC Wallet settlement shipped

The owner of a WMPC Gift Card can now redeem the card's **full available
balance into their WMPC Wallet** as one atomic, ledger-based financial
operation. WMPC-native only: WMPC Gift Card → WMPC Wallet. No Apple Wallet /
Google Wallet involvement — pinned by test.

| Requirement | Delivery |
|---|---|
| Owner redemption | `redeemGiftCardToWallet` — authenticates owner, validates ownership (403), status (locked/cancelled/unactivated), expiry (GIFT_CARD_EXPIRED), balance, fraud (BLOCK checks → RISK_REVIEW), active merchant holds (GIFT_CARD_HOLDS_ACTIVE) and currency compatibility (no silent conversion) |
| Full balance settles | The ENTIRE available balance moves: redemption row `balance_after = 0` + card → REDEEMED |
| Atomic | Single `withTenantContext` transaction: conditional status claim → gift-card ledger DEBIT → wallet ledger CREDIT → settlement link. A frozen wallet or any failure rolls back everything — the card is NOT consumed (test-proven) |
| Double-spend protection | Conditional claim (`status='ACTIVE' AND balance = exact`) — one concurrent writer wins; unique idempotency keys replay the original; second redemption → `ALREADY_REDEEMED`; concurrent test asserts exactly one credit |
| Ledger-based | Wallet credit via `creditWalletInTx` with category **GIFT_CARD_REDEMPTION** and unique `WMPC-GCR-…` reference; gift-card side through `gift_card_redemptions` — both ledgers linked by `gift_card_wallet_redemptions` |
| History | Wallet history shows the credit (reference, completed); gift-card lifecycle shows `WALLET_REDEEMED` ("Redeemed to WMPC Wallet") |
| Wallet funds usable later | Test-proven: redeem ₦50,000 → spend ₦20,000 + ₦5,000 → ₦25,000 remains |
| Reversals | Admin-only `reverseWalletRedemption` — COMPENSATING rows (wallet ADJUSTMENT debit + negative redemption row), card restored to ACTIVE, original settlement untouched, REVERSED record linked via `reversal_of_id`; fails cleanly (BALANCE_RACE) if funds were already spent |
| Reconciliation | `reconcileWalletRedemptions` — gift-card ledger ↔ wallet ledger ↔ settlement rows must balance; verified clean before AND after reversal |
| API protection | Merchant-facing API has no wallet-credit surface — wallet credits originate only from the authenticated owner redemption flow (JWT, ownership-enforced) |
| Currency | `card.currency` must equal `wallet.currency` — mismatch rejected, no silent conversion |
| UI | `/gift-cards` "My WMPC Gift Cards" panel — balances, `Redeem to WMPC Wallet` button, §15 confirmation modal (balance / amount / destination), success state with reference; admin console gains settlements list + reconcile + reverse |

**Defects surfaced & fixed while exercising the settlement path (FORCE-RLS
money path):** `withdrawFromWallet`, `fundWallet` and `payFromWallet` wrote
wallet-ledger rows WITHOUT tenant attribution — the first real withdrawal
under FORCE failed RLS. All stamped. Also fixed two systemic test-harness
hazards proven empirically: fixture explicit-id inserts never advance SERIAL
sequences (first autoincrement insert on any fresh DB collided with fixture
ids — `setval` sync added to `ensureParentFixtures`) and `uniq()` lacked
worker entropy (parallel forks could mint identical suffixes — `process.pid`
added). The embedded-PG bootstrap and the migration runner now re-assert
`wmpc_runtime` table/sequence grants after migrations.

**Schema:** `gift_card_wallet_redemptions` (tenant-bound, RLS + FORCE cutover
regenerated: **664 tenant tables, 635 candidates**), rollback + backfill
audit scripts. **Verification:** full backend suite under FORCE RLS on
PostgreSQL 17.10 — **200 files · 2,591 tests · 0 failures** (3 consecutive
clean runs); offline 2,027 pass; baseline/lint/openapi (1,114 paths)/events
checks green; frontend build green. `tests/giftCardWalletRedemption.test.ts`
implements the complete §23 acceptance matrix (17 tests).

---

## 9. Update 2026-08-15 (session 35) — complete card information & expiration shipped

Every generated WMPC Gift Card now carries professional retail card data with
backend-enforced expiration. WMPC-native only — no Apple/Google infrastructure
(pinned by test).

| Requirement | Delivery |
|---|---|
| Card identity (§4, §20) | `gift_cards.card_number` — PUBLIC serial (`WMPC-GC-…`, unique), safe to display in full; `issued_at` — official issue date; the redemption `code` remains the private credential (sha256 `code_hash` verified, never printed on the card's QR) |
| QR / barcode (§6) | `cardQrPayload()` encodes a SECURE REFERENCE (`https://app.windels.com/gc/<card_number>`) — never the redemption secret (test-pinned); `GET /gift-cards/cards/:id/qr.png` renders the QR (owner/admin, authenticated) |
| Value / balance (§2, §12–§13) | `getCardBalance` — original value, redeemed amount, remaining balance, issue/expiry dates, status; display status `PARTIALLY_REDEEMED` / `BALANCE_EXHAUSTED` derived |
| Issue date (§7) | `issued_at` set automatically at mint and activation |
| **Expiration (§8–§12)** | **Every generated card gets an expiration date** per the admin-configurable policy (`gift_card_expiration_months`, 3/6/12/24/custom; `gift_card_allow_no_expiration` special policy flag — null expiry requires the flag). Set at purchase-issuance and at activation for bulk-minted stock. Legacy cards backfilled lazily on read + at activation |
| Central enforcement (§9, §22) | Checkout validate, first-party redeem, wallet settlement, transfer, merchant authorize AND merchant capture all check expiration per-request; the conditional capture claim itself refuses `expires_at < NOW()`; the 5-minute expiry sweep transitions ACTIVE → EXPIRED + lifecycle event |
| Authorizations (§11) | **Capture pre-flight** (committed decision → committed hold release → throw outside any tx — the release can no longer roll back with the error): expired-after-authorize cards fail capture with `GIFT_CARD_EXPIRED`, the hold is RELEASED, the intent FAILED and `payment.failed` webhook fires. The expiry sweep also releases active holds on expired cards |
| Status system (§21) | Existing states map to the spec's lifecycle (UNACTIVATED≈CREATED, SUSPENDED≈LOCKED, REVOKED≈CANCELLED, REDEEMED≈BALANCE_EXHAUSTED); `PARTIALLY_REDEEMED`/`BALANCE_EXHAUSTED` are derived display states; transitions enforced by `cardLifecycle` + conditional claims |
| Terms / warnings (§16–§19) | `GET /gift-cards/policy` returns the policy-driven terms block (issuer, support, security warning, redemption instructions, restrictions) from `platform_settings` — nothing hard-coded client-side; admin-editable via `POST /gift-cards/admin/policy` (audited) |
| Digital card (§25) | `/gift-cards` panel now shows Card ID, value, remaining balance, status, Issued/Expires dates, **Details** (full info + terms + transaction history + authenticated code reveal), **QR** modal and wallet redemption; admin console gains the expiration-policy editor |
| Transaction history (§7, §18) | `GET /gift-cards/cards/:id/transactions` — redemptions, wallet settlements, lifecycle events (owner/admin scoped) |

**Defects found & fixed while exercising this feature:** (1) the merchant
capture expiry gate originally released the hold *inside* the failing
transaction, so the error rolled the release back — restructured into a
committed pre-flight (decision → committed release → throw outside any tx);
(2) the policy reader ignored an explicit `months: null` (`typeof null ===
'object'`) — honored now; (3) test-suite policy leakage between runs —
settings reset added to cleanup.

**Schema:** `gift_cards.card_number` + `issued_at` (migration
`20260815030000_gift_card_info_expiration`, rollback script included).
**Tests:** `tests/giftCardCardData.test.ts` — the §28 acceptance matrix (13
tests: identity, expiry everywhere, capture-after-expiry hold release,
sweep, policy config, status invariants, WMPC-native guard).
**Verification:** full backend suite under FORCE RLS on PostgreSQL 17.10 —
**201 files · 2,604 tests · 0 failures** (2 consecutive clean runs); offline
2,027 pass; baseline/lint/openapi (1,120 paths)/events green; frontend build
green.

---

## 10. Update 2026-08-15 (session 35, continued) — remaining gift-card gaps closed

The §3 gap table is now fully closed — every remaining item was shipped in
this continuation:

| Module | Delivery |
|---|---|
| **PIN / activation codes (281)** | `pin_hash` (sha256, never plaintext) + `pin_failed_attempts`; `setCardPin`/`changeCardPin`/`resetCardPin`/`unlockCardPin`; `checkCardPin` enforced on ALL FOUR redemption paths (checkout, first-party redeem, wallet settlement, merchant authorize → PIN_REQUIRED/PIN_INVALID declines); 5-failure velocity suspension with committed failure records. |
| **Barcode / NFC (281)** | Code128 barcode PNG (`bwip-js`) + NFC NDEF payload — every machine-readable reference encodes the PUBLIC serial, never the secret; authenticated scan-resolution endpoint with no existence disclosure. |
| **Reload / top-up (282)** | `gift_card_reloads` ledger + `reloaded_amount`; owner wallet-funded (double-entry debit) or admin platform-funded (audited); idempotency keys; balance immediately usable via the ledger-sum accounting. |
| **Expiration reminders (284)** | 6-hour sweep with policy-configurable window (`gift_card_expiry_reminder_days`, default 7); guarded once-per-card claim; in-app + email delivery (best-effort). |
| **Corporate approval + AML/KYC (285–286)** | `gift_card_program_issuances` (PENDING_APPROVAL → ISSUED/REJECTED); guarded budget claims; `aml_threshold` + `kyc_status` gate; admin approve/reject with audit. |
| **Breakage forecasting (288)** | Deterministic age-decay model over the platform redemption rate; persisted `gift_card_breakage_forecasts` snapshots + admin tile. |

**Tests:** `giftCardCompletion.test.ts` (13) + `giftCardBarcode.test.ts` (3).
**Verification:** full backend suite under FORCE RLS on PostgreSQL 17.10 —
**207 files · 2,645 tests · 0 failures** (2 consecutive clean runs); offline
2,031 pass; baseline/lint/openapi (1,158 paths)/events green; frontend
typecheck + build green; mobile typecheck + tests green.

---

## 11. Update 2026-10-24 — Global Digital Gift Card Store (buyer + admin)

The WMPC-native gift card is now a **sellable product**: a buyer picks a market,
a currency-appropriate denomination and a premium finish, pays from the WMPC
Wallet, and receives the complete digital package. No Apple/Google gift cards,
no wallet passes — the platform issues and redeems its own stored value.

### 11.1 Catalogue, regions and currency

* `gift_card_products` / `gift_card_denominations` / `gift_card_regions` /
  `gift_card_fx_policies` (migration `20261024120000_gift_card_store`).
* 20 regions seeded, each with exactly one issuing currency:
  NGN NG, USD US, GBP GB, CAD CA, AUD AU, EUR (DE·FR·ES·IT·NL·IE·PT·BE·AT·FI),
  GHS GH, KES KE, ZAR ZA, AED AE, INR IN.
* 77 denominations (7 per currency ladder); USD is the specification's
  `$5 · $10 · $20 · $50 · $100 · $500 · $1,000`, NGN
  `₦5,000 … ₦1,000,000`, and each other currency its own configured ladder. A
  currency never borrows another currency's ladder and is never converted at
  purchase time.
* Buyer country auto-detection: explicit `?country=` → signed-in profile →
  request locale → `US` default. Currency follows the region, never the other
  way round.
* Cross-currency redemption exists **only** through an explicit, admin-created
  `gift_card_fx_policies` pair (markup in bps + max rate age). Missing or stale
  pairs fail closed (`FX_RATE_STALE`).
* Every purchase stores issuing currency, face value, region, theme and the
  restriction copy that was shown to the buyer.

### 11.2 Premium finishes

Seven finishes (`giftCardDesign.ts`) with 5-stop metallic gradients, specular
sweep, bevel edge and foil flag: `PREMIUM_BLACK` ($5), `REAL_SILVER` ($10),
`REAL_GOLD` ($20), `BLACK_GOLD` ($50), `PLATINUM_SILVER` ($100),
`SIGNATURE_GOLD` ($500), `BLACK_GOLD_VIP` ($1,000). Tier → finish is stable for
every currency ladder; golds are warm metal gradients (never flat yellow) and
silvers are cool metal gradients (never flat gray). Admins may change the
default finish per denomination and approve alternates.

### 11.3 Artwork

* `giftCardArtwork.service.ts` renders both faces server-side with `sharp`
  (1200×720 PNG, private storage outside the public upload tree).
* Front: brand mark, product name, value + currency, masked serial, finish,
  QR, recipient/message line, "digital gift card" indicator.
* Back: 13 labelled fields — card name, **masked** code, **masked** PIN, value,
  currency, issuer, 4-step redemption instructions, expiry (or "No Expiry"),
  serial, order/receipt number, Code-128 barcode + QR, region restrictions,
  support & redemption URLs.
* No artwork ever contains the redeemable code or PIN, and the images are only
  served to the authenticated owner/admin with `Cache-Control: no-store`.

### 11.4 Delivery and credentials

* Cards are minted **inside the payment transaction** (`payOrderWithWallet` →
  `issueGiftCardsForPaidOrder`), so an unpaid or failed order can never produce
  a card. The purchase intent row flips `PENDING_PAYMENT → ISSUED` in the same
  transaction and links the card.
* Credentials: CSPRNG code (`WMPC-XXXX-XXXX-XXXX`, ~59.5 bits) + 6-digit PIN,
  stored as sha256 hash **and** AES-256-GCM envelope; only
  `POST /cards/:id/reveal` (owner/admin, rate-limited, lifecycle-audited,
  `no-store`) can return them.
* Email delivery is best-effort and de-duplicated per card; it never contains
  the code or PIN — the link routes to the authenticated card page. Account
  delivery is authoritative.
* A one-time `claim_token_hash` + `claim_expires_at` powers gift mode: the
  recipient claims the card into their own account and only then can reveal it.

### 11.5 States, guards and ledger

Displayed states: `PENDING_PAYMENT`, `ACTIVE`, `PARTIALLY_REDEEMED`,
`FULLY_REDEEMED`, `EXPIRED`, `SUSPENDED`, `CANCELLED` (`REVOKED`),
`REFUNDED`. Guards: `DENOMINATION_NOT_FOUND`, `DENOMINATION_UNAVAILABLE`,
`REGION_UNSUPPORTED`, `REGION_PURCHASE_DISABLED`,
`DENOMINATION_REGION_RESTRICTED`, `CURRENCY_UNSUPPORTED`,
`GIFT_CARD_WALLET_CURRENCY_MISMATCH`, `GIFT_CARD_REGION_RESTRICTED`,
`REGION_REDEMPTION_DISABLED`, `GIFT_CARD_OWNERSHIP`, `GIFT_CARD_EMPTY`,
`GIFT_CARD_INSUFFICIENT_BALANCE`, `GIFT_CARD_BALANCE_RACE`,
`GIFT_CARD_PIN_REQUIRED/INVALID`, `FX_RATE_STALE`, `IDEMPOTENCY_CONFLICT`.

Redemption is a conditional `UPDATE … WHERE amount - Σredemptions >= $amount`
inside one transaction plus a ledger credit, so concurrent redemptions cannot
double-spend; a requested amount above the balance is rejected (never silently
clamped); replays return the identical response body.

Region enforcement on redemption: the country comes from the request, then the
account's country on file. When neither is known, a same-currency redemption
(crediting the holder's own regional wallet) is allowed, and any other
combination still fails — value can never cross a region/currency boundary
without an FX policy.

### 11.6 Surfaces

| Surface | Path |
|---|---|
| Buyer store | `/gift-cards` (hero, region/currency, denominations, front/back previews, personalise, wallet pay, confirmation package) |
| My cards | same page — balances, secure reveal, redeem-to-wallet |
| Secure card view | `/gift-cards/card/[serial]?id=…` |
| Public verification (QR target) | `/gift-cards/verify/[reference]` |
| Gift claim | `/gift-cards/claim?token=…` |
| Admin console | `/dashboard/super-admin/gift-card-store` (denominations, finishes, regions, FX policy, orders, card search, suspend/cancel/audited reveal) |

### 11.7 API

`/api/v1/gift-cards/store` — public: `GET /catalogue`, `/themes`,
`/designs/:id/front.png|back.png`, `/verify/:reference`, `POST /verify`,
`POST /webhooks/payment`. Buyer (auth): `POST /quote`, `/purchase`
(`Idempotency-Key`), `GET /mine`, `/cards/:id`, `/cards/:id/{front,back,qr,barcode}.png`,
`POST /cards/:id/reveal`, `/cards/:id/redeem-to-wallet`, `POST /claim`,
`GET /orders/:orderId`, `/orders/:orderId/receipt`. Admin
(`ADMIN|SUPER_ADMIN`): `GET /admin/catalogue`, `/admin/orders`, `/admin/cards`,
`/admin/cards/:id`; `POST /admin/catalogue/seed`, `/admin/denominations`,
`PATCH /admin/denominations/:id`, `/admin/regions`, `/admin/fx-policies`,
`/admin/cards/:id/{suspend,unsuspend,cancel,reveal}`.

### 11.8 Verification (2026-10-24)

* `tests/giftCardStoreAcceptance.test.ts` — 25/25 (denominations, finishes,
  gradients, front/back parity, 13 back fields, formatting, restrictions,
  CSPRNG/masking/hashing, QR reference).
* `scripts/gift-card-store-e2e.mjs` — **31/31 checks** against the live stack
  (login → verified top-up → catalogue → cross-currency guard → quote →
  purchase → idempotent replay → my cards → authenticated artwork → reveal →
  partial redemption → duplicate replay → over-redeem guard → remainder →
  empty-card guard → balance → receipt → public verification → QR payload →
  ownership isolation).
* Backend `npm run typecheck` clean; `tests/giftCard*` 88 passed; frontend
  `typecheck` + `next lint` + `routes:check` + `ui:check` + `tokens:check` clean.

### 11.9 Known residuals

* `gift_cards.code` still carries the plaintext code for legacy by-code lookups
  (`giftCardCheckout`, merchant API). The store also stores `code_hash` and
  `code_encrypted`; migrating the legacy readers to hash-only lookup is the
  next hardening step.
* SMTP is not configured in local/dev, so the delivery **email** logs
  `send failed`; in-account delivery, downloads and the reveal flow are
  unaffected (and no credential is ever in an email body).
