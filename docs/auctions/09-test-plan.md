# 09 — Test plan and coverage matrix

## 1. What runs today

```bash
npm --prefix backend run db:generate:offline
npm --prefix backend test -- auction
```

`backend/tests/auction.test.ts` — **183 tests**, all green, no database or Redis
required. The suite is intentionally built on:

- the **pure decision functions** exported from `auction.service.ts`, and
- **static assertions** over the Prisma schema, the migration SQL and the route table.

That choice is what lets the suite run in a sandbox with no services and still catch
the failure modes that matter (wrong winner, double sale, missing constraint, missing
audit).

## 2. Spec requirement → test mapping

| # | Requirement | Test group | What it asserts |
|---|---|---|---|
| 1 | Vendor creates an auction with server-side validation | `auction creation validation` | Durations, increments, start price, reserve < start, Buy Now < start, category eligibility all rejected with the right code |
| 1 | Buy Now / Auction / Auction+Buy Now modes | `auction creation validation` | Mode derivation from presence of `buyNowPrice`; Buy Now disallowed when config forbids |
| 2 | Activation at the scheduled time | `auction window is server-clock driven` | `isAuctionOpen` boundaries at `starts_at - 1ms`, `starts_at`, `ends_at`, `ends_at + 1ms` |
| 3 | Valid bid accepted | `bid eligibility` | Minimum valid, above minimum, large valid |
| 4 | Below-minimum rejected (₦50,000 @ ₦1,000 increment → ₦52,000) | `minimum next bid` / `bid eligibility` | `minimumNextBid` returns start price before any bid and current+increment after; ₦51,999 rejected |
| 5 | Closed auction rejects bids | `bid eligibility` | Every closed status rejected |
| 6 | Simultaneous bids resolved deterministically | `winner selection` | All permutations of the same input produce the same winner |
| 7 | Outbid notification | `auction service` source assertions | `placeBid` demotes the prior leader and queues `AUCTION_OUTBID` in post-commit |
| 8 | Anti-sniping | `anti-sniping` | Every qualifying bid adds exactly one full extension period to `ends_at` (asserted at 1 ms / 1 s / 30 s / 60 s / 119 s before close); outside window does not extend; `max_extensions` caps; chaining works |
| 9 | Highest bidder wins | `winner selection` | Highest amount wins regardless of insertion order |
| 10 | No-bid auction ends without a winner | `winner selection` / lifecycle | `resolveWinningBid([]) === null`; close produces `ENDED_NO_BIDS` |
| 11 | Reserve met / not met | `reserve price` | Reserve never disclosed while live; unmet reserve produces no winner |
| 12 | Buy Now cannot double-sell | `one-sale-per-auction guarantees` | Unique constraints present and enforced; Buy Now takes the same lock |
| 13 | Payment deadline enforced | `winner fallback policy` | Bid before deadline accepted; after deadline rejected |
| 14 | Expired winner falls back | `winner fallback policy` | Next bidder offered their own amount; depth capped at 3; `UNSOLD` at the end |
| 14a | Fallback writes a **new attempt row** | `winner fallback policy` | `auction_id` is not unique in schema or SQL; the `auction_winners_one_live` partial index is the real guard; `pickCurrentWinner` resolves PAID → newest PENDING_PAYMENT → newest |
| 14b | Lapsed winner cannot resurrect their order | `winner fallback policy` | Expiry cancels the abandoned `PENDING` order, writes `order_status_history`, emits `admin_action` + `payment_expired` events |
| 14c | A lapsed bidder is never re-offered the lot | `winner fallback policy` | Fallback query excludes bidders/bids whose earlier attempts are `EXPIRED`/`CANCELLED`, and never drops below the reserve |
| 14d | Expiry records `WINNER_PAYMENT_EXPIRED` first | `winner fallback policy` | The sweep writes the lapse edge before the fallback edge, so a `PAYMENT_PENDING` auction never jumps straight to `ENDED_AWAITING_PAYMENT` |
| 19a | Ending a sale ends the attempt | `cancellation + moderation audit` | Vendor cancel, admin cancel and dispute→`UNSOLD`/`CANCELLED` close the live attempt and void its `PENDING` order via one shared helper |
| 19b | Unsupported resolutions are refused | `cancellation + moderation audit` | `SOLD` without a `PAID` attempt → `AUCTION_NOT_PAID`; `ENDED_AWAITING_PAYMENT` without a live attempt → `AUCTION_NO_LIVE_WINNER` |
| 20a | A late payment cannot resurrect a dead sale | `financial integrity` | `reconcileAuctionOrderPayment` refuses `SOLD` from a closed state, emits `payment_after_auction_closed`, notifies the buyer about the refund |
| 15 | Webhook retries don't duplicate | `payment idempotency` | `reconcileAuctionOrderPayment` early-returns unless `PAID`; order key derived from winner id |
| 16 | Vendor cannot bid on own listing | `self-bid prevention` | `AUCTION_SELF_BID_FORBIDDEN`; Buy Now equivalent; self-purchase blocked |
| 17 | Unauthorized users cannot modify | `authorization surface` | No status/bid/winner-writing route exists; admin routes role-guarded; vendor ownership re-checked in service |
| 18 | Scheduler recovers from failure | `lifecycle job recovery` | Idempotent close, try/catch per auction, one failure doesn't stop the sweep |
| 19 | Cancellation and moderation are audited | `cancellation + moderation audit` | Reason required, `AuctionEvent` + `AuditLog` written, admin notification on suspicious cancel |
| 20 | Orders reconcile with the ledger | `financial integrity` | No direct `WalletLedger`/`EscrowLedger`/`Wallet.balance` writes; price re-derived from `auction_winners` |
| 21 | Time zones and DST | `server-side time authority` | Same UTC instant survives EU spring-forward and US fall-back; no client timestamps accepted |
| 22 | Concurrency yields one winner | `winner selection` + `one-sale-per-auction guarantees` | Deterministic resolution + unique constraints on winner/order/bid keys |
| — | The winner can actually pay | `financial integrity` (payment block) | Wallet debit only on explicit `/pay`, gateway amount server-computed, one order per win, address required for physical lots |
| — | A double-clicked "Pay" is a replay, not a 500 | `payment idempotency` | Two concurrent `/pay` calls both see `winner.order_id = null`; the loser hits `P2002` on the unique order key, re-reads its own winning attempt and returns the committed order with `createdOrder: false` |
| — | A guessed idempotency key cannot fetch or pay another customer's order | `payment idempotency` | `createOrder` replays only when `order.customer_id` is the caller (`409 IDEMPOTENCY_KEY_CONFLICT` otherwise) on both the first read and the `P2002` recovery; `payOrderWithWallet` re-checks owner, vendor and amount against the order row |
| — | A fallback offer is payable only after consent | `winner fallback policy` | While `fallback_depth > 0` and the live attempt has no `fallback_offered`, `/pay` answers `409 AUCTION_FALLBACK_NOT_ACCEPTED`; the original winner of a clean close is never asked, and `winner.fallback_accepted` (owner-only) survives a reload |
| — | No account id leaves the API | `public auction view`, `catalogue card projection` | `winner.is_mine` replaces `bidder_id`; cards carry no identity at all |
| — | Kill switch stops new activity only | `financial integrity` (kill-switch block) | `enabled: false` blocks bids/Buy Now/creation; close, expiry, pay and reconcile are never gated |

## 3. Scenarios A–F

| Scenario | Coverage | Level |
|---|---|---|
| A — reserve met, winner pays | `reserveMet`, `resolveWinningBid`, `reconcileAuctionOrderPayment` semantics | unit |
| B — no bids | `resolveWinningBid([])`, close outcome `ENDED_NO_BIDS` | unit |
| C — reserve not met | `reserveMet` false → no winner | unit |
| D — tie | permutation test on `resolveWinningBid` | unit |
| E — winner non-payment | fallback depth, self-amount offer, explicit acceptance, `UNSOLD` terminal, attempt-per-winner rows, abandoned-order void, reserve floor | unit |
| F — policy-gated cancellation | cancellation policy matrix + audit assertions | unit |

## 4. What the suite does **not** prove

| Gap | Where it must be closed |
|---|---|
| Real `FOR UPDATE` contention between two connections | Staging load drill (see `05-concurrency-and-bid-integrity.md` §7) |
| RLS policies actually blocking cross-tenant reads | Staging with two tenants |
| Socket delivery to a real browser | Staging / Playwright |
| Gateway webhook end-to-end | Staging with provider sandbox |
| Escrow release and settlement timing | Staging settlement window |
| Notification delivery (email/SMS) | Staging with the queue running |
| Frontend interaction flows | `frontend/e2e` Playwright once selectors are added |
| Migration on a large existing dataset | Staging with a production-shaped dump |

## 5. Verification commands used for this delivery

```bash
npm --prefix backend run db:generate:offline
npm --prefix backend exec tsc -- --noEmit            # exit 0
npm --prefix backend exec eslint src --ext .ts       # clean
npm --prefix backend test -- auction                 # 183/183
npm --prefix backend test                            # 2904 passed, 8 failed (6 pre-existing files)
npm --prefix frontend exec tsc -- --noEmit           # exit 0
npm --prefix frontend run lint                       # clean
npm --prefix frontend run build                      # exit 0, all auction routes emitted
node scripts/docs-reference-check.mjs                # PASS
```

### Pre-existing failures (not caused by this module)

Current result: **2904 passed | 8 failed | 287 skipped**, 6 pre-existing failing files.

All 8 are pre-existing and fail identically on the pre-auction tree (verified by
stashing this work, running the suite and popping the stash):

`b2bHomepage`, `christmasHomepage` (2 tests), `commerceHomepage`,
`enterpriseHomepage`, `partsXviXxiCommerce`, `sourcingHomepage`.

They are homepage visual assertions plus one AI-commerce page wiring assertion —
unrelated to auctions. The baseline also had `designSystemPackage` and
`documentationPortal` failing; both pass now because this work regenerated the
documentation portal and the SDK/docs artifacts.

Do not "fix" the gate by deleting those tests. They need their own piece of work.

## 6. Adding a test

1. If the behaviour is a **decision**, test the pure function. No mocks, no DB.
2. If the behaviour is a **constraint**, assert it in the static schema/migration
   section — a dropped `@unique` must fail the build.
3. If the behaviour is a **transaction**, write the assertion against the source
   structure (lock order, post-commit placement) *and* add a note to §4 so the
   integration test is not forgotten.
4. Never make the suite depend on a live database; it must keep running in CI without
   services.
