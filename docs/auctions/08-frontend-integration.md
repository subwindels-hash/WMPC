# 08 — Frontend integration

## 1. Routes

| Route | Audience | Purpose |
|---|---|---|
| `/auctions` | public | Catalogue with ALL / ACTIVE / ENDING / SCHEDULED filters |
| `/auctions/[id]` | public, richer when signed in | Bid, Buy Now, watch, winner payment, masked history |
| `/dashboard/auctions` | CUSTOMER, VENDOR, DELIVERY, ADMIN, SUPER_ADMIN | "My Bids" with outcome buckets |
| `/vendor/auctions` | VENDOR, SUPER_ADMIN | Create, publish, cancel, inspect bids, winner panel |
| `/dashboard/admin/auctions` | ADMIN, SUPER_ADMIN, CONTROL_ADMIN | Moderation; config form is SUPER_ADMIN only |
| product page | public | `AuctionProductBanner` callout when a lot exists |

Sidebar entries were added for all four roles in
`frontend/src/components/layout/Sidebar.tsx`.

## 2. Shared helpers — `frontend/src/lib/auction.ts`

| Export | Contract |
|---|---|
| `AUCTION_POLL_MS = 10_000` | Fallback refresh interval used by every auction page. |
| `formatCountdown(ms)` | Renders `d h m s` from **server** `time_remaining_ms`. |
| `formatLocalDateTime(iso)` | `toLocaleString()` in the viewer's zone. |
| `firstImage(media)` | Product media → single URL for cards. |
| `isBidAmountPlausible(amount)` | Client-side sanity only (server is authoritative). |
| `statusLabel` / `statusTone` | Single vocabulary for every status badge. |
| `MY_BID_BUCKETS` | Bucket definitions for the customer dashboard. |
| Types | `Auction`, `AuctionBid`, `AuctionWinnerView`, `MyBidRow`. |

Keep display logic here. If two pages need the same string or number format, it goes
in this file rather than being copy-pasted.

## 3. Countdown rules

1. Render from the `time_remaining_ms` returned by the server, not from
   `Date.parse(endsAt) - Date.now()`.
2. Tick locally once per second between polls; re-anchor to the server value on every
   fetch and every socket event.
3. When it reaches zero, show "Closing…" and refetch — the sweep may take a few
   seconds to write the final status.
4. Never let the client compute a bid's validity from its own clock.

```ts
useEffect(() => {
  const id = setInterval(() => setNow((n) => n + 1000), 1000);
  return () => clearInterval(id);
}, []);
const remaining = Math.max(0, serverRemainingMs - (now - fetchedAt));
```

## 4. Bidding

```ts
const res = await api.post(
  `/auctions/${id}/bids`,
  { amount },
  { headers: { 'Idempotency-Key': crypto.randomUUID() } }
);
```

- Generate the key **per submit attempt**, not per page load — a retried network
  request must reuse it, but a deliberate second bid must not.
- On `AUCTION_BID_TOO_LOW` the page refetches immediately before showing the error, so
  the user sees the price that beat them.
- On `AUCTION_CLOSED` / `AUCTION_BID_RATE_LIMITED` show the server message verbatim;
  both are actionable.
- The form is disabled unless status is `ACTIVE` or `ENDING`.

## 4b. Paying after winning

`POST /auctions/:id/pay` both creates the order **and** settles it, so the client must
not create an order anywhere else:

```ts
const { order, paid, payment } = (await api.post(`/auctions/${id}/pay`, {
  paymentMethod,                      // WALLET | PAYSTACK | FLUTTERWAVE | STRIPE
  shippingAddress,                    // required for physical lots
})).data.data;

if (paid) { router.push('/orders'); return; }          // wallet: settled inline
if (payment?.authorizationUrl) { window.location.href = payment.authorizationUrl; }
```

The browser never sends an amount, never calls the gateway directly, and never links
to a generic checkout page: there is no "pay an existing order" screen in WMPC, so an
auction order is paid through this endpoint or by completing the gateway redirect it
returns.

Winner visibility comes from `winner.is_mine` (server-scoped). `winner.bidder_id` does
not exist in the payload, by design.

### 4c. Fallback offers (Scenario E) need an explicit accept

When `winner.is_mine` is true and `fallback_depth > 0`, the lot did **not** come from
this bidder winning the close — the previous winner failed to pay and the seller's
published fallback policy offered the lot down the ladder. The page shows a consent
panel first:

```ts
await api.post(`/auctions/${id}/accept-fallback`, {});   // records agreement only
// then the normal /pay form (and only then) opens
```

The panel says, in the UI text, that nothing is charged automatically and that the
price is **the bidder's own bid**, not the expired winner's higher bid. Acceptance is
idempotent and does not move money; the actual order + payment still go through
`POST /auctions/:id/pay`.

The step is not merely cosmetic: `/pay` returns `409 AUCTION_FALLBACK_NOT_ACCEPTED`
until the offer has been accepted, so the panel is the UI for a server rule. Handle
that code by reopening the consent panel (and refetching) rather than showing a raw
error.

Consent is stored server-side, so the panel must not come back on reload. Seed the
page's `offerAccepted` state from `winner.fallback_accepted` (present only when
`winner.is_mine`) on every fetch, and keep the local flag for the optimistic update
after `POST /accept-fallback`.

## 5. Realtime

```ts
const socket = getSocket();
socket.emit('auction:join', auctionId);
socket.on('auction:bid', refresh);
socket.on('auction:ending', refresh);
socket.on('auction:winner', refresh);
socket.on('auction:buy_now', refresh);
socket.on('auction:cancelled', refresh);
socket.on('auction:payment_confirmed', refresh);
return () => {
  socket.off(/* … */);
  socket.emit('auction:leave', auctionId);
};
```

Events are **hints**. Every handler calls the same `refresh()`, which re-fetches the
authoritative `GET /auctions/:id`. Benefits:

- no divergence between an optimistic local price and the committed one;
- a dropped socket degrades to the 10 s poll instead of a frozen page;
- payload shapes can change without breaking the UI.

The payload contains no bidder identity, so nothing in the UI can leak one by
accident.

## 6. Date handling

`datetime-local` inputs produce a wall-clock string with no zone. Convert exactly once:

```ts
new Date(form.startsAt).toISOString()   // → absolute instant
```

and render back with `toLocaleString()`. Never send `form.startsAt` raw — the server
would interpret it in the server's zone.

## 7. Money

- Display with `formatNaira` from `frontend/src/lib/constants.ts` (2 decimals, thousands
  separators, ₦ prefix).
- Parse user input with `Number()`, reject `NaN`/negative/non-finite before sending;
  the server re-validates regardless.
- Never do arithmetic on formatted strings.

## 8. Error envelope

```ts
const err = e?.response?.data?.error;   // { code, message }
if (err?.code === 'AUCTION_BID_TOO_LOW') { … }
```

`code` drives branching; `message` is shown to the user (it is written to be
human-readable server-side). Do not map codes to new English strings in the client —
that is how messages drift out of sync.

## 9. Accessibility and states

- Every auction page has an explicit empty state, loading state and error state.
- Countdown text carries `aria-live="off"` (it changes every second) but status
  changes (`SOLD`, `CANCELLED`) are announced.
- Bid-history tables use real `<table>` semantics with a caption.
- Colour is never the only signal for status — `statusLabel` text always accompanies
  the tone.

## 10. What the frontend must never do

- Never send a status, a `bidder_id`, a `winner_id` or a final price.
- Never write a bid optimistically as if accepted.
- Never display an unmasked name, email or phone.
- Never assume a `PAID` state from client state — always refetch.
- Never call the gateway directly for an auction; `/auctions/:id/pay` creates the
  order and the normal checkout handles money.
