# 07 — Fraud and safety controls

## 1. Design stance

Signals, not verdicts. The module records risk evidence and routes it to the existing
human review queue. It never cancels an auction, bans an account or voids a bid on a
score alone.

That stance is a direct requirement: *do not automatically assume multiple accounts on
one network are fraudulent — use risk signals proportionately and provide a review
path.*

## 2. Controls by attack

| Attack | Control | Automatic action |
|---|---|---|
| Vendor bids on their own lot to inflate price | `evaluateBidEligibility` hard block (`AUCTION_SELF_BID_FORBIDDEN`), same check in `buyNow` (`AUCTION_SELF_PURCHASE_FORBIDDEN`) | Reject the request |
| Vendor's staff / household account bids | `VENDOR_NETWORK_BID` signal (severity 80) via shared IP or address match with the vendor profile | `AUCTION_SHILL_BIDDING` alert; bid still accepted, review required |
| Burner accounts push the price up | `NEW_ACCOUNT_HIGH_BID` (account age < `new_account_age_hours`, default 72 h, and amount ≥ `high_value_bid_amount`, default ₦5,000,000) | Alert; bid accepted |
| Unverified account bids | `bidder_verification_required` config (default **off**) | When on: reject with `AUCTION_BIDDER_UNVERIFIED` |
| Scripted bid spam | Per-user `bids_per_minute_per_user` (5) and `bids_per_hour_per_user` (30) inside the transaction, plus a route limiter (20/min per IP+user) | Reject with `AUCTION_BID_RATE_LIMITED` |
| Duplicate / replayed request | `idempotency_key` UNIQUE + same-amount-within-60 s duplicate guard | Return the original bid / reject as replay |
| Last-second sniping | `LAST_SECOND_BURST` signal (multiple bids inside the sniping window) + anti-sniping extension | Alert; deadline extended |
| Winner refuses to pay | Deadline + expiry + fallback chain + `flagRepeatNonPayingBidder` at 2+ expired wins (called from `expireWinnerPayment`'s post-commit hook) | Auction re-offered / `UNSOLD`; repeat offenders flagged for review |
| Vendor cancels to dodge a winner | Policy gate + audit row + `notifyAdminsOfSuspiciousCancellation` when bids existed | Admin notification |
| Shared IP / café / corporate NAT | Recorded as a **signal only** | No action; review path |

## 3. Where the signals live

`evaluateBidFraudSignals(input)` is pure and returns
`{ score, signals: [{ code, severity, detail }] }`. The result is written to:

- `auction_bids.metadata.risk_signals` (permanent, on the bid itself), and
- `FraudAlert` rows via `createAuctionFraudAlert` for anything at or above the alert
  threshold, tagged with the new `FraudAlertType` values.

Because the evidence is attached to the bid row, an investigator can reconstruct
exactly what the system saw at the moment of acceptance — not a recomputation against
today's data.

## 4. Alert types and routing

New `FraudAlertType` values:

| Type | Raised when | Default reviewer |
|---|---|---|
| `AUCTION_SHILL_BIDDING` | Vendor-network bid signal | Trust & safety |
| `AUCTION_BID_SPAM` | Rate-limit or burst signal | Trust & safety |
| `AUCTION_NON_PAYMENT` | 2+ expired wins for one bidder | Trust & safety |
| `AUCTION_SUSPICIOUS_CANCEL` | Vendor cancels with active bids | Admin queue |

They appear in the existing fraud review screens — no new console. Each alert carries
the auction id, bid id (if any), bidder id (staff-only) and the signal payload.

## 5. Thresholds you can tune

All in `backend/src/services/auctionConfig.service.ts` and, at runtime, from
`/dashboard/admin/auctions` (SUPER_ADMIN only):

```ts
rate_limits: { bids_per_minute_per_user: 5, bids_per_hour_per_user: 30 }
high_value_bid_amount: 5_000_000
new_account_age_hours: 72
bidder_verification_required: false
max_active_auctions_per_vendor: 20
fallback_to_next_bidder: true
max_fallback_depth: 3
```

Config changes are audited (`AUCTION_CONFIG_UPDATED`) with the operator's reason, the
patch and the admin ip; the patch is whitelisted so unknown keys never enter the stored
config.
`enabled_categories` / `disabled_categories` gate *which* categories may run auctions
at all, and `enabled: false` is the platform-wide kill switch.

## 6. Privacy rules that are non-negotiable

| Data | Public bid history | Vendor bid history | Admin | Realtime payload |
|---|---|---|---|---|
| Display name | masked (`A*** B***`) | masked | full | masked |
| Email | never | never | role-gated elsewhere | never |
| Phone | never | never | role-gated elsewhere | never |
| User id | never | never | yes | never |
| Amount | yes | yes | yes | yes |
| Bank details | never | never | never in auction payloads | never |

`maskDisplayName` / `maskUsername` are the only formatters allowed on bidder identity
in auction responses. Socket broadcasts are built from the same masked view, so a
subscriber to `auction:<id>` cannot extract identity by listening to raw events.

## 7. Rate-limit failure behaviour

When a bidder hits a limit the response is a 429 with `AUCTION_BID_RATE_LIMITED` and a
human message including the retry window. The UI shows it as a toast and the server
re-syncs the auction view so the user sees the current price. Rejections do not
count as bids and do not appear in bid history.

## 8. Incident playbook

**Suspected shill bidding**

1. Open the auction in `/dashboard/admin/auctions`, note status.
2. Pull the bid rows and their `metadata.risk_signals`.
3. Cross-reference accounts — but treat a shared IP as *evidence to weigh*, not proof.
4. If confirmed: flag the auction `DISPUTED` (freezes automatic transitions), file the
   `FraudAlert`, then `resolve` with the case reference.
5. Never delete bids. Bid history is immutable; the resolution note is the record of
   the decision.

**Suspected compromised account bidding**

1. Lock the account via the existing admin flow.
2. Dispute the affected auctions so they cannot auto-close.
3. Cancel the compromised bids through the fraud workflow, then let the auctions
   re-resolve from the remaining valid bids.

**Vendor cancelling every auction with bids**

1. Check `AUCTION_SUSPICIOUS_CANCEL` alerts.
2. Repeat behaviour is a policy matter, not a technical one — escalate to vendor
   management. The platform does not auto-suspend vendors from auction signals.
