# 06 — Payment, orders and ledger

## 1. The rule

> An accepted bid is **not** a payment, and a won auction is **not** revenue.

Everything in this document follows from that sentence.

## 2. The two-step handshake

```
Auction closes
  └─ AuctionWinner(PENDING_PAYMENT, final_amount, payment_deadline)
     └─ winner clicks "Pay"  →  POST /auctions/:id/pay  (+ delivery address)
        └─ finalizeWinnerPurchase
           ├─ PHASE 1 (own transaction)
           │   └─ createOrder(...)        ← the existing order service
           │      └─ returns an Order in PENDING
           ├─ PHASE 2 (no open transaction — provider latency must not hold one)
           │   ├─ WALLET     → payOrderWithWallet    (guarded debit + escrow)
           │   └─ CARD/GATEWAY → initializePayment({ amount: order.total_amount })
           │                     → returns authorizationUrl; the browser is redirected
           └─ on a VERIFIED payment (wallet inline, or gateway verify/webhook)
              └─ reconcileAuctionOrderPayment(orderId)
                 ├─ winner.status = PAID
                 └─ auction.status = SOLD
```

The wallet debit happens **inside the same user-initiated request** as the order
creation, exactly like the standard checkout (`POST /orders` with
`paymentMethod: 'WALLET'`). That is explicit authorisation by the customer at the
payment step; it is never triggered by closing an auction or by placing a bid.
Card payments are initialised server-side with the server-computed order total, so a
browser cannot start a payment for a smaller amount than the order.

The status `SOLD` is written **only** by the last step, and only after the order is
verifiably `PAID`.

## 3. Order creation contract

`finalizeWinnerPurchase` calls `orderService.createOrder` with an auction linkage:

```ts
{
  userId: winner.bidder_id,
  items: [{ productId, quantity, price: winner.final_amount / quantity }],
  shippingAddress,
  paymentMethod,
  auction: {
    auctionId,
    winnerId: winner.id,
    winningBidId: winner.winning_bid_id,
    unitPrice: <Decimal from auction_winners>,
  },
  idempotencyKey: `auction-winner-order:${winner.id}`,
}
```

Inside `createOrder`, before any insert:

```ts
const authoritative = await tx.auctionWinner.findUnique({ where: { id: auction.winnerId } });
if (authoritative.bidder_id  !== userId)        throw 'AUCTION_WINNER_MISMATCH';
if (authoritative.auction_id !== auctionId)     throw 'AUCTION_ITEM_MISMATCH';
if (!moneyEqual(authoritative.final_amount, expected)) throw 'AUCTION_PRICE_MISMATCH';
```

The price used in `resolveOrderPricing` is **rebuilt from that row**, never trusted
from the request. The client cannot buy a ₦500,000 lot for ₦1 by editing a payload.

`idempotencyKey` is derived from the winner id, so a double-click or a retried
request returns the same order instead of creating a second one. `order_id @unique`
on `auction_winners` and `auction_winner_id @unique` on `orders` back that up at the
schema level.

**Concurrent** double-clicks are the harder case: two transactions both read
`winner.order_id = null`, both try to insert, and one loses on a unique constraint.
The loser is not an error — it re-reads its own winning attempt, picks up the
`order_id` the winner of the race just stamped, and returns that order with
`createdOrder: false`. Only a failure that cannot be resolved that way (no order on
the attempt) is rethrown. A customer who clicked twice sees one order either way.

The replay lookup itself is **scoped to the caller**. `orders.idempotency_key` is
globally unique, and auction keys are deterministic (`auction-winner-order:<winnerId>`),
so an unscoped `findUnique` would answer any caller who could guess a key with somebody
else's order — its items, its totals, its status history. `createOrder` therefore
returns a replayed order only when `order.customer_id` is the requesting customer; a key
owned by anyone else is `409 IDEMPOTENCY_KEY_CONFLICT` and the order body is never
serialised back. The same check guards both the upstream replay read and the
`P2002` recovery path.

`payOrderWithWallet` re-derives the payer, the vendor and the amount **from the order
row** before the guarded debit (`403 ORDER_FORBIDDEN`, `409 ORDER_VENDOR_MISMATCH`,
`400 ORDER_AMOUNT_MISMATCH`, `404 ORDER_NOT_FOUND`). Callers already pass the order's own
values; the checks make the money-moving function safe on its own.

## 4. What the customer is charged

```
unit price      = winning bid (final_amount / quantity)
subtotal        = unit price × quantity
shipping        = existing shipping engine
tax             = existing tax engine
platform fee    = existing commission rules (charged to the vendor, as usual)
total           = subtotal + shipping + tax
```

Both shipping and tax are itemised on the order exactly like any other purchase. There
is no auction surcharge, no buyer premium, and no hidden fee.

## 5. Ledger entries

No new ledger table and no new entry type. The order produces the same records it
always does:

| Event | Record |
|---|---|
| Order created | `Order` + `OrderItem` rows (`Order.auction_id`, `auction_winner_id` populated) |
| Wallet payment (inline at `/auctions/:id/pay`) | `WalletLedger` debit + order `PAID` + escrow hold |
| Gateway payment | gateway transaction row + order `PAID` |
| Escrow hold | `EscrowLedger` debit/credit pair |
| Release / settlement | existing settlement job + vendor ledger credit |
| Refund | existing refund path, ledger reversal |

Because auction orders are ordinary orders, every existing financial invariant —
balance checks, double-entry balance of the wallet ledger, escrow reconciliation,
settlement windows — applies unchanged. `backend/tests/auction.test.ts`
(`financial integrity`) asserts that the auction code never inserts into
`WalletLedger`/`EscrowLedger` directly and never mutates `Wallet.balance`.

## 6. Webhook and callback idempotency

Gateway retries are normal. The settle path is safe because:

1. `reconcileAuctionOrderPayment` is keyed on `orderId`, reads the order, and
   early-returns `false` if it is not `PAID`;
2. the winner row moves `PENDING_PAYMENT → PAID` once;
3. `auction.status = SOLD` is written only inside that same transaction and only
   from `ENDED_AWAITING_PAYMENT` / `PAYMENT_PENDING`;
4. the order's own payment handler already deduplicates webhook events by provider
   reference.

Net effect: the tenth webhook retry produces zero extra state.

## 7. Expiry and the fallback chain (Scenario E)

`expireWinnerPayment(auctionId)` runs from the lifecycle sweep when
`payment_deadline < now`:

1. winner `PENDING_PAYMENT → PAYMENT_EXPIRED`;
2. auction `→ WINNER_PAYMENT_EXPIRED`;
3. if `config.fallback_to_next_bidder` **and** `auction.rules.fallback_to_next_bidder`
   is not `false` **and** `fallback_depth < config.max_fallback_depth` (3):
   - the next eligible bidder is offered **their own bid amount**, never the higher
     failing price. "Eligible" is walked down the ladder, not just the top row: an
     active, verified account whose bid still clears the vendor's reserve, who has
     not already let a win lapse;
   - the auction moves to `ENDED_AWAITING_PAYMENT` at that moment and a **new
     `auction_winners` row** is created for them (`PENDING_PAYMENT`); the previous
     attempt stays as `EXPIRED` history;
   - `auction:fallback_offered` event + a private notification. The public socket
     event carries only `{ auctionId }` — never the next bidder's account id;
   - `POST /accept-fallback` records the bidder's consent. It moves no money and
     changes no auction status; the order is still created by
     `POST /auctions/:id/pay`;
   - that consent is enforced server-side, not just in the UI: while a fallback offer
     is unaccepted, `/pay` answers `409 AUCTION_FALLBACK_NOT_ACCEPTED`. The gate reads
     `fallback_depth > 0 && winner.fallback_offered !== true`, so the original winner
     of a clean close is never asked for it;
4. otherwise `→ UNSOLD` and the vendor is notified.

Guarantees:

- a fallback bidder can never be charged without explicit consent **and** an explicit
  payment action — accepting the offer is a prerequisite of `/pay`, and nothing is
  debited until the bidder then chooses a payment method;
- the offer is time-boxed by the same `payment_deadline_minutes` setting;
- each hop increments `fallback_depth`, so a chain of non-payers terminates;
- at depth ≥ 3 the auction goes `UNSOLD` rather than looping.

Repeat non-payment triggers `flagRepeatNonPayingBidder` at 2+ expired wins, which
creates a `FraudAlert` for review — never an automatic ban.

## 8. Refunds, cancellations and disputes after payment

| Situation | Path |
|---|---|
| Buyer cancels before shipping | Existing order cancellation + refund. Auction stays `SOLD`; the dispute flow can re-open if the vendor disputes. |
| Vendor cannot fulfil | Existing refund path; admin may `dispute` the auction and `resolve` to `UNSOLD`/`CANCELLED` with a note. |
| Confirmed fraud | `FraudAlert` → freeze → existing refund; auction → `DISPUTED` → `resolve`. |
| Chargeback | Existing chargeback handling on the order; the auction row keeps its history. |

Money never moves outside the order/escrow/refund machinery, so disputes are ordinary
order disputes with an auction-shaped audit trail on top.

### 8.1 Ending a sale also ends the attempt that holds it

Any path that ends a sale — winner payment expiry, vendor cancellation, admin
cancellation, a dispute resolved to `UNSOLD`/`CANCELLED` — closes the live
`PENDING_PAYMENT` attempt (`CANCELLED`, or `EXPIRED` when the *bidder* ran out of
time) **and cancels any `PENDING` order that attempt created**.

Both halves matter:

- Without closing the attempt, the auction looks like it still has a winner
  (`listMyBids` keeps saying "awaiting payment") and a later relist cannot create a
  new live attempt — the `auction_winners_one_live` partial index rejects it.
- Without voiding the order, the order stays payable through the ordinary order
  payment path. Money would move for a sale that has already been cancelled or
  re-offered. The status-history row names the bidder as `changed_by` (the column is
  a non-nullable `Int` with no FK, so a system actor cannot be `NULL`).

`CANCELLED` rather than `EXPIRED` is used when an operator or the vendor ends the
sale, because `flagRepeatNonPayingBidder` counts `EXPIRED` rows and the bidder did
nothing wrong.

### 8.2 A late payment never resurrects a dead sale

A gateway webhook can settle an order after the auction stopped accepting that sale.
`reconcileAuctionOrderPayment` refuses the `SOLD` transition when
`auctionTransitionAllowed(<current>, 'SOLD')` is false (e.g. the auction is
`CANCELLED`), records `payment_after_auction_closed` on the auction with
`reason: refund required`, and tells the customer a refund is coming. It does **not**
flip the attempt to `PAID`. The money is real and must be refunded through the
existing refund path — the auction row is never rewritten to pretend the sale was
valid.

## 9. Reconciliation queries an operator should have

```sql
-- auctions marked SOLD without a paid order (must be empty)
SELECT a.id FROM auctions a
JOIN auction_winners w ON w.auction_id = a.id AND w.status = 'PAID'
LEFT JOIN orders o ON o.id = w.order_id
WHERE a.status = 'SOLD' AND (o.id IS NULL OR o.payment_status <> 'PAID');

-- winners past deadline with no order (should be swept)
SELECT w.id FROM auction_winners w
WHERE w.status = 'PENDING_PAYMENT' AND w.payment_deadline < now() AND w.order_id IS NULL;

-- paid winners whose auction is not SOLD (must be empty)
SELECT w.id FROM auction_winners w
JOIN auctions a ON a.id = w.auction_id
WHERE w.status = 'PAID' AND a.status <> 'SOLD';

-- double sale check (structurally impossible; run it anyway).
-- Counts LIVE attempts only: multiple EXPIRED attempts are expected after a
-- fallback chain, but two live ones never are.
SELECT auction_id, count(*) FROM auction_winners
WHERE status IN ('PENDING_PAYMENT', 'PAID')
GROUP BY 1 HAVING count(*) > 1;

-- fallback chain health: auctions that burned through several winners
SELECT auction_id, count(*) AS attempts, max(fallback_depth) AS depth
FROM auction_winners w JOIN auctions a ON a.id = w.auction_id
GROUP BY 1 HAVING count(*) > 1;
```

Every one of these should return zero rows. If one does not, treat it as a P1
financial incident and freeze the affected auctions.
