# 01 — Architecture and reuse map

## 1. The decision this module is built on

An auction is **a purchase mode on an existing product**, not a new marketplace.

That single decision drives everything else:

- the item is a `Product` row, so catalogue, search, categories, media, vendor
  identity and stock all keep working;
- the outcome is an `Order`, so payment, escrow, commission, settlement, invoicing,
  fulfilment, delivery, refunds and disputes all keep working;
- the money moves through `Wallet` / `WalletLedger` / `EscrowLedger`, so there is
  exactly one authoritative financial record set.

There is no auction wallet, no auction ledger, no auction payment gateway and no
auction-only user table. If you find yourself adding any of those, stop.

## 2. What already existed and is reused verbatim

| Concern | Existing authority | Auction use |
|---|---|---|
| Catalogue | `backend/src/services/product.service.ts`, `Product` model | The lot. Images, title, description, category, vendor. |
| Pricing | `resolveOrderPricing` in `backend/src/services/order.service.ts` | Computes shipping/tax on top of the winning price. |
| Order creation | `createOrder` in `backend/src/services/order.service.ts` | The only path that creates the winner's order. |
| Wallet payment | `payOrderWithWallet` | Winner paying from balance. |
| Gateway payment | `backend/src/services/paymentGateway.service.ts` | Winner paying by card / transfer. |
| Escrow | `backend/src/services/escrow.service.ts` | Hold and release the order amount. |
| Settlement & commission | `backend/src/services/vendorSettlement.service.ts`, `commission.service` | Vendor payout and platform fee. |
| Notifications | `notification.service.notify` (BullMQ queue) | Outbid, won, expired, paid, cancelled. |
| Real-time | `backend/src/socket/index.ts` | `auction:<id>` rooms. |
| Audit | `recordAdminAudit` → `AuditLog` | Every privileged action. |
| RBAC | `authenticate`, `requireRoles` | Route guard; service re-checks ownership. |
| Tenant isolation | `withTenantContext` + PostgreSQL RLS | Every auction read/write. |
| Fraud | `FraudAlert` model + admin review queue | Auction signals. |
| Feature flags | `platformFeatureControl.catalog.ts` | `auctions.*` kill switch. |
| Time | PostgreSQL `NOW()` / application server clock | Deadlines are never client-supplied. |

## 3. What this module added

### Backend

```
backend/src/
  services/auctionConfig.service.ts   defaults, merge, validation, persistence
  services/auction.service.ts         the domain: bid, close, pay, expire, moderate
  services/auctionFraud.service.ts    FraudAlert creation + admin escalation
  jobs/auctionLifecycle.job.ts        activation, ending, closing, expiry sweep
  controllers/auction.controller.ts   HTTP validation (zod) + envelope
  routes/auction.routes.ts            public catalogue + customer + vendor router
  routes/auctionAdmin.routes.ts       admin moderator router (separate mount)
```

`auction.service.ts` is deliberately a *library of pure decisions plus a small number
of transactional commands*:

- **pure, exported, unit-tested**: `minimumNextBid`, `isAuctionOpen`,
  `isInSnipingWindow`, `computeSnipingExtension`, `resolveWinningBid`, `reserveMet`,
  `evaluateBidEligibility`, `evaluateBidFraudSignals`, `validateAuctionConfig`,
  `auctionTransitionAllowed`;
- **transactional**: `placeBid`, `buyNow`, `closeAuction`, `finalizeWinnerPurchase`,
  `expireWinnerPayment`, `acceptFallbackOffer`, plus the admin commands.

That split is why 133 tests run without a database.

### Database

Five tables (`Auction`, `AuctionBid`, `AuctionWinner`, `AuctionEvent`,
`AuctionWatcher`), four enums, three additive columns on existing tables, three new
`FraudAlertType` values. Detail in [02](./02-data-model-and-migrations.md).

### Frontend

```
frontend/src/
  lib/auction.ts                                  shared types, labels, countdown
  app/auctions/page.tsx                           public catalogue
  app/auctions/[id]/page.tsx                      detail, bidding, Buy Now, payment
  app/dashboard/auctions/page.tsx                 customer "My Bids"
  app/vendor/auctions/page.tsx                    vendor "My Auctions"
  app/dashboard/admin/auctions/page.tsx           admin moderation + config
  components/auctions/AuctionProductBanner.tsx    callout on the product page
```

Plus four Sidebar entries, one per role.

## 4. Boundaries you must respect

1. **The client never sets a price, a status, a winner or a bid.**
   Routes accept *intents* (`bid`, `buy-now`, `pay`, `cancel`, `dispute`) and the
   service derives state. There is no `PATCH /auctions/:id/status`.
2. **The client never supplies a timestamp that matters.** `ends_at` is only ever
   moved by `computeSnipingExtension` inside the bid transaction.
3. **The order price is re-derived server-side.** `createOrder` receives an auction
   linkage block and rebuilds the override from `auction_winners` inside its own
   transaction; a mismatch aborts (`AUCTION_PRICE_MISMATCH`).
4. **`SOLD` requires a verified payment.** `reconcileAuctionOrderPayment` is invoked
   from the wallet and gateway settle paths — never from a request handler directly.
   The winner's `/pay` call reaches those paths (`payOrderWithWallet`, or
   `initializePayment` → verify/webhook); it never writes `SOLD` itself.
5. **PII never leaves the bid table join un-masked.** `maskDisplayName` /
   `maskUsername` apply to every public and vendor-facing payload and to every
   socket broadcast.

## 5. Sequence: a bid, end to end

```
Client ──POST /auctions/42/bids {amount} + Idempotency-Key──► route
  authenticate → userLimiter → bidRateLimiter
  controller: zod parse, BigInt-safe number check
  service.placeBid(42, userId, amount, { idempotencyKey, ip, userAgent })
    └─ prisma.$transaction
         SELECT auction FOR UPDATE
         SELECT product, bidder, config
         evaluateBidEligibility(...)              (pure)
         evaluateBidFraudSignals(...)             (pure, evidence only)
         INSERT auction_bid
         UPDATE prior leader → OUTBID
         UPDATE auction (price, current_bid_id, bid_count, ends_at?, extension_count)
         INSERT auction_event
       onPostCommit:
         socket.broadcastAuctionEvent('auction:bid', publicPayload)
         notify(priorLeader, AUCTION_OUTBID)
         notify(watchers, ...) / fraud alerts
  ◄── { success: true, data: { bid, auction } }
```

If the transaction rolls back, no socket event fires and no notification is queued.
This is the property that keeps "I was told I was winning" honest.

## 6. Cross-cutting conventions copied from the rest of WMPC

| Convention | Detail |
|---|---|
| Errors | `AppError(code, message, status)`; codes prefixed `AUCTION_`. |
| Envelope | `{ success, data }` / `{ success: false, error: { code, message } }`. |
| Money | `Prisma.Decimal` in the DB, `number` at the API edge after explicit `Number()`; two decimal places, never `parseFloat` of a formatted string. |
| Audit | `recordAdminAudit(adminId, action, entity, entityId, metadata)`. |
| Events | `recordAuctionEvent` writes an append-only `AuctionEvent` row in the same transaction as the state change it describes. |
| Idempotency | Client `Idempotency-Key` header → unique `auction_bids.idempotency_key`; replay returns the original bid. |
| Feature control | `isFeatureEnabled('auctions')` before any write. |
