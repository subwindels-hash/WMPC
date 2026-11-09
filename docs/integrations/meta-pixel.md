# Meta Pixel integration (Phase 1)

WMPC can report four conversions to Meta through the Meta Pixel. An admin
controls it; it is **off by default** and nothing is loaded or sent until it is
switched on with a valid Pixel ID.

| WMPC event | Meta standard event | Reported when the server has stored… |
| --- | --- | --- |
| Sign Up | `CompleteRegistration` | a new, active customer, vendor or delivery-partner account |
| Lead | `Lead` | a sourcing request (RFQ) from the signed-in account |
| Purchase | `Purchase` (with `value` and `currency`) | an order the payment layer has marked paid |
| Booking | `Schedule` | a confirmed appointment |

These four are the complete list. Page views, logins, contact forms, product
and service views, add to cart, checkout start, subscriptions and app downloads
are **not** sent, and cannot be switched on from the admin screen or the API.

## For admins

1. Go to **Dashboard → Admin → Settings → Meta Pixel**.
2. Paste the numeric Pixel ID from Meta Events Manager (10–20 digits).
3. Switch on **Enable Meta Pixel** and the events you want, then save.

The status line shows whether the Pixel is live. It is live only when the master
switch is on, the ID is valid and at least one event is on.

Things to know before switching it on:

- **Visitors are asked first.** Meta's script loads only after a visitor chooses
  "Allow" in the prompt. A visitor can change the choice on the Privacy page; a
  signed-in customer can also withdraw the `marketing` consent in the Consent
  Center, which stops reporting for that account on every device.
- **Only new activity is reported.** A conversion counts only if it happened
  after its event was switched on, and within the last 72 hours. Switching the
  Pixel on does not replay history. Changing the Pixel ID, or switching the Pixel
  or an event off and on again, restarts that clock.
- **No PageView is sent**, so Meta Events Manager may show a "no PageView"
  diagnostic and the Pixel Helper will only light up on a conversion.
- **Every change is audit-logged** (`meta_pixel_settings_update`) with the
  previous and new values, like other platform settings.
- The Privacy page gains an "Advertising measurement" section. Have the wording
  reviewed before the Pixel is enabled in production.

## How it works

No sign-up, sourcing-request, checkout, payment or booking code calls the Pixel.
Instead the signed-in browser asks the server which of its own conversions it
may report, and the server answers from the stored records:

```
browser                                   server
  │  GET  /api/v1/analytics/meta-pixel/config   (public, cached 30 s)
  │  ── visitor chooses "Allow" → fbevents.js loads ──
  │  POST /api/v1/analytics/meta-pixel/conversions/claim   { pixelId }
  │                                         ├─ Pixel enabled and same ID?
  │                                         ├─ valid `marketing` consent?
  │                                         ├─ per-user lock
  │                                         ├─ read account / RFQs / paid orders / appointments
  │                                         ├─ drop anything already released
  │                                         └─ record the release, return the rest
  │  fbq('trackSingle', pixelId, <event>, <params>, { eventID })
```

### Purchases are verified on the server

A Purchase is released only for an order whose status is one of PAID,
PROCESSING, SHIPPED, OUT_FOR_DELIVERY, DELIVERED or COMPLETED **and** that has a
recorded payment time **and** is not a demo order. Orders are PENDING until the
payment layer verifies a gateway callback, wallet debit or equivalent, so an
unpaid, failed, cancelled or abandoned checkout never produces a Purchase. The
browser cannot assert a purchase: the claim request carries no event data.

### Duplicate prevention

- **One conversion per record.** The event ID is derived from the record
  (`wmpc.<event>.<hash>`), so one order is one Purchase however many payment
  attempts, gateway retries or webhook replays it took — none of those creates a
  second order.
- **Released once, ever.** Each release is written to the audit log
  (`meta_pixel_conversion_released`) in the same transaction that hands the event
  to the browser, under a per-user advisory lock. A refresh, a second tab or a
  second device gets nothing for a conversion that was already released.
- **The browser refuses repeats too.** The dispatcher remembers the event IDs it
  has sent and passes the ID to Meta as `eventID`.

Release is at-most-once by design: if the response is lost after the release is
recorded, that conversion is not reported. Under-reporting was preferred to
double-counting revenue.

### Failure isolation

Tracking is isolated from the flows it measures. The browser module uses its own
`fetch` (never the shared API client, so a failed tracking call cannot trigger a
token refresh or a redirect to sign-in), swallows every error, and is not
imported by sign-up, enquiry, checkout or booking code. If Meta's script is
blocked, nothing is claimed and nothing breaks.

### Privacy

- Nothing is released without consent: this device's "Allow" **and** a valid
  `marketing` consent record for the account.
- A released event carries an opaque event ID and, for a purchase, the order
  value and currency. No name, email, phone number, address, password, PIN,
  payment detail or internal ID is sent.
- Automatic advanced matching, Meta's automatic event detection and automatic
  page-view tracking are switched off.
- Meta's script itself sends what any third-party script can see: the page
  address, referrer, its own cookies, IP address and user agent.

## API

| Method and path | Access | Purpose |
| --- | --- | --- |
| `GET /api/v1/admin/meta-pixel` | ADMIN, SUPER_ADMIN | Read the settings and live status |
| `PUT /api/v1/admin/meta-pixel` | ADMIN, SUPER_ADMIN | Update `{ enabled, pixelId, events }` (strict: unknown keys are rejected) |
| `GET /api/v1/analytics/meta-pixel/config` | Public | `{ enabled: false }` or `{ enabled: true, pixelId, events }` |
| `POST /api/v1/analytics/meta-pixel/conversions/claim` | Signed-in user | Release this account's unreported conversions |

The setting is stored as the platform setting `meta_pixel`. The generic
`PUT /api/v1/admin/settings/:key` route refuses that key
(`400 RESERVED_SETTING_KEY`) so the validation above cannot be bypassed.

## Code map

- Server: `backend/src/services/metaPixel.service.ts`, with handlers in
  `backend/src/controllers/admin.controller.ts` and
  `backend/src/controllers/analytics.controller.ts`.
- Browser: `frontend/src/lib/metaPixel/pixel.ts` (loader and the single
  dispatcher), `frontend/src/lib/metaPixel/sync.ts` (configuration and claim),
  `frontend/src/lib/metaPixel/consent.ts`, `frontend/src/lib/metaPixel/events.ts`.
- UI: `frontend/src/components/marketing/MetaPixel.tsx` (mounted once in
  `frontend/src/app/Providers.tsx`),
  `frontend/src/components/marketing/MarketingMeasurementPreference.tsx`,
  `frontend/src/components/admin/MetaPixelSettingsCard.tsx`.
- Tests: `backend/tests/metaPixel.service.test.ts`,
  `backend/tests/metaPixel.http.test.ts`, `frontend/tests/lib/metaPixel.test.ts`,
  `frontend/tests/components/MetaPixel.test.tsx`,
  `frontend/tests/components/MetaPixelSettingsCard.test.tsx`.

## Known limits

- Only signed-in activity is reported. Flight bookings are not included.
- Accounts created by an admin (staff roles) are not sign-ups.
- The mobile app is not instrumented.
- A request releases at most 20 conversions, oldest first; the rest follow on
  the next requests. For each record type the server looks at the account's 200
  most recent records inside the 72-hour window.
- If the site sets a Content-Security-Policy at the edge, it must allow
  `https://connect.facebook.net` (script) and `https://www.facebook.com`
  (image and connect).
- Phase 2 (not built): the server-side Conversions API, which would remove the
  dependence on the browser, and a dedicated release ledger table.
