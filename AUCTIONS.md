# WMPC — Product Bidding & Highest-Bidder-Win Auctions (Session 37)

**Status: implemented in code, exercised by 183 unit/contract tests. Not staging-certified.**
See §12 *Limitations* before describing this as production-ready.

The auction module lets a WMPC vendor list a product as an auction, lets customers
compete with bids, and hands the highest eligible bidder a **real WMPC order** with a
payment deadline when the auction closes.

It is **not** a separate auction website. It is a new purchase mode on the existing
`Product` catalogue that reuses the existing order, payment, escrow, wallet, ledger,
notification, audit, RBAC, tenant-isolation and real-time infrastructure.

**Developer deliverables (10 documents):** see `docs/auctions/README.md` for the index —
architecture/reuse map, data model, API reference, state machine, concurrency design,
payment & ledger integrity, fraud controls, frontend integration, test plan, and the
operations runbook with the full limitations list.

---

## 1. Architecture audit — what was reused vs. what was added

### Reused (unchanged authority)

| Concern | Existing WMPC component | How auctions use it |
|---|---|---|
| Product catalogue | `Product` / `ProductCategory` / `ProductMedia` | The auction's item is a normal product row (`auctions.product_id` is unique). Images, description, category, stock and vendor all come from it. |
| Orders | `order.service.createOrder` | A won auction creates its order through this function — never a bespoke order insert. |
| Pricing authority | `resolveOrderPricing` | Extended with a **server-only** price-override map so the committed winning bid becomes the order subtotal. The override is rebuilt from the DB inside the order transaction; it is never accepted from an HTTP body. |
| Payments | `payOrderWithWallet`, `paymentGateway.service` verification/webhook chain | The winner pays through the normal order payment path. `SOLD` is set only from a verified `PENDING → PAID` transition. |
| Escrow & settlement | `escrow.service`, `vendorSettlement.service` | Untouched. Auction proceeds flow through the same hold/release/settlement rules as any other order. |
| Wallet / ledger | `Wallet`, `WalletLedger`, `EscrowLedger` | **No new ledger, no auction wallet.** Bids move no money. |
| Notifications | `notification.service.notify` (BullMQ + in-app) | Outbid, bid-accepted, extension, win, payment-confirmed, expiry and fallback notices. |
| Real-time | Socket.io (`socket/index.ts`) | New `auction:<id>` rooms + `broadcastAuctionEvent`. |
| Audit | `AuditLog`, `recordAdminAudit` | Every privileged auction action writes an audit row. |
| RBAC | `authenticate`, `requireRoles` | Route-level; ownership and state re-checked in the service. |
| Tenant isolation | `withTenantContext` + RLS GUCs | All auction writes run inside GUC-scoped transactions; the 5 new tables carry `tenant_isolation` policies. |
| Fraud | `FraudAlert` + admin review queue | New alert types; auction signals land in the same reviewer workflow. |
| Platform governance | `PlatformFeatureControl` | New `auctions.*` capability tree (10 nodes, 2 financial-tier). |

### Added

| Layer | File |
|---|---|
| Schema | `backend/prisma/schema.prisma` — enums `AuctionMode`, `AuctionStatus`, `AuctionBidStatus`, `AuctionWinnerStatus`; models `Auction`, `AuctionBid`, `AuctionWinner`, `AuctionEvent`, `AuctionWatcher`; additive `Product.sale_mode`, `Order.auction_id`, `Order.auction_winner_id` |
| Migration | `backend/prisma/migrations/20261020000000_auction_system/migration.sql` |
| Rollback | `backend/scripts/auction-rollback.sql` |
| Backfill audit | `backend/scripts/tenant-rls-auction-backfill-audit.sql` |
| Config service | `backend/src/services/auctionConfig.service.ts` |
| Core service | `backend/src/services/auction.service.ts` |
| Fraud glue | `backend/src/services/auctionFraud.service.ts` |
| Lifecycle job | `backend/src/jobs/auctionLifecycle.job.ts` |
| Controllers | `backend/src/controllers/auction.controller.ts` |
| Routes | `backend/src/routes/auction.routes.ts` (public/customer/vendor) + `backend/src/routes/auctionAdmin.routes.ts` (admin) |
| Tests | `backend/tests/auction.test.ts` |
| Customer UI | `frontend/src/app/auctions/page.tsx`, `frontend/src/app/auctions/[id]/page.tsx`, `frontend/src/app/dashboard/auctions/page.tsx` |
| Vendor UI | `frontend/src/app/vendor/auctions/page.tsx` |
| Admin UI | `frontend/src/app/dashboard/admin/auctions/page.tsx` |
| Product bridge | `frontend/src/components/auctions/AuctionProductBanner.tsx` |
| Client helpers | `frontend/src/lib/auction.ts` |

---

## 2. Data model

```
Product 1 ── 0..1 Auction 1 ── * AuctionBid
                     │
                     ├── 0..1 AuctionWinner ── 0..1 Order   (order.auction_winner_id UNIQUE)
                     ├── *    AuctionEvent   (append-only audit trail)
                     └── *    AuctionWatcher (unique per user+auction)
```

Money columns are `DECIMAL(12,2)` throughout (`start_price`, `min_increment`,
`reserve_price`, `buy_now_price`, `current_price`, `final_price`, `amount`,
`final_amount`). No `Float` appears in any auction model — asserted by test.

### Integrity constraints (the invariants that make "sold twice" impossible)

| Constraint | Why |
|---|---|
| `auctions.product_id` UNIQUE | One live auction record per product. |
| `auction_winners` partial UNIQUE on `auction_id` **where status is live** | At most one *live* winner per auction — while still keeping expired attempts as history for Scenario E. |
| `auction_winners.winning_bid_id` UNIQUE | One bid cannot win two auctions. |
| `auction_winners.order_id` UNIQUE | One winner → at most one order. |
| `orders.auction_winner_id` UNIQUE | One auction win → at most one order (defence in depth). |
| `auction_bids.idempotency_key` UNIQUE | Replayed bid requests cannot double-post. |
| `auctions.current_bid_id` / `winner_bid_id` UNIQUE | A bid is "current"/"winner" for exactly one auction. |
| `auction_watchers (auction_id, user_id)` UNIQUE | Idempotent watch. |

---

## 3. Auction lifecycle

```
DRAFT ──► SCHEDULED ──► ACTIVE ──► ENDING ──► ENDED_AWAITING_PAYMENT ──► SOLD
  │           │           │          │                │
  │           │           │          │                ├──► PAYMENT_PENDING ──► SOLD
  │           │           │          │                └──► WINNER_PAYMENT_EXPIRED ──► UNSOLD
  │           │           │          ├──► ENDED_NO_BIDS
  │           │           │          ├──► ENDED_RESERVE_NOT_MET
  │           │           │          └──► CANCELLED / DISPUTED
  └───────────┴───────────┴──► CANCELLED
                              DISPUTED ◄──► (resolve → SOLD / UNSOLD / CANCELLED / ENDED_AWAITING_PAYMENT)
```

`AUCTION_TRANSITIONS` in `auction.service.ts` is the single source of truth and is
unit-tested. Notably **`ACTIVE → SOLD` is forbidden**: an auction can only become
`SOLD` after it has closed and a verified payment arrives. `CANCELLED` is terminal.

Status is never accepted from a client. The routes expose *actions*
(`publish`, `cancel`, `bids`, `buy-now`, `pay`, `dispute`, `resolve`); the service
derives the state.

---

## 4. The bid path (the part that must never be wrong)

```
POST /api/v1/auctions/:id/bids
  │
  ├─ authenticate → bid rate limiter (per user, default 20/min)
  ├─ idempotency replay?  → return the original bid
  └─ ONE transaction:
       SELECT * FROM auctions WHERE id = $1 FOR UPDATE      ← serialises concurrent bids
       ├─ re-read product / bidder / platform config
       ├─ evaluateBidEligibility()  (pure, unit-tested)
       │    • not the vendor's own listing
       │    • account ACTIVE (+ email verified if policy requires)
       │    • auction open and now < ends_at (server clock)
       │    • amount ≥ minimum_next_bid
       │    • amount ≤ sanity ceiling
       ├─ rate limits (per minute / per hour) + duplicate-effort guard
       ├─ risk signals computed and stored as evidence (never auto-blocks)
       ├─ INSERT auction_bids (status ACTIVE, accepted_at = server now)
       ├─ demote previous leader  ACTIVE → OUTBID  (status flip only)
       ├─ UPDATE auctions SET current_price, current_bid_id, bid_count+1
       ├─ anti-sniping: if inside window and extensions remain,
       │                ends_at = ends_at + extension, extension_count+1
       ├─ INSERT auction_events (bid_accepted)
       └─ onPostCommit → notifications + socket broadcast
```

**Why this resolves simultaneity correctly:** two requests for the same auction
serialise on the `FOR UPDATE` row lock. The second transaction re-reads
`current_price` *after* the first commits, so its eligibility check runs against the
committed state and it either accepts a genuinely higher bid or fails with
`AUCTION_BID_TOO_LOW` / a clear message. There is no read→compute→write window.
The losing bidder is told a higher bid was accepted first; nobody's bid is silently
overwritten, and bids are never mutated after commit (only their `status` flips to
`OUTBID`).

**Tie-breaking (Scenario D).** Published default: highest amount wins; among equal
amounts the **first bid the server accepted** wins. Implemented in pure
`resolveWinningBid` and indexed by `(auction_id, amount DESC, accepted_at ASC)`.
The test asserts the winner is identical under every input permutation.

**Anti-sniping (spec §6).** Default: a valid bid inside the final 2 minutes extends
the auction by 2 minutes, resetting the window; `max_extensions` caps the cascade
(default 12). The extension is written in the *same* transaction as the bid, so a
bid can never be accepted against an auction that closed a millisecond earlier, and
no viewer is ever shown an end time the database did not commit.

---

## 5. Winner determination and the six outcomes

Run by `closeAuction` (and by the lifecycle sweep) once `ends_at` has passed.

| Scenario | Outcome | Auction status |
|---|---|---|
| A — valid bids, reserve met | Winner record + payment deadline; winner notified | `ENDED_AWAITING_PAYMENT` |
| B — no bids | No winner, no order, vendor notified | `ENDED_NO_BIDS` |
| C — reserve not met | No winner unless the vendor's published rules say otherwise | `ENDED_RESERVE_NOT_MET` |
| D — equal amounts | First server-accepted bid wins | `ENDED_AWAITING_PAYMENT` |
| E — winner doesn't pay | Winning attempt `EXPIRED` **as its own row** (history is kept, the abandoned PENDING order is voided); the next eligible bidder that still clears the reserve is **offered** their own bid and must explicitly accept | `ENDED_AWAITING_PAYMENT` (fallback) or `UNSOLD` |
| F — vendor cancels | Blocked once bids exist unless the published policy permits; reason + audit + admin flag | `CANCELLED` |

`closeAuction` is idempotent: re-running on a closed auction returns the recorded
outcome instead of creating a second live winner (which the partial unique index
`auction_winners_one_live` would reject anyway).

---

## 6. Orders, payment and financial integrity

1. Winner opens `/auctions/:id`, enters a delivery address and presses **Pay** →
   `POST /api/v1/auctions/:id/pay`.
2. `finalizeWinnerPurchase` verifies the caller *is* the winner, the deadline has not
   passed, and no order exists yet; then calls `order.service.createOrder` with an
   `auction` linkage block.
3. `createOrder` re-reads the `auction_winners` row **inside the order transaction**
   and refuses to proceed if the stated per-unit price, bidder or product disagree
   with the database (`AUCTION_PRICE_MISMATCH`, `AUCTION_WINNER_MISMATCH`,
   `AUCTION_ITEM_MISMATCH`). The winning bid becomes the order subtotal; shipping and
   tax are then calculated by the existing engines and itemised on the order.
4. Money then moves through the normal rails, in a second phase that holds no open
   database transaction: **wallet** → `payOrderWithWallet` (guarded debit + escrow);
   **card/gateway** → `initializePayment` with the server-computed total, returning an
   `authorizationUrl` the browser is redirected to. A physical lot requires a
   delivery address (`AUCTION_SHIPPING_ADDRESS_REQUIRED`).
5. On a **verified** `PENDING → PAID` transition, `reconcileAuctionOrderPayment`
   marks the winner `PAID` and the auction `SOLD` — called from both wallet payment
   and the gateway settle path, inside the same transaction.
6. Fulfilment, delivery, cancellation, refund and dispute continue through the
   existing WMPC workflows.

**What the module deliberately does NOT do:**

- No second wallet, ledger, escrow or settlement system.
- A bid is **not** revenue and never credits the vendor.
- Placing a bid holds, freezes or authorises **no** customer funds.
- An accepted bid is never treated as a completed payment; no fake confirmation.
- A fallback bidder is never auto-charged — they must accept the offer, then pay, and
  `/pay` refuses (`AUCTION_FALLBACK_NOT_ACCEPTED`) until they have accepted.
- An idempotency replay only ever returns the caller's **own** order; a key owned by
  another customer is a conflict, never a cross-customer read.

Deployment note: deposits/card authorisations at bid time are **not implemented**. If
introduced later, they must be documented against actual provider capabilities
(authorisation hold windows, partial capture, release timing, refund behaviour) and
reviewed for compliance before shipping.

---

## 7. API surface

Base path `/api/v1`. Responses use the standard WMPC envelope
`{ success, data, meta? }` / `{ success:false, error:{ code, message } }`.

### Public / customer

| Method | Path | Notes |
|---|---|---|
| GET | `/auctions` | Catalogue. Filters: `status`, `categoryId`, `vendorId`, `search`, `page`, `limit`. Defaults to open + scheduled. |
| GET | `/auctions/:id` | Full view with masked bid history, server-synced countdown, reserve status (never the amount while live). |
| GET | `/auctions/product/:productId` | The auction attached to a catalogue product (used by the product page banner). |
| GET | `/auctions/:id/bids` | Paginated, privacy-masked bid history. |
| POST | `/auctions/:id/bids` | Place a bid. Accepts `Idempotency-Key`. |
| POST | `/auctions/:id/buy-now` | Immediate purchase at the Buy Now price. |
| POST | `/auctions/:id/pay` | Create the winner's order **and** pay it: wallet debits inline, card returns a gateway redirect. |
| POST | `/auctions/:id/accept-fallback` | Next bidder accepts a fallback offer. |
| POST/DELETE | `/auctions/:id/watch` | Watchlist. |
| GET | `/auctions/me/bids` | Customer dashboard feed (bucketed). |
| GET | `/auctions/me/auctions` | Vendor's auctions. |
| GET | `/auctions/:id/vendor-bids` | Vendor's anonymised bid history. |

### Vendor

| Method | Path |
|---|---|
| POST | `/auctions` |
| PATCH | `/auctions/:id` (DRAFT/SCHEDULED only) |
| POST | `/auctions/:id/publish` |
| POST | `/auctions/:id/cancel` (`{ reason }`) |

### Admin (`/api/v1/admin/auctions`, ADMIN / SUPER_ADMIN / CONTROL_ADMIN)

| Method | Path | Role |
|---|---|---|
| GET | `/` | all staff roles |
| GET/PATCH | `/config` | **SUPER_ADMIN only** |
| POST | `/lifecycle/run` | ADMIN, SUPER_ADMIN |
| POST | `/:id/cancel` | ADMIN, SUPER_ADMIN |
| POST | `/:id/dispute` | ADMIN, SUPER_ADMIN |
| POST | `/:id/resolve` | ADMIN, SUPER_ADMIN |

There is **no** endpoint that accepts a status, an award, or a bid edit. Bid history
is immutable; changing a winner requires the audited dispute process.

---

## 8. Real-time

- `socket/index.ts` adds `auction:join` / `auction:leave` (room `auction:<id>`) and
  `broadcastAuctionEvent`.
- Events: `auction:created`, `auction:bid`, `auction:ending`, `auction:winner`,
  `auction:buy_now`, `auction:cancelled`, `auction:payment_confirmed`,
  `auction:fallback_offered`.
- Broadcasts fire **only from post-commit hooks** (`onPostCommit`), so a rolled-back
  bid can never be broadcast.
- Payloads are composed server-side and contain no PII, no bidder id and no user
  email/phone. The client treats them as *hints*: it re-fetches the authoritative
  view, and a fallback poll every 10 s keeps the page correct if the socket drops.

---

## 9. Countdown & time zones

- `starts_at` / `ends_at` are `TIMESTAMP(3)` stored as absolute instants (UTC).
- The API returns `ends_at` (ISO-8601) **and** `time_remaining_ms` computed from the
  server clock.
- The UI renders the countdown from those values and formats absolute times with
  `toLocaleString()` in the viewer's zone.
- The browser clock is never used as the deadline, and no client can extend a close
  time — only a committed qualifying bid can, inside its transaction.
- DST transitions cannot shift a deadline: tests pin the same UTC instant across a
  European spring-forward and a US fall-back.

---

## 10. Fraud prevention

| Risk | Control |
|---|---|
| Vendor bidding on own listing | Hard block in `evaluateBidEligibility` (+ Buy Now equivalent). |
| Shill bidding from the vendor's network | `VENDOR_NETWORK_BID` signal (severity 80) → `AUCTION_SHILL_BIDDING` alert for human review. |
| Fake/new accounts inflating price | High-value-bid-from-new-or-unverified signal; optional platform-wide email-verification requirement. |
| Automated bid spam | Per-user minute/hour limits + a dedicated route limiter. |
| Duplicate / replayed requests | Unique `idempotency_key` + same-amount-within-a-minute duplicate guard. Order replays are scoped to the owning customer, so a guessed auction key cannot fetch or pay another customer's order. |
| Last-second sniping patterns | `LAST_SECOND_BURST` signal + anti-sniping extension. |
| Vendor cancelling to dodge a winner | Policy-gated cancellation, audit row, admin notification. |
| Repeat non-payment | Expiry tracking + escalation alert at 2+ expired wins. |
| Shared IP | Recorded as a **signal only**; never an automatic fraud conclusion, always a human review path. |

Signals are stored on the bid row (`metadata.risk_signals`) and mirrored into the
existing `FraudAlert` queue. Nothing is auto-cancelled on a signal alone.

---

## 11. Tests

`backend/tests/auction.test.ts` — **183 tests**, no database required (pure decision
contracts + schema/migration assertions). Coverage map to the spec's 22 requirements:

| # | Requirement | Where |
|---|---|---|
| 1 | Vendor creates/schedules | `auction creation validation` |
| 2 | Activates at the correct time | `auction window is server-clock driven` |
| 3 | Valid bid accepted | `bid eligibility` |
| 4 | Below-minimum rejected (with the exact ₦52,000 example) | `bid eligibility` / `minimum next bid` |
| 5 | Closed auctions reject bids | `bid eligibility`, `status machine` |
| 6 | Simultaneous bids resolved | `winner selection` (order-independence) |
| 7 | Outbid notifications | `auction service` post-commit assertions |
| 8 | Anti-sniping | `anti-sniping` (window, cap, chaining) |
| 9 | Highest bidder wins | `winner selection` |
| 10 | No-bid auctions end without a winner | `resolveWinningBid([])`, lifecycle |
| 11 | Reserve rules | `reserve price` |
| 12 | Buy Now + bids cannot double-sell | `one-sale-per-auction guarantees` |
| 13 | Payment deadlines | `winner fallback policy` |
| 14 | Expired payment fallback | `winner fallback policy` |
| 15 | Webhook retries don't duplicate | `payment idempotency` |
| 16 | Vendors can't bid on own listing | `self-bid prevention` |
| 17 | Unauthorized cannot modify | `authorization surface` |
| 18 | Jobs recover after failure | `lifecycle job recovery` |
| 19 | Cancellation/moderation audited | `cancellation + moderation audit` |
| 20 | Orders reconcile with ledger | `financial integrity` |
| 21 | Time zones/DST | `server-side time authority` |
| 22 | Concurrent bids → correct winner | `winner selection` (permutation test) |

Run:

```bash
npm --prefix backend run db:generate:offline     # offline client (sandbox/CI without Prisma binaries)
npm --prefix backend test -- auction             # the auction suite
npm --prefix backend test                        # full suite
```

Current full-suite result: **2904 passed | 8 failed | 287 skipped** (6 pre-existing failing files).
All 8 failures are pre-existing and unrelated to auctions — homepage visual assertions
and one frontend wiring assertion — and they fail identically on the pre-auction tree
(verified by stashing this work and re-running). Two baseline failures
(`designSystemPackage`, `documentationPortal`) now pass because this work regenerated
the documentation portal and SDK/docs artifacts.

---

## 12. Deployment

1. **Apply migrations** (staging first):
   ```bash
   npx --prefix backend prisma migrate deploy
   ```
   The migration is additive only: 5 new tables, 4 new enums, 3 additive columns,
   3 additive `FraudAlertType` values, RLS policies and grants.
2. **Regenerate the Prisma client** in the deploy image (`prisma generate`).
3. **No seed or backfill is required** — new tables start empty and every existing
   product keeps `sale_mode = 'BUY_NOW'`.
4. **Scheduler**: the lifecycle sweep registers with `startWorkers()` alongside the
   escrow and fraud jobs. A dedicated worker process needs `PROCESS_ROLE=worker|all`.
5. **Configuration**: defaults ship enabled. Review them from
   `/dashboard/admin/auctions` (Super Admin) before opening to vendors — especially
   `max_duration_minutes`, `payment_deadline_minutes`, `max_active_auctions_per_vendor`
   and `bidder_verification_required`.
6. **Kill switch**: `enabled: false` in the auction config stops new auctions, bids
   and Buy Now purchases. It deliberately does not gate closing, payment expiry,
   reconciliation or refunds, so auctions already in flight still settle. The
   `auctions.*` Platform Feature Control entries are the governance catalogue, not
   an inline gate (same as every other module).
7. **Rollback**: `backend/scripts/auction-rollback.sql` drops the auction tables and
   the additive columns. Run it only after archiving auction data; it does not
   refund or cancel live auctions — do that from the admin screen first.

### Operational checks after deploy

```bash
curl -s "$API/api/v1/auctions?limit=1"                     # catalogue responds
curl -s "$API/api/v1/admin/auctions/config" -H "Authorization: Bearer <superadmin>"
# then: create a ₦100 test auction ending in 10 minutes, bid from a second account,
# let the sweep close it, and confirm the winner order + SOLD transition.
```

---

## 13. Limitations (state these plainly)

1. **Not staging-certified.** All verification so far is unit/contract level plus
   typecheck, lint and build. No auction has been run against a live PostgreSQL +
   Redis staging stack, so the row-lock path, the RLS policies and the socket
   broadcast are proven by design and by pure-function tests, not by a live
   concurrent-bid drill.
2. **Concurrency tests are pure-function, not multi-connection.** The ordering logic
   is proven deterministic, but a true two-connection `FOR UPDATE` race belongs in
   staging (`pgbench`/two workers) and has not been executed here.
3. **No bid deposits or card authorisations.** As specified, bidding moves no money.
   Consequently a non-paying winner costs the vendor time, mitigated only by the
   expiry + fallback policy.
4. **Single-unit auctions are the well-tested path.** `quantity > 1` is supported in
   the data model and pricing (`final_amount = unit × quantity`), but the UI presents
   the win as a single lot and there is no per-unit bid ladder.
5. **Buy Now has no partial-quantity purchase** — it buys the whole lot.
6. **Reserve disclosure is met/not-met while live.** The amount is revealed only
   after close. This is intentional (sellers must not be able to fish for the
   reserve), but it means bidders cannot see how far away the reserve is.
7. **Fraud detection is signal-based, not predictive.** No ML scoring; thresholds are
   configurable constants and every flag is human-reviewed.
8. **SMS/email delivery depends on the existing notification worker.** If Redis is
   absent, in-app rows still get created but queued channels degrade (this is the
   platform-wide notification behaviour, not auction-specific).
9. **No vendor-initiated relist action yet.** `UNSOLD`/`ENDED_NO_BIDS` auctions can be
   re-opened by editing and publishing, and the transition is allowed, but there is no
   one-click "relist" button.
10. **Auction images/videos are the product's media.** Vendors attach auction media by
    editing the product; there is no auction-only media set.
11. **No buyer premium / auction fee.** Platform commission flows through the existing
    `commission.service` rules on the resulting order.
12. **Existing test-suite baseline is not green** (8 pre-existing failing files). The
    release gate will stay red until those are fixed independently of this module.

---

## 14. Preserved marketplace behaviour

- `Product` gains only `sale_mode` (default `BUY_NOW`); every existing product and
  checkout path is unaffected.
- `Order` gains two nullable columns; existing order creation, payment, escrow,
  settlement and refund flows are unchanged, and non-auction orders never populate
  them.
- `createOrder`'s pricing remains server-authoritative: the new override map is empty
  unless a verified auction linkage is supplied by the auction service.
- No existing route, model, enum value or ledger entry was renamed or removed.
