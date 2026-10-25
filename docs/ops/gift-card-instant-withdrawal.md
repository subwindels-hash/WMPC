# WMPC — Instant Gift Card Redemption, Wallet Credit & Withdrawal

**Status:** built and verified in staging; **live withdrawals remain switched off**
(Session 39, 2026-10-25).
**Audience:** engineering, finance operations, Super Admins.

---

## 1. What this is

A verified gift card becomes money the seller can actually move:

```
submission → authorized provider verification → provider-confirmed settlement
           → wallet credit + centralized funding booking
           → withdrawal request → atomic reservation → automatic provider transfer
           → provider confirmation → wallet debit + funding debit → notification
```

Everything runs on the systems that already existed. There is **no second
wallet, no second ledger and no second payment rail**:

| Concern | Existing system it uses |
| --- | --- |
| Customer balance | `wallets` / `wallet_ledger` (`wallet.service.ts`) |
| Redemption record | `gift_card_trade_redemptions` + status events (`giftCardTrading.service.ts`) |
| Withdrawal record | `wallet_withdrawals` (`giftCardTrading/withdrawal.service.ts`) |
| Payout rail | `payoutAdapter.ts` (Paystack / Flutterwave transfers) |
| Where the money came from | `marketplace_funding_entries` (`marketplaceFunding.service.ts`) |
| Configuration | `platform_settings.gift_card_redemption_policy` |
| Audit | `admin_audit_logs` via `recordAdminAudit` |

What is **new** in Session 39: the policy record, the withdrawability/hold model,
server-side limit + fee + risk evaluation, the funding booking for gift-card
proceeds and payouts, the automatic worker, the admin operations surface and the
customer-facing status copy.

---

## 2. The rule that never bends

> **A card image, a PIN, or a submitted form is not money. Only an authorized
> provider's confirmed settlement is.**

* `submitRedemption` records the submission and dispatches the card secret to the
  provider over an encrypted channel. It credits **nothing**.
* The wallet is credited only inside `applyProviderOutcome` when the provider
  reports `SETTLED`, together with a settlement reference **and** an amount equal
  to the immutable quoted net. A mismatch moves the redemption to `DISPUTED`,
  writes a reconciliation row and credits nothing.
* Unverifiable cards stay `PENDING_VERIFICATION` / `UNDER_REVIEW` /
  `PROVIDER_UNAVAILABLE`; they never become withdrawable.
* Duplicate card codes are blocked by the unique `active_code_fingerprint` on
  `gift_card_trade_redemptions` — the same card cannot be submitted twice, and a
  second user cannot redeem a card already active.
* Card codes and PINs are encrypted at rest, purged when a redemption becomes
  terminal, masked in every response, and `sanitizeForAuditAndLogs` strips them
  from provider payloads, audit rows and logs. No admin screen returns them.

---

## 3. Money movements (double entry)

All legs live in `marketplace_funding_entries`; every movement must balance or it
is refused (`500 FUNDING_UNBALANCED`). Names below match the code.

### 3.1 `giftcard_proceeds:<redemption_uid>` — provider confirms settlement

| Bucket | Direction | Amount |
| --- | --- | --- |
| `MARKETPLACE_SETTLEMENT` | DEBIT | net payout |
| `CUSTOMER_WALLET_LIABILITY` | CREDIT | net payout |

Booked once per redemption (idempotent by movement key), only after the provider
confirmation that also produced the wallet credit. Failure to book is logged and
repaired by the worker; it never silently disappears.

### 3.2 `giftcard_withdrawal_paid:<reference>` — provider confirms the payout

| Bucket | Direction | Amount |
| --- | --- | --- |
| `CUSTOMER_WALLET_LIABILITY` | DEBIT | amount + fee |
| `MARKETPLACE_SETTLEMENT` | CREDIT | amount |
| `WMPC_REVENUE` | CREDIT | fee (only if > 0) |

### 3.3 `giftcard_withdrawal_reversed:<reference>` — provider reverses a paid transfer

Exact inverse of 3.2, so the customer is owed the money again and the pool is
re-credited.

### 3.4 Wallet ledger (unchanged, authoritative for the customer)

| Event | `wallet_ledger` row |
| --- | --- |
| Provider-confirmed settlement | CREDIT / `GIFT_CARD_REDEMPTION`, reference `WMPC-GCTR-<redemption_uid>` |
| Provider-confirmed payout | DEBIT / `WITHDRAWAL`, reference = withdrawal reference |
| Provider reversal after completion | CREDIT / `ADJUSTMENT`, reference `<reference>-REVERSAL` |

Reservations (`wallets.frozen_balance`) are **not** ledger rows: a reservation is
a hold, not money. The debit row exists only after the provider confirms.

### 3.5 What the payer must never do

* Pay from an empty pool. `dispatchWithdrawal` re-reads
  `giftcardFundingPosition` **immediately before** the transfer instruction; if
  the pool does not cover it, the withdrawal stays `PENDING`
  (`provider_status = FUNDING_UNAVAILABLE`) and is retried automatically once
  confirmed funds arrive.
* Invent a balance. `MARKETPLACE_SETTLEMENT` only grows from confirmed
  settlements, never from a manual adjustment on a customer bucket
  (`422 FUNDING_ADJUSTMENT_FORBIDDEN`).
* Spend the same funds twice. Reservations are taken under `SELECT … FOR UPDATE`
  with a `balance − frozen − holds ≥ total` predicate.

---

## 4. Eligibility: what can be withdrawn, right now

`withdrawability.service.ts` derives (never stores) the answer:

```
withdrawable = wallet.balance − wallet.frozen_balance − active redemption holds
```

An **active hold** is money that must stay put:

| Reason | When | Released by |
| --- | --- | --- |
| `SETTLEMENT_HOLD` | provider-confirmed proceeds younger than `settlement_hold_minutes` | the clock |
| `RISK_REVIEW` | the redemption is `flagged_for_review` | finance clearing the flag |
| `DISPUTED` | the redemption is `DISPUTED` | resolution |

Unsettled/unverified/rejected redemptions never appear as holds because they were
never credited. Holds are derived from durable rows, so a lost job cannot release
one. The held total is capped at `balance − frozen`, so a completed withdrawal can
never make the wallet look more restricted than it is.

`settlement_hold_minutes` defaults to **0** because the credit already requires a
provider-confirmed settlement; any extra risk window is a deliberate Super Admin
decision, not a hidden delay.

---

## 5. Configuration (`platform_settings.gift_card_redemption_policy`)

Edited at **Super Admin → Configuration → Gift card redemption & instant
withdrawals** (`GiftCardWithdrawalPanel`). One row; normalisation is fail-closed
(an invalid value falls back to the safe default, never to "allow everything").
Every withdrawal stores the effective values it was authorised under in
`wallet_withdrawals.policy_snapshot`, so changing the policy never rewrites
history.

| Field | Default | Meaning |
| --- | --- | --- |
| `redemption_enabled` | `true` | customer gift-card redemption |
| `instant_withdrawals_enabled` | `true` | instant payout engine (still needs the deployment gate) |
| `allowed_brands` / `allowed_countries` | `[]` | allowlist; empty = every configured product |
| `payout_gateways` | `PAYSTACK`, `FLUTTERWAVE` | permitted payout providers |
| `paused_globally` / `paused_gateways` / `pause_reason` | off / `[]` / `null` | operational stop switches |
| `min_withdrawal_ngn` | `100` | per-request minimum |
| `max_withdrawal_ngn` | `1 000 000` | per-request maximum |
| `daily_withdrawal_limit_ngn` | `2 000 000` | rolling UTC-day amount |
| `daily_withdrawal_count_limit` | `10` | rolling UTC-day count |
| `fee_type` | `FLAT` | `NONE` / `FLAT` / `PERCENT` |
| `fee_flat_ngn`, `fee_percent`, `fee_min_ngn`, `fee_max_ngn` | `0`, `0`, `0`, `null` | exact fee maths (bigint minor units, half-up) |
| `fee_bearer` | `CUSTOMER` | who pays the fee |
| `settlement_hold_minutes` | `0` | post-settlement risk window |
| `review_threshold_ngn` | `null` | amounts at/above this need a risk review |
| `review_new_beneficiary` | `false` | first payout to a beneficiary needs a review |
| `max_withdrawals_per_hour` | `5` | velocity guard → risk review |
| `processing_target_seconds` | `60` | initiation target (UX only) |
| `provider_confirmation_target_seconds` | `300` | confirmation target (UX + delay flag only) |

Fees are always computed server-side. A client-supplied fee that does not match
is rejected (`422 WITHDRAWAL_FEE_MISMATCH`); a fee at or above the principal is
refused (`422 WITHDRAWAL_FEE_EXCEEDS_AMOUNT`).

### Deployment gates (independent of the policy)

| Variable | Effect |
| --- | --- |
| `WMPC_GIFT_CARD_TRADING_ENABLED` + `…_AUTHORIZATION_APPROVAL_ID` + `…_SETTLEMENT_APPROVAL_ID` | trading + the payout surface exist at all |
| `WMPC_INSTANT_WITHDRAWALS_ENABLED` + `WMPC_INSTANT_WITHDRAWALS_APPROVAL_ID` | customer money may leave the platform |
| `WMPC_WITHDRAWAL_WORKER_ENABLED` | the automatic worker loop runs |
| `WMPC_WITHDRAWAL_WORKER_INTERVAL_MS` (default 45 000, floor 30 000) | worker period |
| `WMPC_WITHDRAWAL_POLL_SECONDS` (default 60) | provider re-check interval for `PROCESSING` |
| `WMPC_LEGACY_WALLET_WITHDRAW_ENABLED` (default false) | re-enables the retired direct-debit endpoint |

All default to off/empty in `.env.example`. A missing or short approval id keeps
withdrawals closed with `503 INSTANT_WITHDRAWALS_NOT_RELEASED`.

---

## 6. The workflow, step by step

1. **Withdraw** — customer opens *Wallet* or */dashboard/gift-card-trading*.
2. **Destination + amount** — verified NGN bank account (provider-verified at
   creation), amount, payout provider; the fee and total debit are previewed from
   the server policy.
3. **Validation** — release gates, policy, pause state, min/max, daily
   amount/count, velocity, brand/region, verified beneficiary, withdrawable funds,
   funding pool, adapter configuration.
4. **Atomic reservation** — inside one transaction: idempotency replay check,
   usage counters, withdrawability check, `SELECT … FOR UPDATE` on the wallet,
   `balance − frozen − holds ≥ total`, then `frozen_balance += total` and the
   `PENDING` row with `policy_snapshot`.
5. **Automatic submission** — `dispatchWithdrawal` (no admin action) verifies
   funding again, then submits to the provider with the row's unique `reference`.
6. **Reference + status** — `provider_transfer_code` and `provider_status` are
   stored; acceptance is held at `PROCESSING`, never `COMPLETED`.
7. **Confirmation** — signed webhook (`processPayoutWebhook`, replay window,
   `[gateway, event_id]` unique, signature-verified) or provider status query.
8. **Success** — COMPLETED requires the provider's **exact amount** to equal
   `total_debit_ngn`; otherwise `409 PAYOUT_AMOUNT_MISMATCH` and the funds stay
   reserved. On success: wallet DEBIT + funding movement + notification.
9. **Definitive failure** — the reservation is released (`frozen_balance -=`),
   the row becomes `FAILED`, no ledger debit, no funding movement.
10. **Unknown outcome** — the row stays `PROCESSING` with
    `INITIATION_UNKNOWN`; the worker asks the provider. It never re-submits.

Idempotency: `idempotency_key` (request), `reference` (transfer), funding
`movement_key`, webhook `[gateway, event_id]`. A retried call, a duplicate webhook
or a second worker replica cannot pay twice.

### Worker (`instantWithdrawal.job.ts`)

Every tick (floor 30 s, so the ≤ 1 min initiation target is achievable):

1. repair any missing funding booking for completed/reversed rows,
2. poll `PROCESSING` rows whose `last_synced_at` is older than the poll interval,
3. submit `PENDING`, non-risk-held rows created in the last 24 h.

Run it on demand with `POST /api/v1/gift-card-trading/admin/withdrawals/process-now`.

---

## 7. Statuses and what the customer sees

| Internal | Customer copy (`statusDetail`) |
| --- | --- |
| `PENDING`, no review | "Queued for automatic submission to the payout provider." |
| `PENDING`, `review_status=PENDING` | "Held for a risk check … no money has moved and your funds stay reserved." |
| `PENDING`, `FUNDING_UNAVAILABLE` | "Queued … cleared payout funds are not confirmed yet. It will be submitted automatically." |
| `PROCESSING` within target | "Submitted to the payout provider. We are waiting for the provider to confirm the transfer." |
| `PROCESSING` past target | "Your bank or payout provider has not confirmed the transfer yet. It is being checked automatically; no duplicate transfer will be created." |
| `FAILED` | "The transfer did not go through: … Your funds were released back to your available balance." |
| `REVERSED` | "The provider reversed this transfer. The amount was credited back to your wallet." |
| `COMPLETED` | "Paid. Your bank confirmed the transfer on <UTC timestamp>." |

`COMPLETED` is impossible without a provider-confirmed response. No screen shows
an arrival time the provider has not demonstrated.

### Notifications

| Event | Channel |
| --- | --- |
| Redemption submitted / verified / rejected | in-app + email |
| Redemption settled, wallet credited | in-app + email |
| Withdrawal reserved for risk review | in-app + email |
| Withdrawal submitted (processing) | in-app |
| Withdrawal queued for funding | in-app + email |
| Withdrawal completed | in-app + email |
| Withdrawal failed (funds released) | in-app + email |
| Withdrawal reversed (funds restored) | in-app + email |

Notifications are best-effort: the ledger/withdrawal row is authoritative and the
UI always re-reads it.

---

## 8. Security and compliance

* **Provider authorization only.** Value comes from a provider response, never
  from a form field. Adapters verify webhook signatures with a replay window and
  map statuses conservatively (unknown → `PROCESSING`).
* **Duplicate redemption prevention.** Unique `active_code_fingerprint`; the
  fingerprint is cleared when a redemption is terminal.
* **Secret handling.** Card codes/PINs AES-encrypted, purged on terminal status,
  masked everywhere, stripped from logs/audit/webhook payloads.
* **Authorization.** Customer endpoints require authentication and ownership
  checks; admin endpoints require `ADMIN`/`SUPER_ADMIN`, and policy changes,
  pauses and manual retries require `SUPER_ADMIN` and write audit rows
  (actor, action, entity, timestamp, reason, transaction).
* **Idempotency + locking** as described in §6.
* **Limits, velocity and risk exceptions** as described in §5; manual review is
  exception-only and never a mandatory queue.
* **AML/consumer protection.** Provider-verified beneficiaries, amount/velocity
  caps, auditable ledger, per-request policy snapshot, and an explicit
  "we never promise an arrival time" copy rule.

---

## 9. HTTP surface

Customer (authenticated):

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/v1/gift-card-trading/payouts/withdrawability` | balance, reserved, holds, withdrawable, limits/fees |
| GET | `/api/v1/gift-card-trading/payouts/withdrawals` | own withdrawals with `statusDetail` |
| POST | `/api/v1/gift-card-trading/payouts/withdrawals` | create (requires `Idempotency-Key`) |
| POST | `/api/v1/gift-card-trading/payouts/withdrawals/:id/verify` | ask the provider now |
| GET | `/api/v1/gift-card-trading/payouts/bank-accounts` · `POST` | verified beneficiaries |
| GET | `/api/v1/gift-card-trading/redemptions[/:id]` | own redemptions |
| POST | `/api/v1/gift-card-trading/quotes` · `/redemptions` | quote + submit |

Admin / Super Admin:

| Method | Path | Role |
| --- | --- | --- |
| GET | `/admin/withdrawal-policy` | ADMIN |
| PUT | `/admin/withdrawal-policy` | SUPER_ADMIN (`confirmInstantWithdrawals` to switch on) |
| POST | `/admin/withdrawals/pause` | SUPER_ADMIN (reason required) |
| GET | `/admin/withdrawals/summary` | ADMIN |
| GET | `/admin/withdrawals/queue` | ADMIN |
| POST | `/admin/withdrawals/:id/review` | ADMIN (risk exceptions only) |
| POST | `/admin/withdrawals/:id/retry` | SUPER_ADMIN |
| POST | `/admin/withdrawals/process-now` | SUPER_ADMIN |
| POST | `/admin/payouts/reconciliation/run` | SUPER_ADMIN |

Webhooks (public, signature-verified): `POST /webhooks/payouts/:gateway`,
`POST /webhooks/providers/:provider`.

`POST /api/v1/wallet/withdraw` (the legacy direct-debit endpoint that marked a
withdrawal `COMPLETED` with no provider transfer) now returns
`410 LEGACY_WALLET_WITHDRAW_RETIRED` unless
`WMPC_LEGACY_WALLET_WITHDRAW_ENABLED=true`.

---

## 10. Providers, brands and regions that still need integration

Nothing here blocks staging, and nothing here may be enabled as "live" on the
strength of a manual desk.

| Gap | What is missing | Required before live |
| --- | --- | --- |
| Buyback provider contract | `RestBuybackProviderAdapter` implements the generic REST contract; a real provider needs its own base URL, sandbox credentials, webhook secret and status vocabulary verified | signed provider agreement + sandbox settle + webhook signature test |
| Reloadly | implemented as **rate discovery only** — it cannot verify or settle a card on its own | do not use it as a settlement source |
| Controlled manual desk | `ControlledManualDeskAdapter` is for human-operated trades | must never auto-credit; keep `manualReviewOnly` |
| Brand coverage | depends on the contracted provider's product catalogue (Apple, Amazon, Steam, Google Play, Xbox, Razer, etc.); WMPC only enables products the provider confirms | provider product list + per-brand rate test |
| Regions | NGN payouts via Paystack/Flutterwave only; other currencies/regions need a new payout adapter (`payoutAdapter.ts`) and a `CUSTOMER_WALLET_LIABILITY` bucket per currency | new adapter + funding account per currency |
| Payout methods | bank transfer only; mobile money / wallet rails are not implemented | new adapter capability + policy field |

---

## 11. Go-live checklist (all must be true)

1. `WMPC_INSTANT_WITHDRAWALS_ENABLED=true` **and** a real
   `WMPC_INSTANT_WITHDRAWALS_APPROVAL_ID` in the deployment (not in git).
2. Super Admin enabled instant withdrawals with the staging confirmation ticked.
3. Funding arrangement verified: `MARKETPLACE_SETTLEMENT` holds provider-confirmed
   money and `giftCardFundingPosition` reports `sufficient: true`; the provider
   balance has been entered/confirmed (never guessed).
4. Provider sandbox (or production with a real test transfer) confirmed a payout
   end to end, including a signed webhook.
5. Reconciliation run shows no `FUNDING_UNAVAILABLE`, no amount mismatch, no
   unknown transfer older than the poll interval.
6. Duplicate-payout protections exercised: concurrent request, retried webhook,
   worker + API race (§12 tests AC-05, AC-16).
7. Limits, fees and risk thresholds reviewed by finance for the launch currency.
8. Support runbook handed over (pause per provider, retry, review queue).

Until all eight are true, **live withdrawals stay off**. Staging evidence is not
production evidence.

---

## 12. Test evidence (2026-10-25)

Migration: `20261025140000_gift_card_instant_withdrawal` (additive: review state,
policy snapshot, funding keys/indices). Applied on the embedded PostgreSQL 17
database with FORCE RLS: **111 migrations applied, 735 tables ENABLE RLS, 62 FORCE
RLS** — no policy was weakened.

```bash
# from backend/
WMPC_RUN_DB_TESTS=1 node --env-file=.env.local \
  ./node_modules/vitest/vitest.mjs run \
  tests/giftCardInstantWithdrawalDb.test.ts \
  tests/giftCardInstantWithdrawalPolicy.test.ts
npm run typecheck
```

| Suite | Tests | Result |
| --- | --- | --- |
| `giftCardInstantWithdrawalDb.test.ts` | 17 | **17 / 17 pass** |
| `giftCardInstantWithdrawalPolicy.test.ts` | 8 | **8 / 8 pass** |
| Full regression (payout + gift-card + platform suites) | 22 files / 224 tests | **224 / 224 pass** |
| `npm run typecheck` | — | only the pre-existing `auth.service.ts(358,27)` baseline error |

Acceptance index:

| Case | What it proves |
| --- | --- |
| AC-01 | release gate fails closed: nothing reserved, nothing submitted |
| AC-02 | only a provider-confirmed settlement credits the wallet **and** funds the pool; a submitted card credits nothing |
| AC-03 | eligible withdrawal is submitted automatically (no admin approval), `policy_snapshot` recorded, initiation well inside 60 s |
| AC-04 | above maximum / below minimum / above withdrawable all refused |
| AC-05 | two concurrent full-balance requests → exactly one payout, one ledger debit |
| AC-06 | fee computed server-side, client fee rejected, revenue booked |
| AC-07 | settlement hold keeps fresh proceeds non-withdrawable, released by the clock |
| AC-08 | risk exception reserved + not paid, admin approve dispatches, reject releases |
| AC-09 | global pause, per-provider pause, provider permission — and a pause stops an already-queued transfer |
| AC-10 | wallet money without a provider settlement cannot be paid out |
| AC-11 | unknown outcome stays `PROCESSING`, never re-sent, worker confirms |
| AC-12 | definitive failure releases the reservation, no ledger debit |
| AC-13 | provider reversal restores the wallet and reverses the funding |
| AC-14 | daily count/amount limits; legacy endpoint retired |
| AC-15 | finance queue exposes real states; worker pass is clean |
| AC-16 | a retry cannot create a second transfer |
| AC-17 | a duplicate-reference rejection never releases funds while a transfer may exist |

Frontend: `npx tsc --noEmit` exit 0 and `npx eslint` clean on the three touched
files.

---

## 13. Runbook

| Symptom | Action |
| --- | --- |
| Withdrawals failing with `PAYOUT_FUNDING_UNAVAILABLE` | check the funding pool in **Configuration → Gift card redemption & instant withdrawals**; confirm the settlement proceeds booking and the provider balance. Withdrawals stay queued and resume automatically. |
| Provider outage | pause that provider (`POST /admin/withdrawals/pause` with `pausedGateways`), leave the others running. In-flight transfers keep their real status. |
| Unknown transfer older than the poll interval | `POST /admin/withdrawals/process-now`; if still unknown after the provider's own SLA, treat it as an incident — do **not** manually mark it completed or re-send it. |
| Amount mismatch on completion | funds stay reserved (`409 PAYOUT_AMOUNT_MISMATCH`); investigate with the provider, use the reversal path if the provider reversed. |
| Risk-flagged redemption | clear the flag on the redemption, then the derived hold disappears; no wallet write is needed. |
| Legacy endpoint needed temporarily | set `WMPC_LEGACY_WALLET_WITHDRAW_ENABLED=true` only while an out-of-band payout process exists, and record why in the change log. |
