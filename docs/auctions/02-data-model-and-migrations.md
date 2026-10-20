# 02 — Data model and migrations

## 1. Enums

```prisma
enum AuctionMode       { AUCTION  BUY_NOW  AUCTION_WITH_BUY_NOW }
enum AuctionStatus     { DRAFT SCHEDULED ACTIVE ENDING ENDED_AWAITING_PAYMENT
                         PAYMENT_PENDING SOLD ENDED_NO_BIDS ENDED_RESERVE_NOT_MET
                         WINNER_PAYMENT_EXPIRED UNSOLD CANCELLED DISPUTED }
enum AuctionBidStatus  { ACTIVE OUTBID CANCELLED }
enum AuctionWinnerStatus { PENDING_PAYMENT PAID EXPIRED CANCELLED }
```

`AuctionBidStatus` records *that bidder's* position at a point in time. A bid is
`ACTIVE` while it leads an open auction, `OUTBID` the moment a higher valid bid lands
(same transaction), and `CANCELLED` only through the audited admin dispute process.
Bids are never deleted and never have their `amount` changed.

There is deliberately **no `WON`/`LOST` bid status**: "this auction was won by this
bid" is already recorded twice, more authoritatively, on `auction_winners.winning_bid_id`
and `auctions.winner_bid_id`. Duplicating it as a mutable bid status would add a
second source of truth (and an `ALTER TYPE` migration) for no gain; the winning bid
simply stays `ACTIVE` after close. `listMyBids` derives each bidder's outcome from the
auction + winner rows instead.

## 2. Models (abridged)

```prisma
model Auction {
  id            BigInt @id @default(autoincrement())
  tenant_id     Int?                       // null = platform-level
  product_id    BigInt @unique             // one auction record per product
  vendor_id     Int
  mode          AuctionMode
  status        AuctionStatus @default(DRAFT)
  start_price   Decimal @db.Decimal(12, 2)
  min_increment Decimal @db.Decimal(12, 2)
  reserve_price Decimal? @db.Decimal(12, 2)
  buy_now_price Decimal? @db.Decimal(12, 2)
  current_price Decimal? @db.Decimal(12, 2)
  final_price   Decimal? @db.Decimal(12, 2)
  quantity      Int  @default(1)
  starts_at     DateTime @db.Timestamp(3)
  ends_at       DateTime @db.Timestamp(3)
  original_ends_at DateTime @db.Timestamp(3)
  extension_count  Int @default(0)
  bid_count     Int @default(0)
  current_bid_id BigInt? @unique
  winner_bid_id  BigInt? @unique
  payment_deadline_minutes Int @default(1440)
  rules         Json?
  metadata      Json?
}

model AuctionBid {
  id             BigInt @id @default(autoincrement())
  auction_id     BigInt
  bidder_id      Int
  amount         Decimal @db.Decimal(12, 2)
  status         AuctionBidStatus @default(ACTIVE)
  accepted_at    DateTime @db.Timestamp(3)   // server clock
  idempotency_key String? @unique
  ip_address     String?
  metadata       Json?
  @@index([auction_id, amount, accepted_at])
  @@index([bidder_id, status])
}

model AuctionWinner {          // one row per W I N N E R   A T T E M P T
  id             Int      @id @default(autoincrement())
  auction_id     Int                     // NOT unique — see §3.1
  winning_bid_id Int?     @unique        // null for a Buy Now win
  bidder_id      Int
  final_amount   Decimal  @db.Decimal(12, 2)
  status         AuctionWinnerStatus @default(PENDING_PAYMENT)
  payment_deadline DateTime
  paid_at        DateTime?
  expired_at     DateTime?
  order_id       Int?     @unique
  fallback_offered Boolean @default(false)
  @@index([auction_id, status])        // serves the one-live-attempt lookup
  @@index([bidder_id, status])
}

model AuctionEvent {          // append-only
  auction_id BigInt
  event_type String           // bid_accepted | extended | closed | ...
  actor_id   Int?
  payload    Json?
  created_at DateTime @default(now())
}

model AuctionWatcher {
  auction_id BigInt
  user_id    Int
  @@unique([auction_id, user_id])
}
```

Additive columns on existing tables:

```prisma
Product  sale_mode          SaleMode (default BUY_NOW)   // AUCTION / BUY_NOW
Order    auction_id         BigInt?                      // informational link
Order    auction_winner_id  BigInt? @unique              // prevents two orders per win
```

`Order.auction_winner_id` is the schema-level guarantee that a winner cannot be
invoiced twice. `Order.auction_id` is for reporting; it is intentionally *not* unique
because one auction could, in principle, produce a replacement order after a refund.

## 3. Why each unique constraint exists

| Constraint | Prevents |
|---|---|
| `auctions.product_id @unique` | Two live auctions on the same product. |
| `auction_winners` partial unique index `auction_winners_one_live` on `auction_id` `WHERE status IN ('PENDING_PAYMENT','PAID')` | "Sold twice" — a second close writing a second *live* winner. Expired attempts stay behind as an audit trail. |
| `auction_winners.winning_bid_id @unique` | One bid winning two auctions (data corruption). |
| `auction_winners.order_id @unique` | Two orders for one win. |
| `orders.auction_winner_id @unique` | Same, from the order side (defence in depth). |
| `auction_bids.idempotency_key @unique` | Replayed POST double-counting a bid. |
| `auctions.current_bid_id @unique` | A bid being "current" in two auctions. |
| `auctions.winner_bid_id @unique` | A bid being the winner of two auctions. |
| `auction_watchers (auction_id, user_id) @unique` | Duplicate watch rows. |

### 3.1 One winner *row per attempt*, one live attempt per auction

`auction_winners.auction_id` is **not** `@unique` on purpose. Scenario E
(winner does not pay → offer the lot to the next bidder) needs the expired
attempt to survive: it records who won first, when their deadline lapsed, and
which order had to be voided. A single-row model could not express that without
destroying history, and the fallback `INSERT` violated the unique constraint.

The "sold twice" guarantee moved to a **partial** unique index, which Prisma's
DSL cannot express. It is declared once, in
`backend/src/utils/baselineDdl.ts` (`BASELINE_EXTRA_DDL`), and emitted by both the
generated baseline and the module migration:

```sql
CREATE UNIQUE INDEX "auction_winners_one_live"
  ON "auction_winners"("auction_id")
  WHERE "status" IN ('PENDING_PAYMENT', 'PAID');
```

The generator derives the other 7,000+ statements from `schema.prisma`, but a
partial index has no schema syntax, so `BASELINE_EXTRA_DDL` is the single source
for it. `db:migrate:baseline --check` therefore fails if the baseline ever loses
the index, and a database bootstrapped from the baseline alone still gets the
invariant. Both statements use `IF NOT EXISTS`, so baseline + migration is a
no-op.

Consequences:

- A second live winner for the same auction is still a database error.
- `pickCurrentWinner()` resolves "the" winner deterministically:
  `PAID` → newest `PENDING_PAYMENT` → newest row.
- Every read path must use `winners` (a list, newest first) and never assume
  a single `winner` relation.
- `@@index([auction_id, status])` backs both the partial index lookup and the
  `WHERE auction_id = ? AND status = 'PENDING_PAYMENT'` reads.

Every one of these is asserted by name in `backend/tests/auction.test.ts`
(section `one-sale-per-auction guarantees`) — a schema edit that drops one fails the
build.

## 4. Indexes that the hot paths rely on

| Index | Query it serves |
|---|---|
| `(auction_id, amount DESC, accepted_at ASC)` | Tie-break winner selection and bid history ordering. |
| `(bidder_id, status)` | "My Bids" buckets and repeat-non-payment detection. |
| `(status, ends_at)` | The lifecycle sweep (`discoverAuctionsForLifecycle`). |
| `(vendor_id, status)` | Vendor dashboard. |
| `(auction_id, created_at)` on `AuctionEvent` | Event timeline. |

## 5. Applying the migration

```bash
# staging first
npx --prefix backend prisma migrate deploy
npx --prefix backend prisma generate      # or db:generate:offline without network

# verify RLS coverage
bash backend/scripts/check-rls-coverage.sh   # if present in your environment
```

The migration is **additive only**: 5 tables, 4 enums, 3 columns, 3 enum values.
Nothing is renamed or dropped, so a rollback is a clean `DROP` and existing rows are
untouched.

### RLS

All five tables get `ENABLE ROW LEVEL SECURITY`, a `tenant_isolation` policy using the
same `current_setting('app.current_tenant')` predicate as the rest of the schema, and
`FORCE` where the platform default applies. The applied counts are:

- 706 tables with `ENABLE ROW LEVEL SECURITY`
- 34 with `FORCE`
- 672 cutover candidates

`backend/scripts/tenant-rls-auction-backfill-audit.sql` documents the backfill
assertions; `backend/scripts/force-rls-cutover.mjs` re-derived the cutover plan and is
green in `forceRlsCutoverScript.test.ts` (7/7).

## 6. Rollback

```bash
psql "$DATABASE_URL" -f backend/scripts/auction-rollback.sql
```

Drops the five tables (children first), the additive columns and the new enum types.
It does **not** refund money or cancel live auctions — do that through the admin
screen first, and archive `auction_*` rows before running it.

## 7. Local development without a database

The auction tests are pure-unit and static-file assertions, so they run with only the
generated Prisma client:

```bash
npm --prefix backend run db:generate:offline
npm --prefix backend test -- auction
```

`npx prisma generate` requires downloading engine binaries and will fail in a
network-restricted sandbox — use `db:generate:offline`.

## 8. Writing a query against these tables

Read-only reporting should join through the public view shaped by
`decorateAuctionView`, or select explicitly. Two rules:

1. **Never select `auction_bids` joined to `users` and return raw names/emails.**
   Use `maskDisplayName(first_name, last_name)`.
2. **Never compute a winner with `ORDER BY amount DESC LIMIT 1` in ad-hoc SQL.**
   Use `resolveWinningBid` semantics: `ORDER BY amount DESC, accepted_at ASC,
   id ASC`. A plain `LIMIT 1` without the tie-break can return the *second* bid at an
   equal amount.
