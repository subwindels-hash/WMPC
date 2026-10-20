# 04 — Auction state machine

`AUCTION_TRANSITIONS` in `backend/src/services/auction.service.ts` is the executable
definition. `auctionTransitionAllowed(from, to)` is the only gate; every write path
calls it and a violation surfaces as `AUCTION_INVALID_TRANSITION` (HTTP 409).

## 1. The graph

```mermaid
stateDiagram-v2
    [*] --> DRAFT : vendor creates
    DRAFT --> SCHEDULED : publish
    SCHEDULED --> ACTIVE : starts_at reached
    SCHEDULED --> DRAFT : unpublish
    ACTIVE --> ENDING : T-10 min (sweep)
    ACTIVE --> CANCELLED : policy-gated cancel
    ACTIVE --> DISPUTED : admin flag
    ENDING --> ENDED_AWAITING_PAYMENT : winner + reserve met
    ENDING --> ENDED_NO_BIDS : no bids
    ENDING --> ENDED_RESERVE_NOT_MET : reserve unmet
    ENDING --> CANCELLED
    ENDING --> DISPUTED
    ENDED_AWAITING_PAYMENT --> PAYMENT_PENDING : winner opened checkout
    ENDED_AWAITING_PAYMENT --> SOLD : verified payment
    ENDED_AWAITING_PAYMENT --> WINNER_PAYMENT_EXPIRED : deadline passed
    PAYMENT_PENDING --> SOLD
    PAYMENT_PENDING --> WINNER_PAYMENT_EXPIRED
    WINNER_PAYMENT_EXPIRED --> ENDED_AWAITING_PAYMENT : fallback offered to next bidder
    WINNER_PAYMENT_EXPIRED --> UNSOLD : no fallback
    SOLD --> DISPUTED : post-sale dispute
    ENDED_NO_BIDS --> SCHEDULED : relist
    ENDED_RESERVE_NOT_MET --> SCHEDULED : relist
    UNSOLD --> SCHEDULED : relist
    DISPUTED --> ENDED_AWAITING_PAYMENT
    DISPUTED --> SOLD
    DISPUTED --> UNSOLD
    DISPUTED --> CANCELLED
    DISPUTED --> WINNER_PAYMENT_EXPIRED
    CANCELLED --> [*]
```

`CANCELLED` is the only terminal state with no outgoing edges. `SOLD` may still move
to `DISPUTED`, which is why `AUCTION_TERMINAL_STATUSES` lists `SOLD` for "no further
automatic transitions" but the graph still allows an explicit dispute.

## 2. Transition table

| From | Allowed to |
|---|---|
| `DRAFT` | `SCHEDULED`, `CANCELLED` |
| `SCHEDULED` | `ACTIVE`, `DRAFT`, `CANCELLED` |
| `ACTIVE` | `ENDING`, `CANCELLED`, `DISPUTED` |
| `ENDING` | `ENDED_AWAITING_PAYMENT`, `ENDED_NO_BIDS`, `ENDED_RESERVE_NOT_MET`, `CANCELLED`, `DISPUTED` |
| `ENDED_AWAITING_PAYMENT` | `PAYMENT_PENDING`, `SOLD`, `WINNER_PAYMENT_EXPIRED`, `DISPUTED`, `CANCELLED` |
| `PAYMENT_PENDING` | `SOLD`, `WINNER_PAYMENT_EXPIRED`, `DISPUTED` |
| `SOLD` | `DISPUTED` |
| `ENDED_NO_BIDS` | `SCHEDULED` |
| `ENDED_RESERVE_NOT_MET` | `SCHEDULED` |
| `WINNER_PAYMENT_EXPIRED` | `ENDED_AWAITING_PAYMENT`, `UNSOLD`, `DISPUTED` |
| `UNSOLD` | `SCHEDULED` |
| `CANCELLED` | — |
| `DISPUTED` | `ENDED_AWAITING_PAYMENT`, `SOLD`, `UNSOLD`, `CANCELLED`, `WINNER_PAYMENT_EXPIRED` |

### Deliberate omissions

| Not allowed | Why |
|---|---|
| `ACTIVE → SOLD` | Money must arrive first. `SOLD` is only reachable through `reconcileAuctionOrderPayment` on a verified `PAID` order. |
| `ACTIVE → ENDED_*` | The close has to happen through `closeAuction`, which needs to see the final bid set. |
| `CANCELLED → *` | Cancellation is final; a new auction on the same product is a new row. |
| `SOLD → SOLD` | Idempotent close returns the recorded outcome instead of re-transitioning. |
| Anything `→ DRAFT` except from `SCHEDULED` | A draft has never been public; un-publishing an `ACTIVE` auction would strand bidders. |

## 3. Which actor can request which transition

| Actor | Requests | Enforced in |
|---|---|---|
| Vendor (owner) | `DRAFT → SCHEDULED` via `publish` | `publishAuction` re-reads `vendor_id`, re-validates product/stock/config/cap and honours the kill switch |
| Vendor | `cancel` while `DRAFT`/`SCHEDULED`/`ACTIVE`/… | `cancelAuction` + published `rules.cancellation_policy`; also closes any live winner attempt and voids its unpaid order |
| Winner | `ENDED_AWAITING_PAYMENT → PAYMENT_PENDING/SOLD` via `pay` | `finalizeWinnerPurchase` checks `bidder_id` |
| Next bidder | `WINNER_PAYMENT_EXPIRED → ENDED_AWAITING_PAYMENT` when the sweep creates the fallback attempt; `accept-fallback` records consent and does **not** move the auction | `acceptFallbackOffer` checks the offer target; paying still goes through `finalizeWinnerPurchase` |
| Scheduler | `SCHEDULED → ACTIVE`, `ACTIVE → ENDING`, close, expiry | `auctionLifecycle.job.ts` |
| Payment callback | `→ SOLD` | `reconcileAuctionOrderPayment` from the wallet/gateway settle path only; refuses the edge when the sale is already dead and raises `payment_after_auction_closed` for refund |
| ADMIN / SUPER_ADMIN | `cancel`, `dispute`, `resolve` | `adminCancelAuction`, `adminFlagDispute`, `adminResolveDispute` + audit row; `SOLD` requires a `PAID` attempt, `ENDED_AWAITING_PAYMENT` requires a live one |

The vendor cannot force a close, cannot award a winner, and cannot reopen a
`SOLD` auction. The customer cannot move any auction status at all.

## 4. Cancellation policy gate (Scenario F)

`cancelAuction` reads `auction.rules.cancellation_policy`, upper-cases it and matches:

| Policy value | Meaning | Cancel with bids? |
|---|---|---|
| *(absent)* / `NO_BIDS` | Vendor may cancel only before any valid bid | blocked after the first bid (`AUCTION_CANCEL_POLICY_BLOCKED`) |
| `ALLOWED` / `ANYTIME` | Vendor may cancel at any time before close | allowed, with reason |
| `BEFORE_WINNER` | Allowed until a winner exists | allowed while `ACTIVE`/`ENDING` |

Any cancellation after bids exist:

1. writes an `AuctionEvent('cancelled')` with the vendor's reason,
2. writes an `AuditLog` row,
3. notifies every bidder,
4. raises an admin notification via `notifyAdminsOfSuspiciousCancellation` when bids
   existed — the pattern "vendor cancels to avoid an unwanted winner" is visible to
   staff, though not automatically punished.

Admin cancellation (`adminCancelAuction`) bypasses the vendor policy but always
requires a reason and always writes the audit row.

## 5. Dispute resolution is the only way to change a winner

There is no endpoint that accepts a `winner_id`. `adminResolveDispute` accepts only:

```
{ status: 'SOLD' | 'UNSOLD' | 'CANCELLED' | 'ENDED_AWAITING_PAYMENT', note: string }
```

So an admin can decide *the outcome class*, never *who won*. If the evidence in a
genuine dispute requires a different winner (for example a confirmed fraudulent
winning bid), the procedure is:

1. `dispute` the auction (freezes automatic transitions),
2. cancel or void the offending bid through the audited fraud workflow
   (`FraudAlert` + `AuditLog`),
3. let the auction re-resolve through the normal `closeAuction` path from the
   original bid set,
4. `resolve` with a note citing the case reference.

Step 2 is intentionally not a one-click admin action.

## 6. Status semantics for the UI

`frontend/src/lib/auction.ts` maps every status to a label and tone. Two rules the UI
inherits:

- `ENDING` is a *display* state (last 10 minutes) and does not change bidding rules.
- Only `ACTIVE` and `ENDING` accept bids. `SCHEDULED` shows a start countdown, and
  every `ENDED_*`, `SOLD`, `UNSOLD`, `CANCELLED`, `DISPUTED`, `PAYMENT_PENDING` state
  disables the bid form.

## 7. The expiry sweep writes two edges, in order

`expireWinnerPayment` runs as one transaction and always records the lapse before it
records the outcome:

```
<ENDED_AWAITING_PAYMENT | PAYMENT_PENDING>  --(deadline passed)-->  WINNER_PAYMENT_EXPIRED
WINNER_PAYMENT_EXPIRED  --(a fallback bidder was found)-->  ENDED_AWAITING_PAYMENT
WINNER_PAYMENT_EXPIRED  --(no eligible fallback)-------->  UNSOLD
```

The intermediate step is not cosmetic. An auction whose winner opened a gateway
checkout is in `PAYMENT_PENDING`, and `PAYMENT_PENDING → ENDED_AWAITING_PAYMENT` is
deliberately **not** a legal edge — a failed payment attempt must be recorded as a
failure before the lot can be re-offered. Writing the direct edge would have let the
code quietly violate the graph it publishes. The first update is guarded by
`auctionTransitionAllowed`, so an unexpected source state fails the sweep (and is
logged as `lifecycle_failed`) instead of corrupting history.
