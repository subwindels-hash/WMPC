# WMPC — Gift Card Platform (Part XXII, Steps 281–290, v4.6 + v4.8)

Complete lifecycle for creating, issuing, distributing, redeeming, securing, tracking, and managing digital + physical gift cards. **Designed to complement — not duplicate — the existing Wallet (Steps 8–9), Escrow (Section 16), and Coupon/Loyalty systems**: settlement uses ledger categories, redemption credits the wallet, fraud checks reuse the Fraud Engine (Step 10).

## The ten steps (all delivered — Session 21 core + Session 25 Batch 2 polish)

| Step | Capability | Models / helpers |
|---|---|---|
| 281 | **Generation Engine** | `GiftCardTemplate` (design/denominations), `GiftCardBatch` (batch_number/quantity), `GiftCard` (code `WMPC-HEX`, amount, currency) — 16 card types (digital/physical/PDF/QR/barcode/NFC/virtual-wallet/corporate/employee-reward/promotional/multi-vendor/multi-currency/subscription/event/charity/cashback); `generateCardCode`/`generateBatchNumber` |
| 282 | **Secure Issuance & Lifecycle** | `GiftCardLifecycleEvent` — state machine `UNACTIVATED→ACTIVE→REDEEMED/SUSPENDED/EXPIRED/REVOKED` via `cardLifecycle`; spec lifecycle Draft→…→Archived; cryptographically-random codes; lifecycle audit trail |
| 283 | **Marketplace & Distribution** | `GiftCardListing` (seller/price/stock) + `GiftCardDistribution` (channel email/sms/print/link/POS; scheduled delivery, personalized messages, group gifting); delivery via Notification Center Step 152 |
| 284 | **Wallet Integration** | Balance inquiry + partial redemption + combine cards + remaining-balance tracking + transaction history + expiration reminders — `redemptionBalance` (balance/canRedeem); Apple/Google Wallet where supported |
| 285 | **Vendor & Corporate Management** | `CorporateGiftCardProgram` (budget/spent, purpose rewards/incentives/client_gifts/employee_perks); vendor portal for campaigns/sales reports/branding |
| 286 | **Security, Fraud & Compliance** | `GiftCardSecurityCheck` (fraud_scan/velocity/geofence/device_binding/activation_limit) — `securityRiskScore` BLOCK/FLAG/ALLOW; duplicate-redemption prevention; reuses Fraud Engine Step 10 |
| 287 | **Redemption & Payment Integration** | `GiftCardRedemption` (amount/balance_after/status COMPLETED/PARTIAL/FAILED) — accepted at checkout, wallet funding, subscriptions, bookings; refund-to-gift-card; `cardStatusByTime` expiry |
| 288 | **AI Gift Card Intelligence** | `AiGiftCardRecommendation` — `aiRecommendAmount` (occasion × budget × past gifts → amount/confidence); redemption prediction, breakage prediction, expiration-reminder optimization |
| 289 | **Enterprise Analytics & Reporting** | `GiftCardAnalytics` (period/issued/redeemed/revenue/redemption_rate) — `analyticsSummary`; executive dashboards: generated/sold/activated, outstanding liability, breakage, vendor/corporate performance, geo distribution |
| 290 | **API & Ecosystem Integration (v4.8: External Gift Card Payment Acceptance & Settlement)** | `GiftCardProvider` (issuance/fulfillment/payment/wallet/distribution, sandbox flag), `ExternalGiftCardOrder` (AUTHORIZED→CAPTURED→SETTLED→REFUNDED), **`GiftCardMerchantOnboarding` (Session 25: merchant_id unique, PENDING_DOCS→SANDBOX→PRODUCTION→REJECTED, sandbox_key/production_key/webhook_secret, approved_by/at)** — `settlementViaLedger` (platform fee split via `GIFT_CARD_SETTLEMENT` ledger category), `webhookVerify` (HMAC-SHA256), `onboardingProgress`/`sandboxProductionState`/`keysRotated` |

## v4.8 Step 290 — merchant onboarding flow (Session 25)

1. **PENDING_DOCS** → merchant submits business docs; `createOnboarding` (merchant_id unique).
2. **SANDBOX** → test key issued (`sb_…`); sandbox/production separation enforced by `sandboxProductionState`; no real settlement.
3. **PRODUCTION** → approved by admin: live key (`pk_…`) + webhook secret issued; `updateOnboardingStatus` records approved_by/at.
4. **REJECTED** → onboarding closed.

Payment states AUTHORIZED→CAPTURED→SETTLED; settlement splits platform fee vs provider via the Wallet/Ledger double-entry (`settlementViaLedger`); webhooks verified by HMAC (`webhookVerify`); fraud checks reuse Step 10.

## API surface (all under `/gift-cards`, `authenticate`)

`/templates` • `/batches` • `/cards` (+ `/:id/activate`, `/:id/events`) • `/listings` • `/distributions` • `/redemptions` • `/corporate-programs` • `/security-checks` • `/ai-recommendations` • `/analytics` • `/providers` • `/external-orders` (+ `/:id/settle`) • **`/onboardings` (+ `/:id/status`)** — 25 routes total.

## End state

Sessions 1–25 complete — the original 25-session WMPC plan is fully delivered (all defined Parts I–XXII). Remaining: the two undefined spec gaps (Part XVI 191–200, Part XXI 271–280) flagged to product owner.
