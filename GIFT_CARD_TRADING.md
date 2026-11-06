# WMPC — Third-Party Gift Card Trading, Redemption & Payout

**Session 38 implementation note · 2026-10-20**

## Status at a glance

A third-party gift-card trade module has been added alongside—not inside—the WMPC-branded gift-card platform and the external gift-card *sales* marketplace. It is **not production enabled**. No approved customer-card buyback provider, provider credentials, commercial settlement approval, or real-provider sandbox evidence is present in this checkout. The module therefore fails closed: provider rows and products default disabled; no provider capability is inferred from a brand name; Reloadly is classified as issuance/rate discovery only and is explicitly unable to buy back, verify, or settle customer-submitted cards.

The generic REST adapter is an integration boundary with strict request, status, timeout, signature, and idempotency contracts. It is not evidence that a real provider implements that contract. Do not enable a provider or product until it is selected, contracted, legally reviewed, integrated against its official current docs, and tested in its approved sandbox.

### Runtime release switch

Customer-facing catalogue, quotes, redemption submission, beneficiary verification, bank listing, and the dedicated wallet withdrawal initiation fail closed unless all three deployment variables are explicitly approved:

- `WMPC_GIFT_CARD_TRADING_ENABLED=true`
- `WMPC_GIFT_CARD_TRADING_AUTHORIZATION_APPROVAL_ID=<opaque approval/ticket reference>`
- `WMPC_GIFT_CARD_TRADING_SETTLEMENT_APPROVAL_ID=<opaque approval/ticket reference>`

The toggle defaults to `false`; enabling it without either approval reference fails backend environment validation. These are non-secret evidence references, not substitutes for the provider contract, legal review, settlement evidence, or WMPC release approval. Provider configuration, quote polling, webhook processing, and reconciliation of already-started transactions remain separate controls; keep reconciliation active when shutting off new customer trades.

## 1. Architecture and integration-point audit

| WMPC authority | Existing implementation | Gift-card trade integration |
|---|---|---|
| Authentication and backend role checks | `authenticate`, `requireRoles`, JWT-backed identity, route middleware | Customer routes require authentication. Admin routes require ADMIN/SUPER_ADMIN; provider/secret/catalogue actions require SUPER_ADMIN. |
| Tenant/RLS | `withTenantContext`, AsyncLocalStorage GUCs and PostgreSQL RLS | Customer quotes/redemptions/bank beneficiaries/withdrawals use record-derived user tenant contexts. Provider operations use platform service context. All new tables have FORCE RLS. |
| Wallet and ledger | `Wallet`, `WalletLedger`, `wallet.service.ts` | Settlement credits use `creditWalletExactInTx` in the existing wallet and immutable ledger. No second wallet or balance is introduced. |
| Available balance and withdrawal holds | `Wallet.balance`, `Wallet.frozen_balance`, `Wallet.is_frozen` | Initiation reserves funds in `frozen_balance` under `SELECT … FOR UPDATE`; only final provider confirmation moves balance and creates the withdrawal debit ledger row. Failed transfers release the reservation; confirmed reversals post one compensating credit. |
| Secrets | `SecretEntry`, `encryptSecret`, `secretsMasterKey`, secret overview | Provider API keys and webhook secrets are stored in the existing encrypted vault. Provider API responses expose presence and masked tails only. |
| Existing gift-card modules | WMPC first-party cards and external gift-card sales are separate systems | New `gift_card_trade_*` tables and routes avoid mutating either module's model or lifecycle. |
| Notifications | `notification.service.notify` | Customer settlement and final payout notifications are best-effort after committed financial events. |
| Operations | `startWorkers()` and `startSweepSchedulers()` | Existing scheduler sweeps quote expiry, provider polling/retry, settlement reconciliation, and payout status reconciliation. Durable statuses and retry timestamps are persisted in PostgreSQL. |

## 2. Provider/capability matrix

| Adapter/category | Quote | Verify | Customer-card buyback | Financial settlement | Current conclusion |
|---|---:|---:|---:|---:|---|
| Reloadly / `RATE_DISCOVERY` | No buyback quote | No | **No** | **No** | Issuance products are not customer-submitted redemption products. Adapter hard-fails buyback calls. |
| Generic `BUYBACK_API` REST contract | If contract supports it | If contract supports it | If contract supports it | Only explicit final settlement reference + amount | Disabled until a selected, authorized provider and its official API contract are verified. Capabilities default false. |
| `CONTROLLED_DESK` | No automated quote | Manual review | Controlled/manual | Never auto-settles | No UI or API path can turn review into an automatic wallet credit. |
| Paystack / Flutterwave bank payout | Not applicable | Bank beneficiary resolution | Not applicable | Final transfer success/failure/reversal | Real adapters use the existing Nigerian payout rails; they fail closed without credentials. A queued/accepted transfer is still PROCESSING. |

No brand or rate is bundled or seeded. Supported catalogue rows must be provider-discovered or explicitly maintained by an audited Super Admin, and remain disabled unless the product, provider capability, provider health, and rate-freshness gates all pass.

## 3. Customer lifecycle and financial controls

1. `GET /api/v1/gift-card-trading/products` returns only enabled products with an enabled, healthy provider and an available, fresh rate.
2. `POST /quotes` verifies the provider still lists the exact provider product code, brand, region, card currency and card type; obtains a fresh provider quote or uses an explicitly configured admin rate; calculates gross/fee/net in integer fixed-point arithmetic; and stores an immutable, expiring quote snapshot.
3. `POST /redemptions` requires a fresh quote, `Idempotency-Key`, customer authorization, provider-specific required card evidence and no account credentials. The initial `PENDING_SUBMISSION` row and status event commit before provider I/O. Sensitive card credentials are AES-256-GCM encrypted; keyed HMAC fingerprints prevent reuse. Provider API and webhook responses are sanitized.
4. Provider states are mapped separately: accepted → `SUBMITTED`; card verification → `VERIFIED`; clearing → `SETTLEMENT_PENDING`. None credit the wallet.
5. Only an explicit provider final settlement with a non-empty settlement reference and amount equal to the accepted quoted net can reach `SETTLED`. Missing/mismatched settlement evidence becomes `DISPUTED` and creates reconciliation evidence; it does not credit the wallet.
6. The settlement and existing WMPC `WalletLedger` credit commit atomically. A deterministic unique ledger reference and state gate prevent duplicate credits across webhook retries, polling, and concurrent reconciliation.
7. A withdrawal requires a WMPC-verified bank beneficiary and sufficient available balance. The wallet reservation is retained while provider outcome is pending/unknown. Debit ledger is posted only after final provider success. Final failure releases the reservation; reversal produces a single compensating ledger credit.

### Money arithmetic

`decimalMoney.ts` parses decimal strings/Prisma decimals into `bigint` kobo and four-decimal rate units. Quote, fee, net, bank withdrawal, payout reversal, and reconciliation calculations do not use IEEE-754 floating-point math. `creditWalletExactInTx` posts exact Prisma decimal amounts into the existing Wallet/WalletLedger authority.

### Sensitive data

- AES-256-GCM, HKDF domain-separated encryption key derived from WMPC's canonical secrets master key.
- HMAC-SHA256 with separate domain key for gift-card code and bank-account duplicate fingerprints.
- Raw card codes/PINs and bank numbers are not returned in customer/admin list/detail APIs, status events, audit metadata, ordinary logs, or webhook records.
- Card credentials are erased from the redemption record once it reaches a terminal state. Provider retention requirements must be agreed before production launch.
- No third-party account passwords, cookies, OTPs, or sessions are accepted.

## 4. Database and migration plan

Migration: `backend/prisma/migrations/20261020120000_gift_card_trading_redemption/migration.sql`.

Eleven additive tables: `gift_card_trade_providers`, `gift_card_trade_products`, `gift_card_trade_rate_history`, `gift_card_trade_quotes`, `gift_card_trade_redemptions`, `gift_card_trade_status_events`, `gift_card_trade_webhook_events`, `gift_card_trade_reconciliations`, `customer_bank_accounts`, `wallet_withdrawals`, `wallet_withdrawal_webhook_events`.

All monetary columns use PostgreSQL `DECIMAL`; unique keys protect quote/redemption/idempotency/provider event/settlement/ledger identity. Foreign keys and FORCE RLS tenant policies are installed for every new table.

Rollback: `backend/scripts/gift-card-trading-rollback.sql`. Before rollback, disable new trades, finish or cancel in-flight trades and payouts, export reconciliation history, and archive records. The rollback never deletes WMPC's Wallet or WalletLedger entries; reconciliation archives and financial ledger history must be retained under WMPC policy. The migration is forward-only in production; review database backups and the full transaction/reversal state before any rollback.

Privacy registry: `backend/src/services/dataSubjectRights.service.ts` classifies quotes, redemptions, bank accounts and withdrawals. Financial records are retained/anonymised per the existing financial-record legal basis; credential columns are not exported. `backend/scripts/tenant-rls-gift-card-trading-backfill-audit.sql` checks null tenant attribution on customer-owned rows.

## 5. API surface

Customer, authentication required:

- `GET /api/v1/gift-card-trading/products`
- `POST /api/v1/gift-card-trading/quotes`
- `POST /api/v1/gift-card-trading/redemptions`
- `GET /api/v1/gift-card-trading/redemptions` and `GET .../redemptions/:id`
- `GET/POST /api/v1/gift-card-trading/payouts/bank-accounts`
- `GET /api/v1/gift-card-trading/payouts/banks?gateway=PAYSTACK|FLUTTERWAVE`
- `POST /api/v1/gift-card-trading/payouts/withdrawals` (`Idempotency-Key` required)
- `GET /api/v1/gift-card-trading/payouts/withdrawals`
- `POST /api/v1/gift-card-trading/payouts/withdrawals/:id/verify`

Admin/Super Admin:

- `/api/v1/gift-card-trading/admin/providers` (read; Super Admin create/update)
- `/admin/providers/:id/secrets`, `/test`, `/sync` (Super Admin)
- `/admin/products` (read), POST/PATCH product configuration (Super Admin)
- `/admin/redemptions`, `/admin/redemptions/:id/transition`
- GET/POST `/admin/reconciliation` and payout reconciliation

Public callback paths (no JWT; signatures are mandatory):

- `POST /api/v1/gift-card-trading/webhooks/providers/:provider`
- `POST /api/v1/gift-card-trading/webhooks/payouts/:gateway`

## 6. Operational runbook

1. Obtain the selected buyback provider's contract, official API docs, sandbox access, supported card/country/currency list, webhook signing rules, status matrix, fee schedule, settlement account, settlement confirmation guarantee, and data-retention/deletion terms.
2. Obtain WMPC legal/compliance approval for card issuer terms, jurisdiction, AML/KYC, consumer disclosure, data processing, and customer support/dispute process.
3. Configure `SECRETS_MASTER_KEY` using WMPC's secret-management deployment procedure. Configure credentials only through the Super Admin configuration route/UI; do not put them into migrations, `.env.example`, issue descriptions, tests, or source.
4. Register provider in SANDBOX, store encrypted credentials, test the provider connection, sync only provider-returned products. Verify exact catalogue item identifiers and per-country/per-currency capability.
5. Enter rate/fee limits from provider quotes or an audited rate table. Keep stale rates and products disabled. Compare provider gross quote with WMPC's decimal calculation.
6. Run provider sandbox tests for submission, rejection, verification, pending settlement, final settlement, duplicate event, bad signature, provider timeout, bank verification, payout pending/failure/reversal, and provider reconciliation. Confirm provider settlement funds are actually recoverable before test crediting.
7. Reconcile settlement report ↔ gift-card trade row ↔ WMPC WalletLedger; confirm only one `GIFT_CARD_REDEMPTION` credit exists and withdrawal is through existing wallet balance/ledger.
8. Monitor provider health, open circuits, stuck transactions, `UNSETTLED_CREDIT`, `MISSING_LEDGER`, `DUPLICATE_LEDGER`, and `AMOUNT_MISMATCH` rows. Suspend products and provider immediately on outage or discrepancy. Never use admin wallet-balance edits.
9. To disable: set products and provider disabled; keep reconciliation/payout sweeps active until all pending transactions resolve. Do not remove credentials while active transfers/webhooks still need confirmation.

## 7. Verification performed in this workspace (2026-10-20)

**Passed**

- Fresh-database migration verification previously applied the full 94-migration chain, including this additive migration, to embedded PostgreSQL 17.10. New gift-card trade tables are FORCE RLS; schema/baseline migration checks pass.
- `npm run lint` passed in both backend and frontend; frontend `npm run typecheck` passed.
- Frontend production build passed: 357 generated static pages; shared first-load JavaScript 103 kB.
- Security posture (769 source files / 9 rules), personal-data registry (127 tables), baseline migration check, OpenAPI/GraphQL/SDK/docs-portal/diagram drift checks, and verified inventory all passed.
- Frontend-to-OpenAPI contract tests passed after the generated spec was corrected to include nested admin-router endpoints; regression checks now pin admin RBAC in `backend/tests/openapiSpec.test.ts`.
- New gift-card trading PostgreSQL lifecycle/payout tests passed **4/4** against local embedded PostgreSQL, including no credit before settlement, duplicate signed webhook idempotency, rejection of account credentials, verified beneficiary, withdrawal hold, final debit, and reversal. The test process logged expected Redis connection-refused warnings; its PostgreSQL-backed behavior passed.
- Full backend suite: **2,916 passed, 8 failed, 291 skipped**. The eight failures are existing homepage/static-source assertions in `b2bHomepage`, `christmasHomepage` (three), `commerceHomepage`, `enterpriseHomepage`, `partsXviXxiCommerce`, and `sourcingHomepage`; none is in the gift-card trading implementation. Full frontend suite: **667 passed, 1 failed**; the remaining failure is the existing navigation-catalog assertion that `/auctions` is absent from the site catalog/system-route allowlist. `ProductDetailReliability` and `ProductDetailLayout` focused tests pass (22/22); `formatNaira` now renders “Price unavailable” for missing/non-finite API price data rather than throwing or displaying a fabricated zero.

**Not passed / incomplete**

- Backend strict typecheck was attempted twice, but the TypeScript child process was terminated by `SIGKILL` while using the configured 3,328 MiB heap budget, including on a standalone rerun. This is an environment/resource failure, not a reported TypeScript diagnostic; backend lint and the focused/full Vitest checks pass. Do not claim backend typecheck is green.
- No third-party buyback provider was selected or sandbox-tested. No provider credentials, settlement approval/evidence, bank payout sandbox evidence, live withdrawal test, legal approval, hosted staging validation, or production deployment exists. There is no evidence of production eligibility or provider recoverability. This feature must remain disabled; the release gate is not met.

## 8. Latest continuation recheck (2026-10-21)

- Full backend suite: **2,924 passed, 291 skipped** across 230 passing test files. Full frontend suite: **668 passed** across 82 test files. The skipped tests include database-gated suites; the current run did not validate the gift-card PostgreSQL lifecycle against a live database.
- Frontend typecheck/lint and backend lint passed. Prisma offline generation validated 736 models and 89 enums. `git diff --check` passed.
- Backend typecheck was retried with a 3,072 MiB heap. It reached the V8 heap limit and terminated with `SIGABRT`/out-of-memory, without producing a TypeScript diagnostic; do not report the backend typecheck as passed.
- A second release-control layer is now implemented: the module's customer-facing trade and dedicated payout entrypoints remain unavailable unless `WMPC_GIFT_CARD_TRADING_ENABLED=true` and separate authorization and settlement approval references are supplied. Startup validation rejects an enabled toggle without both references. The example environment files keep this toggle false.
- The production gate remains **not met**. No real buyback provider, current official provider API documentation, credentials, approved sandbox evidence, settlement approval/evidence, legal approval, or production deployment was verified in this continuation. Do not enable the capability or describe test-only provider fixtures as real provider success.

## 9. Instant redemption → wallet → withdrawal (2026-10-25, Session 39)

The money path that follows a verified redemption is now complete and documented
in `docs/ops/gift-card-instant-withdrawal.md`:

- Only an authorized provider's confirmed settlement credits the wallet (and books
  `giftcard_proceeds` in the centralized funding ledger). A submitted card, image or
  PIN credits nothing.
- Withdrawable funds are derived as `balance − reserved − holds`, where holds are
  settlement windows, risk reviews or disputes. Unsettled, disputed and risk-held
  money is never immediately withdrawable.
- Eligible withdrawals are submitted automatically (target ≤ 1 minute to the
  provider) with an atomic reservation, a server-computed fee and no per-transaction
  Super Admin approval. Manual review exists only for configured risk exceptions.
- Money only leaves through the configured payout funding pool; an empty pool parks
  the request instead of paying from invented funds. `COMPLETED` requires an exact
  provider-confirmed amount.
- Two independent switches still gate live money: the deployment release gate
  (`WMPC_INSTANT_WITHDRAWALS_ENABLED` + approval id) **and** the Super Admin policy.
  Both default to off. The production gate in §7 therefore remains **not met**.
- The legacy `POST /wallet/withdraw` endpoint (immediate debit, `COMPLETED` with no
  provider transfer) is retired and returns `410 LEGACY_WALLET_WITHDRAW_RETIRED`
  unless `WMPC_LEGACY_WALLET_WITHDRAW_ENABLED=true`.

## 10. Buyback provider selection — outstanding item (2026-11-06)

**Status: BLOCKED — no live provider selected or approved.** Candidate providers
identified for evaluation only — **Prestmit** (priority candidate), **Sogo Africa**,
**NPay Africa**, **Ravex** — in that recommended evaluation order. Their advertised
capabilities (rate calculation, webhooks, NGN payout, transaction lifecycle) are
**not** verified WMPC integrations and must not be treated as confirmed partners.

Before any provider is selected, the ten-step evaluation applies: official API docs
and developer access; auth/permissions/credential management; supported
brands/countries/currencies/card formats; real-time quotation and rate-expiry
handling; submission/verification/status endpoints; webhook signatures, replay
protection and idempotency; NGN settlement, payout and reconciliation; fees, limits
and commercial terms; sandbox end-to-end testing; explicit approval before live
transactions. The architecture above stays provider-neutral with individual
adapters, and no provider receives direct unrestricted access to WMPC customer
wallets or financial records.

Activation restrictions (unchanged): provider selection **PENDING**, provider API
verification **NOT VERIFIED**, sandbox integration **PENDING**, live provider
connection **NOT APPROVED**, live gift-card trading / automatic wallet crediting /
automated payouts **DISABLED**. No provider credentials may be invented, no API
access assumed, and no customer wallet credited from unverified provider responses.
Production activation requires a selected provider, verified API access, sandbox
certification, reconciliation evidence and explicit authorization.

**Final status: `GIFT_CARD_PROVIDER_SELECTION = PENDING`; `LIVE_PROVIDER_INTEGRATION = NOT_APPROVED`; `LIVE_TRADING = DISABLED`.**
