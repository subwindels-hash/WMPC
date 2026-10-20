# 03 — API reference

Base path `/api/v1`. All responses use the standard envelope:

```json
{ "success": true, "data": { }, "meta": { } }
{ "success": false, "error": { "code": "AUCTION_BID_TOO_LOW", "message": "…" } }
```

Money values are JSON numbers with two decimals in the wire format; the database and
the order service hold `Decimal`.

## 1. Authentication

| Route group | Guard |
|---|---|
| `GET /auctions*` | optional auth — anonymous gets a public view, signed-in users additionally get `is_watching`, `my_bid`, `can_bid` |
| bid / buy-now / pay / watch / me | `authenticate` |
| vendor `/auctions` writes | `authenticate` + `requireRoles('VENDOR','SUPER_ADMIN')` |
| `/admin/auctions*` | `authenticate` + `requireRoles('ADMIN','SUPER_ADMIN','CONTROL_ADMIN')`; config is SUPER_ADMIN only |

## 2. Catalogue

### `GET /auctions`

Query: `status`, `categoryId`, `vendorId`, `search`, `page` (default 1), `limit`
(default 20, max 100).

Default status set is the buyer-relevant one (`SCHEDULED`, `ACTIVE`, `ENDING`).

```json
{
  "success": true,
  "data": [{
    "id": 42,
    "product_id": 908,
    "title": "Canon EOS R6 Mark II",
    "image": "https://…",
    "mode": "AUCTION_WITH_BUY_NOW",
    "status": "ACTIVE",
    "current_price": 50000,
    "minimum_next_bid": 51000,
    "start_price": 10000,
    "bid_count": 7,
    "reserve_met": true,
    "ends_at": "2026-10-22T18:00:00.000Z",
    "time_remaining_ms": 184320000,
    "starts_in_ms": 0,
    "vendor": { "id": 12, "store_name": "Lagos Camera Hub" }
  }],
  "meta": { "page": 1, "limit": 20, "total": 4, "totalPages": 1 }
}
```

`reserve_met` is a boolean while live. **`reserve_price` is never included in a live
response** — it appears only after the auction closes.

Every list item is decorated server-side with `minimum_next_bid`, `time_remaining_ms`,
`is_open`, `reserve_set`, `reserve_met` and `buy_now_available`, so no client has to
recompute a countdown from its own clock. List items carry **no** bid history and no
winner record.

**Draft invisibility.** `DRAFT` auctions are not part of the marketplace:

| Request | Result |
|---|---|
| no `status` | every status **except** `DRAFT` |
| `?status=ALL` | every status **except** `DRAFT` |
| `?status=DRAFT` | empty page (the filter is accepted but cannot match on the public route) |
| `?status=<anything unknown>` | empty page — the value never reaches Prisma as an enum |

Only `GET /admin/auctions` lists drafts, because its controller opts in with
`includeDraft: true`. A draft is likewise invisible on `GET /auctions/:id`,
`GET /auctions/product/:productId` and `POST /auctions/:id/watch`: all four answer
`404 AUCTION_NOT_FOUND` rather than `403`, so the endpoint does not confirm that the id
exists. The owning vendor still sees their own draft (preview), and staff use the
admin list.

### `GET /auctions/:id`

Adds: full description, media, `my_bid`, `is_watching`, `watcher_count`, the last 50
masked bids, `payment_deadline`, and (for the winner) `winner` with the order id.

```json
{
  "data": {
    "…": "as above",
    "is_watching": true,
    "bid_history": [{ "id": 3, "amount": 50000, "display_name": "A*** B***",
                      "accepted_at": "…", "status": "ACTIVE",
                      "is_winning_bid": true }],
    "winner": { "id": 1, "status": "PENDING_PAYMENT", "final_amount": 50000,
                "payment_deadline": "2026-10-23T18:00:00.000Z",
                "order_id": null, "is_mine": true, "fallback_accepted": false }
  }
}
```

`winner` never contains `bidder_id`. Identity is scoped to the caller as `is_mine`,
so no account id ever leaves the server.

`winner.fallback_accepted` is present **only when `is_mine` is true**, and reports
whether the Scenario E consent step is already recorded. The pay page uses it so a
reload does not re-ask for consent the server has already accepted; `/pay` enforces the
same flag (`AUCTION_FALLBACK_NOT_ACCEPTED`).

`bid_history[].status` is one of `ACTIVE | OUTBID | CANCELLED` — the schema enum has no
`WON` (see `02-data-model-and-migrations.md` §1). "This bid won" is the derived
`is_winning_bid` flag, computed from `auctions.winner_bid_id`.

### `GET /auctions/product/:productId`

Returns the auction attached to a catalogue product, or 404. Used by
`AuctionProductBanner`; the banner renders nothing on 404.

### `GET /auctions/:id/bids?page=&limit=`

Paginated masked history, ordered by amount desc then `accepted_at` asc.

## 3. Bidding

### `POST /auctions/:id/bids`

Headers: `Idempotency-Key: <uuid>` (also accepted as `idempotencyKey` in the body).

```json
{ "amount": 51000 }
```

Responses:

| Status | Code | Meaning |
|---|---|---|
| 201 | — | Bid accepted; returns `{ bid, auction }` |
| 200 | `AUCTION_BID_REPLAY` | This idempotency key already produced this bid |
| 409 | `AUCTION_BID_TOO_LOW` | Below `minimum_next_bid` |
| 409 | `AUCTION_CLOSED` | Not `ACTIVE`/`ENDING`, or `now >= ends_at` |
| 409 | `AUCTION_NOT_STARTED` | Before `starts_at` |
| 409 | `AUCTION_SELF_BID_FORBIDDEN` | Vendor bidding on their own lot |
| 409 | `AUCTION_BIDDER_UNVERIFIED` | Verification required by config |
| 409 | `AUCTION_BIDDER_INELIGIBLE` | Account not active / blocked |
| 409 | `AUCTION_BID_EXCESSIVE` | Above the sanity ceiling |
| 429 | `AUCTION_BID_RATE_LIMITED` | Per-user minute/hour limit or route limiter |
| 409 | `AUCTION_DISABLED` | Feature control off |

The success payload's `auction.ends_at` reflects any anti-sniping extension written in
the same transaction — clients should adopt it rather than computing their own.

### `POST /auctions/:id/buy-now`

Body: `{ idempotencyKey? }`. Locked, single-winner, produces an
`AuctionWinner(PENDING_PAYMENT)` with `final_amount = buy_now_price × quantity` and
moves the auction to `ENDED_AWAITING_PAYMENT`.

Buy Now follows the same window as bidding: it is available only while the auction is
`ACTIVE`/`ENDING` inside `starts_at … ends_at`. A `SCHEDULED` lot answers
`AUCTION_NOT_STARTED`, so a crafted request cannot buy stock the vendor has not
released yet (the UI already hides the button, because `buy_now_available` is false
unless the auction is open).

Errors: `AUCTION_BUY_NOW_NOT_ALLOWED`, `AUCTION_BUY_NOW_UNAVAILABLE`,
`AUCTION_SELF_PURCHASE_FORBIDDEN`, `AUCTION_CLOSED`, `AUCTION_NOT_STARTED`,
`AUCTION_INSUFFICIENT_STOCK`.

### `POST /auctions/:id/pay`

Body:

```json
{
  "paymentMethod": "WALLET",
  "shippingAddress": { "fullName": "Ada Eze", "line1": "12 Marina Rd",
                       "city": "Lagos", "state": "Lagos", "country": "Nigeria" }
}
```

Creates the winner's **normal WMPC order** and settles the payment method:

| `paymentMethod` | What happens | Response |
|---|---|---|
| `WALLET` | Debited inline through `payOrderWithWallet` (guarded debit + escrow hold). Auction becomes `SOLD` in the same payment transaction. | `{ order, paid: true, payment: null }` |
| `GIFT_CARD` | Existing gift-card settlement. | `{ order, paid: true }` |
| `PAYSTACK` / `FLUTTERWAVE` / `STRIPE` / `PAYPAL` / `BLOCKONOMICS` | `initializePayment` is called server-side with **`order.total_amount`** (never a client value). | `{ order, paid: false, payment: { gateway, reference, authorizationUrl } }` |

A **physical** lot requires `shippingAddress` with `country`, `state`, `city` and a
street line (`AUCTION_SHIPPING_ADDRESS_REQUIRED`) — without it the order engine would
price the shipment at zero.

Re-calling is idempotent: an existing order is reused (key derived from the winner id)
and an already-`PAID` order returns `paid: true` without moving money again.

Errors: `AUCTION_NOT_FOUND`, `AUCTION_NO_WINNER`,
`AUCTION_NOT_AWAITING_PAYMENT`, `AUCTION_PAYMENT_DEADLINE_PASSED`,
`AUCTION_WINNER_RESOLVED`, `AUCTION_SHIPPING_ADDRESS_REQUIRED`,
`AUCTION_FALLBACK_NOT_ACCEPTED` (a fallback offer must be accepted first),
`AUCTION_FORBIDDEN` (caller is not the winner), plus the order/payment engine's own
codes (`INSUFFICIENT_BALANCE`, `SHIPPING_ZONE_DENIED`, `GATEWAY_NOT_CONFIGURED`).

### `POST /auctions/:id/accept-fallback`

The next bidder accepts a time-boxed fallback offer at **their own** bid amount.
Nothing is charged by this call and no auction status changes; it stamps
`fallback_offered = true` on the live attempt and returns the auction so the client can
proceed to `/pay`. Acceptance is enforced: `/pay` refuses with
`AUCTION_FALLBACK_NOT_ACCEPTED` until it has happened, so a bidder cannot be bound to a
fallback purchase they never agreed to.

Errors: `AUCTION_NO_FALLBACK_OFFER`, `AUCTION_FORBIDDEN`.

### Watchlist

`POST /auctions/:id/watch` / `DELETE /auctions/:id/watch` — idempotent;
`AUCTION_WATCH_SELF` when the vendor watches their own auction.

### `GET /auctions/me/bids?status=`

Bucketed customer feed. Buckets in `MY_BID_BUCKETS`: winning, outbid, won, awaiting
payment, lost, cancelled.

`DISPUTED` auctions are bucketed by what the caller actually holds, not by the dispute
label: the current attempt's bidder sees `WON` (if they paid) or `AWAITING_PAYMENT` (if
they still hold the lot), and everyone else sees `LOST`. A dispute freezes the sale; it
does not tell a winner they lost.

### `GET /auctions/me/auctions?status=`

Vendor's auctions with bid counts, current price, winner summary.

### `GET /auctions/:id/vendor-bids`

Anonymised bid history for the owning vendor (masked names, amounts, timestamps). Not
available to other vendors.

## 4. Vendor management

### `POST /auctions`

```json
{
  "productId": 908,
  "startPrice": 10000,
  "minIncrement": 1000,
  "reservePrice": 45000,
  "buyNowPrice": 80000,
  "startsAt": "2026-10-21T09:00:00.000Z",
  "endsAt": "2026-10-28T09:00:00.000Z",
  "quantity": 1,
  "antiSnipingEnabled": true,
  "paymentDeadlineMinutes": 1440,
  "rules": { "cancellation_policy": "NO_BIDS", "description": "…" }
}
```

`rules` keys are **snake_case** (`cancellation_policy`, `buy_now_rules`,
`fallback_to_next_bidder`) because the stored JSON is the durable contract; unknown keys
pass through.

Validation errors: `AUCTION_DURATION_TOO_SHORT`, `AUCTION_DURATION_TOO_LONG`,
`AUCTION_START_PRICE_TOO_LOW`, `AUCTION_START_PRICE_TOO_HIGH`,
`AUCTION_INCREMENT_TOO_LOW`, `AUCTION_INCREMENT_TOO_HIGH`, `AUCTION_RESERVE_BELOW_START`,
`AUCTION_BUY_NOW_BELOW_START`, `AUCTION_START_IN_PAST`, `AUCTION_INVALID_WINDOW`,
`AUCTION_CATEGORY_INELIGIBLE`, `AUCTION_PRODUCT_NOT_LISTABLE`,
`AUCTION_ALREADY_EXISTS`, `AUCTION_VENDOR_LIMIT`.

Creates in `DRAFT`. `mode` is derived: no Buy Now → `AUCTION`; Buy Now and
`startPrice === buyNowPrice` → `BUY_NOW`; otherwise `AUCTION_WITH_BUY_NOW`.

### `PATCH /auctions/:id`

Partial of the create body (no `productId`). Only `DRAFT` / `SCHEDULED`
(`AUCTION_NOT_EDITABLE` otherwise).

### `POST /auctions/:id/publish`

`DRAFT → SCHEDULED` (or straight to `ACTIVE` when `starts_at` has already passed).
Fails with `AUCTION_INVALID_TRANSITION` if already published.

Publishing **re-validates every precondition**, because a draft can sit for days while
the world moves:

| Check | Code |
|---|---|
| Platform kill switch still on | `403 AUCTION_DISABLED` |
| Product still exists | `404 PRODUCT_NOT_FOUND` |
| Product still published (not `DRAFT`/`REJECTED`) | `400 AUCTION_PRODUCT_NOT_LISTABLE` |
| Stock still covers the auction quantity | `400 AUCTION_INSUFFICIENT_STOCK` |
| Duration / increment / reserve / Buy Now still legal under current config | `400 AUCTION_*` (as at creation) |
| Vendor still under `max_active_auctions_per_vendor` (`SCHEDULED`+`ACTIVE`+`ENDING`, excluding this lot) | `429 AUCTION_VENDOR_LIMIT` |

None of this is a substitute for creation-time validation — both run. Creation stops a
bad lot from existing; publishing stops a stale one from going live.

### `POST /auctions/:id/cancel`

Body: `{ reason }` (5–1000 chars, required).

Policy matrix and audit behaviour: see `04-state-machine.md` §4. Codes:
`AUCTION_CANCEL_NOT_ALLOWED`, `AUCTION_CANCEL_POLICY_BLOCKED`, `AUCTION_ALREADY_SOLD`.

## 5. Admin

Mounted from `backend/src/routes/auctionAdmin.routes.ts` at `/api/v1/admin/auctions`.
Every route runs `authenticate` plus the staff role set; configuration adds a
SUPER_ADMIN check.

### `GET /admin/auctions`

Filters: `status`, `vendorId`, `q`, `page`, `limit`. Includes vendor, product and
winner summary.

### `GET|PATCH /admin/auctions/config` (SUPER_ADMIN)

`GET` returns the merged effective config. `PATCH` accepts any subset plus an optional
`reason` string (≥ 5 chars) that is recorded in the audit row and **stripped before
persistence** — it is operator context, not configuration.

Every key is validated by `validateAuctionConfigPatch` and the patch is **whitelisted**:
unknown keys are dropped rather than merged, so a client that echoes the whole config
back cannot pollute the stored value. Booleans are type-checked (no string coercion),
category lists must be integers, and `anti_sniping` / `rate_limits` keep only their
documented sub-keys. The change is audited as `AUCTION_CONFIG_UPDATED` with the reason,
the patch and the admin ip.

```json
{ "anti_sniping": { "enabled": true, "window_minutes": 2,
                    "extension_minutes": 2, "max_extensions": 12 },
  "payment_deadline_minutes": 1440,
  "max_active_auctions_per_vendor": 20 }
```

### `POST /admin/auctions/lifecycle/run`

Manually runs the sweep (`activate → ending → close → expire`) and returns counts.
Idempotent; safe to run twice.

### `POST /admin/auctions/:id/cancel`

Body: `{ reason }`. Bypasses vendor policy, always audited.

### `POST /admin/auctions/:id/dispute`

Body: `{ note }`. Moves the auction to `DISPUTED`, freezing automatic transitions.

### `POST /admin/auctions/:id/resolve`

```json
{ "status": "SOLD", "note": "Case AU-2026-1042: …" }
```

Allowed `status`: `SOLD`, `UNSOLD`, `CANCELLED`, `ENDED_AWAITING_PAYMENT`. **There is no
way to name a winner.** See `04-state-machine.md` §5.

Two preconditions keep a resolution from creating an unresolvable auction:

| Resolution | Requires | Otherwise |
|---|---|---|
| `SOLD` | a `PAID` winning attempt (money actually arrived) | `409 AUCTION_NOT_PAID` |
| `ENDED_AWAITING_PAYMENT` | a live `PENDING_PAYMENT` attempt (someone who can pay) | `409 AUCTION_NO_LIVE_WINNER` — resolve to `UNSOLD` and relist |
| `UNSOLD` / `CANCELLED` | — | closes the live attempt (`CANCELLED`) and voids its unpaid order |

## 6. Error code index

| Code | HTTP | Retryable |
|---|---|---|
| `AUCTION_NOT_FOUND` | 404 | no |
| `AUCTION_NOT_PAID` | 409 | no |
| `AUCTION_NO_LIVE_WINNER` | 409 | no |
| `AUCTION_FORBIDDEN` | 403 | no |
| `AUCTION_INVALID_STATE` / `AUCTION_INVALID_TRANSITION` | 409 | no |
| `AUCTION_BID_TOO_LOW` | 409 | yes, with a higher amount |
| `AUCTION_BID_REPLAY` | 200/409 | no |
| `AUCTION_BID_RATE_LIMITED` | 429 | yes, after the window |
| `AUCTION_CLOSED` / `AUCTION_NOT_STARTED` | 409 | no |
| `AUCTION_SELF_BID_FORBIDDEN` / `AUCTION_SELF_PURCHASE_FORBIDDEN` | 409 | no |
| `AUCTION_BIDDER_INELIGIBLE` / `AUCTION_BIDDER_UNVERIFIED` | 409 | no |
| `AUCTION_BUY_NOW_UNAVAILABLE` / `AUCTION_BUY_NOW_NOT_ALLOWED` | 409 | no |
| `AUCTION_ALREADY_SOLD` | 409 | no |
| `AUCTION_PAYMENT_DEADLINE_PASSED` | 409 | no |
| `AUCTION_NOT_AWAITING_PAYMENT` | 409 | no |
| `AUCTION_NO_WINNER` / `AUCTION_NO_FALLBACK_OFFER` | 409 | no |
| `AUCTION_FALLBACK_NOT_ACCEPTED` | 409 | no — accept the offer first |
| `AUCTION_DISABLED` | 403 | no |
| `AUCTION_CONFIG_REASON_REQUIRED` | 400 | no |
| `AUCTION_CONFIG_INVALID` | 400 | no |
| everything else | 400 | no |

## 7. Idempotency summary

| Endpoint | Key source | Uniqueness |
|---|---|---|
| `POST /bids` | `Idempotency-Key` header or `idempotencyKey` body | `auction_bids.idempotency_key` |
| `POST /buy-now` | `idempotencyKey` body | `auction_winners_one_live` partial index (one live winner) |
| `POST /pay` | body, or derived `auction-winner-order:<winnerId>` | `auction_winners.order_id`, `orders.auction_winner_id` |
| `POST /accept-fallback` | none | live attempt row (`PENDING_PAYMENT` for the caller) |
