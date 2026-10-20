# 10 — Operations runbook, rollout and limits

## 1. Deploy order

1. **Backup** the database (standard WMPC pre-deploy snapshot).
2. **Migrate** (staging → production):
   ```bash
   npx --prefix backend prisma migrate deploy
   ```
   Additive only: 5 tables, 4 enums, 3 columns, 3 enum values, RLS policies, grants.
   No data backfill, no downtime required.
3. **Regenerate the Prisma client** in the deploy image (`prisma generate`).
4. **Restart web + worker.** The lifecycle sweep registers with `startWorkers()`.
   A dedicated worker needs `PROCESS_ROLE=worker` or `all`.
5. **Smoke test** (§3).
6. **Open to vendors** only after the config review in §2.

## 2. Configuration review before launch

All values live in `backend/src/services/auctionConfig.service.ts` and are editable
from `/dashboard/admin/auctions` by a SUPER_ADMIN.

| Key | Default | Review because |
|---|---|---|
| `enabled` | `true` | Platform kill switch; disabling stops new activity (create **and** publish, bids, Buy Now) without touching existing rows. Closing, payment expiry, reconciliation and refunds keep running. |
| `enabled_categories` / `disabled_categories` | `[]` | Restrict auctions to categories that can be verified/shipped. |
| `min_duration_minutes` / `max_duration_minutes` | 5 / 10080 | 7 days max; shorter caps reduce stale listings. |
| `min_bid_increment` / `max_bid_increment` | 100 / 1 000 000 | Increment bounds per auction are validated against these. |
| `min_start_price` / `max_start_price` | 100 / 100 000 000 | Sanity bounds. |
| `reserve_price_allowed` / `buy_now_allowed` | `true` / `true` | Turn off reserve entirely if the business does not want hidden floors. |
| `anti_sniping` | 2 min window / 2 min extension / 12 max | Extension cascade bounded at 24 extra minutes. |
| `payment_deadline_minutes` | 1440 (24 h) | Below 60 produces many expiries in practice. |
| `bidder_verification_required` | `false` | Turn on if unverified bidders cause no-shows. |
| `max_active_auctions_per_vendor` | 20 | Protects the sweep and moderator capacity. |
| `fallback_to_next_bidder` / `max_fallback_depth` | `true` / 3 | Set `false` if the business prefers `UNSOLD` straight away. |
| `rate_limits` | 5/min, 30/hour | Raise for legitimate high-frequency bidders only with evidence. |
| `high_value_bid_amount` / `new_account_age_hours` | 5 000 000 / 72 | Fraud-signal thresholds; tune from alert volume. |

Every change is audited (`AUCTION_CONFIG_UPDATED`) with a before/after diff.

### 2.1 A corrupt config fails closed

`getAuctionConfig` validates whatever is stored in `PlatformSetting`
(`key = 'auction_config'`). If the row is not an object, or any field has the wrong type
(for example `"enabled": "false"` as a **string**, which is truthy), the module runs on
defaults with **`enabled: false`** and logs
`[auctionConfig] stored config rejected — failing closed`. That is deliberate: silently
restoring `enabled: true` would re-open a module an operator had closed.

Fix it by saving a valid configuration from `/dashboard/admin/auctions` (which validates
and rewrites the whole object), not by hand-editing the row.

## 3. Smoke test

```bash
API=https://api.example.com/api/v1

curl -s "$API/auctions?limit=1"                        # 200 + envelope
curl -s "$API/auctions/1"                              # 404 for a fresh install is fine

# signed in as SUPER_ADMIN
curl -s "$API/admin/auctions/config" -H "Authorization: Bearer $TOKEN"
```

Then the functional pass (staging only):

1. Vendor creates an auction starting in 2 minutes, ending in 12, with a ₦1,000 start
   and ₦100 increment.
2. Second account bids ₦1,000 → accepted; third account bids ₦1,050 → rejected
   (`AUCTION_BID_TOO_LOW`, minimum is ₦1,100).
3. Third account bids ₦1,100 → accepted; second account is notified as outbid.
4. Bid again at T-90 s → `ends_at` moves +2 min, `extension_count = 1`.
5. Let it close → auction `ENDED_AWAITING_PAYMENT`, winner order created on `/pay`.
6. Pay via wallet → auction becomes `SOLD`, winner `PAID`.
7. Do **not** pay on a second auction → after the deadline it becomes
   `WINNER_PAYMENT_EXPIRED`, then the next bidder gets a fallback offer.

## 4. The sweep

`backend/src/jobs/auctionLifecycle.job.ts` runs every `TICK_INTERVAL_MS` and performs:

| Phase | Action |
|---|---|
| Activate | `SCHEDULED` with `starts_at <= now` → `ACTIVE` |
| Ending | `ACTIVE` with `ends_at - now <= 10 min` → `ENDING` |
| Close | `ACTIVE`/`ENDING` with `ends_at <= now` → `closeAuction` |
| Expire | `ENDED_AWAITING_PAYMENT`/`PAYMENT_PENDING` past deadline → `expireWinnerPayment` |

Properties:

- **Idempotent**: each step re-checks state inside its own `FOR UPDATE` transaction.
- **Fault-isolated**: a failure on one auction is logged and skipped; the rest of the
  batch proceeds.
- **Self-healing**: a worker restart simply picks up the backlog on the next tick —
  no in-memory state is required.
- **Bounded**: each phase reads at most `AUCTION_LIFECYCLE_BATCH_LIMIT` (200) rows,
  oldest deadline first. A long outage (worker down for hours) therefore drains over
  successive ticks instead of loading the whole backlog into one pass — important
  because the overlap guard refuses to start a second tick while one is running.

Manual trigger (also useful in staging):

```bash
curl -s -X POST "$API/admin/auctions/lifecycle/run" -H "Authorization: Bearer $ADMIN_TOKEN"
```

Response: `{ "activated": n, "ending": n, "closed": n, "expired": n, "errors": n }`.

## 5. Monitoring

| Signal | Healthy | Alert |
|---|---|---|
| Auctions stuck in `ACTIVE` past `ends_at` > 5 min | 0 | Page — sweep is down |
| `SOLD` auctions without a `PAID` order | 0 | **Page immediately** — financial integrity |
| Winners past deadline with no order | small, draining | Warn — sweep lag |
| `AUCTION_BID_RATE_LIMITED` 429s | low | Warn — possible attack or bad UX |
| `AUCTION_BID_REPLAY` volume | low | Warn — client not generating keys per submit |
| `AUCTION_INVALID_TRANSITION` 409s | 0 from the UI | Warn — a client is trying to force state |
| `AuctionEvent` write failures | 0 | Page — audit trail is broken |
| Fraud alerts by type | baseline | Warn on a spike |
| Sweep tick duration | < 2 s | Warn — batch size or lock contention |
| `extension_count = max_extensions` auctions | rare | Info — review for sniping |

Useful queries:

```sql
-- stuck closes
SELECT id, status, ends_at FROM auctions
WHERE status IN ('ACTIVE','ENDING') AND ends_at < now() - interval '5 minutes';

-- integrity breach (SOLD must have exactly one PAID attempt behind it)
SELECT a.id FROM auctions a
JOIN auction_winners w ON w.auction_id = a.id AND w.status = 'PAID'
LEFT JOIN orders o ON o.id = w.order_id
WHERE a.status = 'SOLD' AND (o.id IS NULL OR o.payment_status <> 'PAID');

-- fallback chain in flight (one live attempt max, enforced by the partial index)
SELECT a.id, a.status, a.fallback_depth, count(w.id) AS attempts
FROM auctions a LEFT JOIN auction_winners w ON w.auction_id = a.id
WHERE a.status IN ('ENDED_AWAITING_PAYMENT','PAYMENT_PENDING')
GROUP BY 1,2,3;

-- sweep backlog
SELECT count(*) FROM auctions
WHERE status = 'SCHEDULED' AND starts_at < now() - interval '2 minutes';
```

## 6. Incident procedures

### "An auction closed but no order was created"

Normal. Closing creates a `PENDING_PAYMENT` winner; the order exists only after the
winner presses **Pay**. Check `auction_winners.status` and `payment_deadline`. If the
deadline passed, let the sweep expire it — do not create an order manually.

### "The winner says they paid but the auction is not SOLD"

Check the **order** first: `orders.payment_status`. If `PAID` but the auction is not
`SOLD`, the reconciliation hook did not run — verify the gateway callback reached the
settle path, then call the reconcile function for that order. Do not hand-edit the
auction status.

### "A vendor wants their auction cancelled after bids"

Vendor self-service works only if `rules.cancellation_policy` allows it. Otherwise:
confirm with the vendor, use `POST /admin/auctions/:id/cancel` with a reason, then
notify bidders. If the vendor is cancelling repeatedly, raise it to vendor management
and inspect `AUCTION_SUSPICIOUS_CANCEL` alerts.

### "Two winners appear for one auction"

Two **live** winners are structurally impossible — the partial unique index
`auction_winners_one_live` covers `status IN ('PENDING_PAYMENT','PAID')`. Two rows
with the *same* `auction_id` are normal and expected: `auction_winners` holds one row
per **attempt**, so a Scenario E fallback leaves the previous bidder's `EXPIRED` row
in place as history. Confirm:

```sql
SELECT id, bidder_id, status, winning_bid_id, payment_deadline, order_id
FROM auction_winners WHERE auction_id = $1 ORDER BY id;
```

Exactly one row must be `PENDING_PAYMENT` or `PAID`. If two are, treat it as a P1
financial incident: freeze the auction, do **not** delete either row (the audit trail
is the evidence), and escalate.

### "The previous winner paid the order after their win expired"

The sweep cancels the abandoned `PENDING` order and writes
`order_status_history` with the note *"Auction winner did not pay before the deadline
— order voided"*. If a payment still lands on a `CANCELLED` order, that is a gateway
problem: keep the money where it is, refund through the existing refund flow, and
raise a `PAYMENT_AFTER_AUCTION_EXPIRY` incident. Never reactivate the voided order.

### "A payment landed on an auction that was already cancelled/unsold"

`auction_events.event_type = 'payment_after_auction_closed'` with
`metadata.reason = 'refund required'`. This happens when a gateway webhook settles an
order after the vendor or an admin ended the sale, or after the sweep voided an unpaid
order. The auction is deliberately **not** moved to `SOLD` and the attempt is **not**
marked `PAID` — the money is real but the sale is not.

1. Confirm the order is `PAID`: `SELECT id, status, total_amount FROM orders WHERE id = <orderId>;`
2. Refund through the existing refund path (never by editing the order row).
3. Leave the auction status alone; the sale stays cancelled/unsold.
4. Check the gateway callback delay — repeated occurrences mean the webhook is
   arriving long after checkout, which is worth raising with the payments team.

### "Bids are being rejected as too low when the user sees a lower price"

The viewer's page is stale. The client refetches on `AUCTION_BID_TOO_LOW`; if it
persists, check that `auction:bid` broadcasts are reaching the client and that the
10 s poll is running.

### Rolling back the feature

1. `PATCH /admin/auctions/config { "enabled": false }` — stops new auctions, bids and
   Buy Now purchases immediately without touching existing rows. Closing, winner
   payment and refunds keep working.
2. Cancel or resolve live auctions through the admin screen.
3. Remove the Sidebar entries / routes from the frontend release if the UI must go.
4. Only then run `backend/scripts/auction-rollback.sql` (destructive; archive
   `auction_*` first).

## 7. Remaining limitations (do not over-promise)

1. **Not staging-certified.** Verification to date is unit/contract tests,
   typecheck, lint and a production build. No auction has run against a live
   PostgreSQL + Redis + gateway stack. Concurrency is proven by design and by pure
   functions, not by a multi-connection race drill.
2. **Row-lock contention is untested under load.** The `FOR UPDATE` design is correct;
   its behaviour under 100 concurrent bidders on one lot, and its interaction with
   connection-pool limits, needs the staging drill in
   `05-concurrency-and-bid-integrity.md` §7.
3. **No bid deposits or card authorisations.** Bidding moves no money, by design, so a
   non-paying winner costs the vendor time. Mitigation is the deadline + fallback
   chain, not a financial guarantee.
4. **Single-unit lots are the well-tested path.** `quantity > 1` works in data and
   pricing but the UI presents one lot and there is no per-unit ladder.
5. **Buy Now buys the whole lot** — no partial quantity.
6. **Reserve amount is hidden until close.** Bidders see met/not-met only. Intentional,
   but it means they cannot judge distance from the reserve.
7. **Fraud detection is rule-based, not predictive.** No ML scoring; every flag is
   human-reviewed, and shared IPs are never treated as proof.
8. **Notification delivery inherits platform behaviour.** Without Redis, in-app rows
   are still written but queued channels degrade.
9. **No one-click relist** for `UNSOLD` / `ENDED_NO_BIDS`; the vendor edits and
   republishes, which is allowed by the state machine.
10. **Auction media is product media.** There is no auction-only gallery.
11. **No buyer premium or auction fee.** Platform commission flows through the normal
    order rules.
12. **The repository's backend suite is not green at baseline.** Current full-suite
    result is 2887 passed / 8 failed / 287 skipped across 6 pre-existing failing files
    (homepage visual assertions and one AI-commerce page wiring assertion), all
    unrelated to auctions and failing identically on the pre-auction tree. The release
    gate will stay red until those are fixed separately.
13. **Playwright coverage for the auction pages is not written.** The pages build and
    typecheck; their interaction flows are unverified in a browser.
