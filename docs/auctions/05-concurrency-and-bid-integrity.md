# 05 — Concurrency and bid integrity

This is the document to read before touching `placeBid`. Everything else in the
module can tolerate a bug; this cannot.

## 1. The requirement

Two customers bid on the same auction in the same millisecond. The system must:

1. accept at most one of them as the new leader,
2. never show both of them "you are winning",
3. never lose a bid that was legitimately accepted,
4. end with exactly one winner, and set the final price to the highest *accepted* bid,
5. behave identically no matter which request the network delivered first.

## 2. How it is achieved

```ts
await prisma.$transaction(async (tx) => {
  // 1. Serialise every bidder for this auction on one row.
  const locked = await tx.$queryRaw`
    SELECT * FROM auctions WHERE id = ${auctionId} FOR UPDATE`;

  // 2. Re-read the mutable state *after* the lock, never before it.
  const auction = await tx.auction.findUnique(...);
  const product = await tx.product.findUnique(...);
  const bidder  = await tx.user.findUnique(...);

  // 3. Decide against the committed state.
  const verdict = evaluateBidEligibility({ auction, product, bidder, amount, config, now });
  if (!verdict.allowed) throw new AppError(verdict.code, verdict.message, 409);

  // 4. Write.
  const bid = await tx.auctionBid.create({ data: { ..., accepted_at: now } });
  ...
});
```

Three details carry the weight:

### a. `FOR UPDATE` on the auction row

Every bid, Buy Now, close, cancel and payment finalisation takes the same lock. That
makes the auction row the single mutex for its own state. A second bid cannot read
`current_price` while the first is mid-flight — it blocks, then reads the committed
value.

### b. Re-read *after* the lock

Reading before `FOR UPDATE` (or outside the transaction) reintroduces the classic
lost-update window. `placeBid` deliberately performs the lock as the first statement
and only then loads product/bidder/config, because those reads are also used in the
decision and must be consistent with the locked state.

### c. Server clock only

`accepted_at` and every comparison against `ends_at` use `now` taken inside the
transaction from the application server (and the DB clock is the authority for
`created_at` defaults). The client never sends a timestamp for anything that decides
an outcome. A bid whose `now >= ends_at` is rejected — it cannot sneak in via a
lagging browser clock or an `endsAt` field in the body.

## 3. Anti-sniping inside the same transaction

```ts
// Pure. Returns the new end time, or null when no extension applies.
const newEnd = computeSnipingExtension(auction, now, config.anti_sniping.max_extensions);
if (newEnd) {
  update.ends_at = newEnd;                       // ends_at + extension
  update.extension_count = { increment: 1 };
}
```

**The new end is `ends_at + extension`, never `now + extension`.** Extending from
`now` only ever grants the remainder of the window: a bid landing the instant the
window opens (2 min − 1 ms before close) would move the end out by 1 ms, and a bid
90 s before close would add 30 s. That silently defeats the mechanism for exactly
the bidders it exists to stop. One extension period is always added to the end
time, so `max_extensions × extension_minutes` is a real ceiling on how far a lot
can drift.
```

Consequences of doing it here rather than in a job:

- an accepted bid and its extension commit atomically — there is no state where a bid
  exists but the deadline didn't move (or vice versa);
- the broadcast payload carries the already-committed `ends_at`, so no viewer is told
  about an extension that later rolls back;
- two simultaneous last-second bids cannot both consume extensions incorrectly: the
  second one sees `extension_count` already incremented and the moved `ends_at`.

`computeSnipingExtension` returns `null` once `extension_count >= max_extensions`
(default 12), which bounds the cascade at 12 × 2 min = 24 extra minutes regardless of
bidder behaviour.

## 4. Idempotency and replay

Three independent layers, because a mobile client retrying a POST is normal:

| Layer | Mechanism | Failure mode without it |
|---|---|---|
| Request key | Client sends `Idempotency-Key`; controller also reads the header. Stored in `auction_bids.idempotency_key` (UNIQUE). | A retried request double-counts a bid and can outbid the user by accident. |
| Replay lookup | Before deciding, `findUnique({ idempotency_key })`; if found, return that bid (`AUCTION_BID_REPLAY` path in the response contract). | The unique constraint alone would return a 500 on retry. |
| Duplicate effort | Same bidder posting the same amount inside a short window is rejected as `AUCTION_BID_REPLAY`. | A stuck button bumps `bid_count` and spams the outbid notification. |

Note the key is global, not scoped per auction: a UUID collision across auctions is
astronomically unlikely, and a global key makes a client bug (reusing one key for two
auctions) fail loudly instead of silently.

## 5. Tie-breaking

`resolveWinningBid(bids)`:

1. sort by `amount` descending,
2. then `accepted_at` ascending,
3. then `id` ascending as a final deterministic tie-break,
4. return the head, or `null` for an empty set.

The DB index `(auction_id, amount, accepted_at)` supports the same ordering. **Do not
replace this with `ORDER BY amount DESC LIMIT 1`** — that drops step 2 and can return
the second bid at an equal amount.

The test `winner selection` runs every permutation of an input set containing equal
amounts and asserts the same winner each time, so the rule is order-independent by
construction.

## 6. One sale per auction

Four constraints plus one code path:

| Guard | Effect |
|---|---|
| `auction_winners_one_live` (partial unique on `auction_id` where status is `PENDING_PAYMENT`/`PAID`) | Second `closeAuction` cannot insert a second **live** winner; expired attempts remain as history. |
| `auction_winners.winning_bid_id @unique` | A bid cannot be reused as a winner elsewhere. |
| `auction_winners.order_id @unique` + `orders.auction_winner_id @unique` | One win → one order, from both sides. |
| `buyNow` takes the same `FOR UPDATE` lock and re-checks status | Buy Now during the last second of a bid war cannot sell an already-won lot. |
| `closeAuction` early-returns the recorded outcome | Idempotent re-runs (retry, duplicate worker tick) are safe. |

`buyNow` sets `current_bid_id`/`winner` state and the winner row in the same
transaction, then flips the auction to `ENDED_AWAITING_PAYMENT`. A pending bid in
flight either blocks on the lock and then fails with `AUCTION_CLOSED`, or completes
first and pushes the price above the Buy Now trigger — both outcomes are correct.

## 7. What is *not* proven here

Unit tests prove the **decision functions** and the **schema constraints**. They do
not open two PostgreSQL connections. A real `FOR UPDATE` race, deadlock behaviour
under load, and lock timeouts belong in staging:

```sql
-- session 1
BEGIN; SELECT * FROM auctions WHERE id = 1 FOR UPDATE; -- hold
-- session 2
BEGIN; SELECT * FROM auctions WHERE id = 1 FOR UPDATE; -- must block
```

Recommended staging drill before launch:

1. 30 concurrent `POST /bids` at the same amount from distinct users;
2. assert exactly one `ACTIVE` bid (the leader), every other bid `OUTBID`,
   `current_bid_id` pointing at that `ACTIVE` row, `bid_count` equal to the number of
   accepted bids, and no HTTP 500s;
3. kill the process mid-transaction and confirm no partial state remains.

## 8. Performance notes

- The lock is per auction row, so unrelated auctions never contend.
- The transaction is short (a handful of indexed statements); do not add network
  calls inside it. Notifications and socket broadcasts already run in
  `onPostCommit`.
- `bid_count` is incremented atomically (`{ increment: 1 }`) rather than
  read-modify-written.
- Bid history is paginated and reads only masked columns.
