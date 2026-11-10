# Meta Pixel integration (Phase 1)

WMPC can report four conversions to Meta through the Meta Pixel. An admin
controls it; it is **off by default** and nothing is loaded or sent until it is
switched on with a valid Pixel ID.

| WMPC event | Meta standard event | Reported when the server has stored… |
| --- | --- | --- |
| Sign Up | `CompleteRegistration` | a new, active customer, vendor or delivery-partner account. **Currently never reported:** see "Sign Up is not reported" below |
| Lead | `Lead` | a sourcing request (RFQ) from the signed-in account |
| Purchase | `Purchase` (with `value` and `currency`) | an order that is paid and has not been cancelled or refunded |
| Booking | `Schedule` | a confirmed appointment |

A conversion is reported only if it happened **after the person allowed it**.
Nothing from before that moment is ever reported, and no setting changes this.

These four are the complete list. Page views, logins, contact forms, product
and service views, add to cart, checkout start, subscriptions and app downloads
are **not** sent, and cannot be switched on from the admin screen or the API.

Related documents:

- [Verification report](meta-pixel-verification.md) — what was tested, how, and the results.
- [Security and privacy review](meta-pixel-security-privacy-review.md) — data flows, abuse cases, limits, and the decisions that need a named owner.
- [Meta Events Manager runbook](meta-pixel-events-manager-runbook.md) — the one check that cannot be done without a real Pixel, and the evidence to keep.
- [Baseline failures](meta-pixel-baseline-failures.md) — tests and checks that already fail on `main` and are not caused by this change.

## For admins

1. Go to **Dashboard → Admin → Settings → Meta Pixel**.
2. Paste the numeric Pixel ID from Meta Events Manager (10–20 digits).
3. Switch on **Enable Meta Pixel** and the events you want, then save.

The status line shows whether the Pixel is live. It is live only when the master
switch is on, the ID is valid and at least one event is on.

Things to know before switching it on:

- **People are asked first, on every device and for every account.** Meta's
  script loads only after the person using the browser chooses "Allow". A
  different account on the same browser is asked again, and the same account on
  another device is asked again.
- **Only what happens after consent is reported.** A conversion counts only if
  it happened after the customer allowed marketing measurement, and after its
  event was switched on. There is no backfill and no look-back, and the admin
  screen and the API have no setting for one. See "Consent is prospective
  only" below.
- **Switching the Pixel on does not replay history.** Changing the Pixel ID, or
  switching the Pixel or an event off and on again, restarts the clock for that
  event.
- **The Sign Up switch has no effect at present.** The admin screen says so
  next to the switch. See "Sign Up is not reported" below.
- **No PageView is sent**, so Meta Events Manager may show a "no PageView"
  diagnostic and the Pixel Helper will only light up on a conversion.
- **Every change is audit-logged** (`meta_pixel_settings_update`) with the
  previous and new values, like other platform settings.
- **Before production:** run the [Events Manager runbook](meta-pixel-events-manager-runbook.md)
  with the real Pixel, and have the consent wording on the prompt and on the
  Privacy page approved (see "Decisions that need an owner" in the
  [security and privacy review](meta-pixel-security-privacy-review.md)).

## Consent

Nothing is loaded from Meta and nothing is reported without consent. Consent has
two parts, and a conversion is released only when both are present.

1. **This device, this person.** The answer to the prompt is stored in the
   browser per person: one record for visitors who are not signed in and one per
   account. A "yes" is personal — it is never passed on to another account or to
   a signed-out visitor on the same browser. A "no" also becomes the browser's
   default, so the next person is not asked again until they choose otherwise.
   Each record keeps the time and the version of the consent notice.
2. **The account.** For a signed-in person, "Allow" also stores a consent of
   type `advertising_measurement` in the Consent Center, with the notice version.
   This is the account-wide record. Withdrawing it — on the Privacy page of any
   device, or in the Consent Center — stops reporting for that account
   everywhere.

`advertising_measurement` is its own consent type. It is deliberately **not**
the `marketing` type: `marketing` is what the campaign engine reads as
permission to send marketing email, SMS, push and WhatsApp messages. Allowing
advertising measurement does not opt anyone into messages, and turning it off
does not change their message preferences.

What each choice does:

| Choice | On this device | On the account |
| --- | --- | --- |
| "Allow" (prompt or Privacy page) | recorded as allowed for this person | `advertising_measurement` GRANTED |
| "No thanks" (prompt) | recorded as declined; also the browser's default | nothing is stored |
| "Turn off" (Privacy page) | recorded as declined; Meta's library is told to stop; Meta's cookies are removed | `advertising_measurement` REVOKED |

Further rules:

- **Signed-in accounts are checked with the server before Meta's script loads.**
  If the account's consent has been withdrawn on another device, this device
  turns itself off and loads nothing. If the account's consent cannot be read
  (network error, expired session), nothing is loaded.
- **Visitors who are not signed in** have only the device record. For them
  "Allow" loads Meta's script; no conversion is reported, because conversions
  belong to accounts.
- **Meta's cookies (`_fbp`, `_fbc`) stay in the browser only while the person
  using it has allowed measurement.** They are removed on "No thanks" or "Turn
  off", on sign-out, and when an account that has not answered signs in.
- **A new notice version asks everyone again.** The version lives in
  `frontend/src/lib/metaPixel/noticeVersion.ts` and in
  `META_PIXEL_CONSENT_POLICY_VERSION` on the server. Raise both when the prompt
  or the Privacy page wording changes in substance; consents given under an
  older version stop authorising anything.
- **The notice version is still 1.** The wording changed when consent became
  prospective only, but no version of this feature has been deployed, so nobody
  has consented under the earlier wording. If any environment did run an earlier
  build of this branch with the Pixel switched on, then before using this build
  there, either delete that environment's `advertising_measurement` consent
  records or raise the version to 2 in both places.

### Consent is prospective only

Owner decision, 10 November 2026. Consent covers what a person does after they
give it. It never reaches back.

The server works out one moment for each request: **the later of** the time the
account's consent was recorded in the Consent Center (the server's clock) and
the time this device was opted in (the browser's clock). A record is reported
only if it is dated at or after that moment. The time each record is judged by:

| Event | Time used |
| --- | --- |
| Purchase | when the order was paid |
| Lead | when the sourcing request was created |
| Booking | when the appointment was created |
| Sign Up | when the account was created |

What follows from this:

- **Nothing from before consent, however recent.** An order paid one minute
  before "Allow" is never reported — not then and not later.
- **An order placed before consent and paid after it is reported.** The payment
  is the conversion, and it happened after consent.
- **Withdrawing and allowing again starts a new moment.** The Consent Center
  records the time of the new consent. Nothing from the withdrawn period, and
  nothing from before the new consent, is reported.
- **Each device counts from its own opt-in.** A second device that is opted in
  later reports only what happens after that. Something that happened between
  the two opt-ins can still be reported by the first device.
- **The browser's clock can only delay.** Because the later of the two times is
  used, a browser that states an early opt-in time cannot reach back before the
  account's recorded consent.
- **There is no backfill.** The settings and the claim request reject any
  field that asks for one, and the code has no such option to switch on.
- **A 72-hour upper limit still applies.** It can only withhold: a conversion
  that happened after consent but is not collected by a consenting browser
  within 72 hours is dropped rather than reported late.

### Sign Up is not reported

An account can only give consent after it exists: the Consent Center accepts a
consent only from a signed-in account, and the registration form does not ask.
So an account's creation is always earlier than its consent, and under the rule
above it is never reported.

The switch, the consent prompt and the Privacy page still name sign-up. The
admin screen marks the switch "Currently never sent". This needs an owner
decision; the options are in the
[security and privacy review](meta-pixel-security-privacy-review.md), under
"Decisions that need an owner".

## How it works

No sign-up, sourcing-request, checkout, payment or booking code calls the Pixel.
Instead the signed-in browser asks the server which of its own conversions it
may report, and the server answers from the stored records:

```
browser                                   server
  │  GET  /api/v1/analytics/meta-pixel/config        (public, cached 30 s)
  │  ── person chooses "Allow" ──
  │  POST /api/v1/consent-center/consents            advertising_measurement GRANTED
  │  GET  /api/v1/consent-center/consents            is the account's consent still valid?
  │  ── only now is Meta's script requested ──
  │  POST /api/v1/analytics/meta-pixel/conversions/claim
  │        { pixelId, deviceConsent: { userId, grantedAt, policyVersion } }
  │                                         ├─ Pixel enabled and same ID?
  │                                         ├─ this device's own opt-in present and current?
  │                                         ├─ account consent valid, current notice version?
  │                                         ├─ consent moment = later of account consent and device opt-in
  │                                         ├─ per-user lock
  │                                         ├─ read account / RFQs / paid orders / appointments
  │                                         ├─ drop anything dated before the consent moment
  │                                         ├─ drop anything already released
  │                                         └─ record the release, return the rest
  │  fbq('trackSingle', pixelId, <event>, <params>, { eventID })
```

The claim request carries no event data. Anything else in the body — an event
name, a value, an order number — is rejected with `400`.

### Purchases are verified on the server

A Purchase is released only for an order that meets **all** of these, read from
the stored order in the same transaction that records the release:

- status is PAID, PROCESSING, SHIPPED, OUT_FOR_DELIVERY, DELIVERED or COMPLETED;
- it has a recorded payment time;
- it is not a demo order;
- it has no cancellation time;
- it has no refund, other than a refund request that was rejected.

Orders are PENDING until the payment layer verifies a gateway callback, wallet
debit or equivalent, so an unpaid, failed, cancelled or abandoned checkout never
produces a Purchase. An order with a refund that is requested, approved, in
progress or completed is not reported.

### Duplicate prevention

- **One conversion per record.** The event ID is derived from the record
  (`wmpc.<event>.<hash>`), so one order is one Purchase however many payment
  attempts, gateway retries or webhook replays it took — none of those creates a
  second order.
- **Released once, ever.** Each release is written to the audit log
  (`meta_pixel_conversion_released`) in the same transaction that hands the event
  to the browser, under a per-user advisory lock. A refresh, a second tab or a
  second device gets nothing for a conversion that was already released. This
  was tried with 40 simultaneous requests against a real database; see the
  [verification report](meta-pixel-verification.md).
- **The browser refuses repeats too.** The dispatcher remembers the event IDs it
  has sent and passes the ID to Meta as `eventID`.

Release is at-most-once by design: if the response is lost after the release is
recorded, that conversion is not reported. Under-reporting was preferred to
double-counting revenue.

### What is recorded

Each release is one audit-log row: the account, the tenant, the record, the
event, the Pixel ID, for a purchase the value and currency, and the consent it
relied on — the account's consent record (its id, version and time), the
device's opt-in (its time and notice version), and the moment consent took
effect for that request (`effectiveFrom`, the later of the two). No name, email
address or other personal detail is stored in it.

### Failure isolation

Tracking is isolated from the flows it measures. The browser module uses its own
`fetch` (never the shared API client, so a failed tracking call cannot trigger a
token refresh or a redirect to sign-in), swallows every error, and is not
imported by sign-up, enquiry, checkout or booking code. If Meta's script is
blocked, nothing is claimed — so no conversion is used up — and nothing breaks.

### What Meta receives

- A released event carries an opaque event ID and, for a purchase, the order
  value and currency. No name, email, phone number, address, password, PIN,
  payment detail or internal ID is sent.
- Automatic advanced matching, Meta's automatic event detection and automatic
  page-view tracking are switched off.
- Meta's script itself sends what any third-party script can see: the page
  address, referrer, its own cookies, IP address and user agent.
- The server never calls Meta. There is no Conversions API integration and no
  Meta access token anywhere in this feature.

## API

| Method and path | Access | Purpose |
| --- | --- | --- |
| `GET /api/v1/admin/meta-pixel` | ADMIN, SUPER_ADMIN | Read the settings and live status. Also states the rule: `prospectiveConsentOnly: true`, `conversionMaxAgeHours: 72`. Both are read-only |
| `PUT /api/v1/admin/meta-pixel` | ADMIN, SUPER_ADMIN | Update `{ enabled, pixelId, events }` (strict: unknown keys are rejected, including any backfill or look-back field) |
| `GET /api/v1/analytics/meta-pixel/config` | Public | `{ enabled: false }` or `{ enabled: true, pixelId, events, consentVersion }` |
| `POST /api/v1/analytics/meta-pixel/conversions/claim` | Signed-in user | Release this account's unreported conversions. Body: `{ pixelId, deviceConsent: { userId, grantedAt, policyVersion } }`, strict |

The claim answers `{ status, consent, events }`. `status` is `ok`, `disabled`,
`pixel_mismatch` or `consent_required`. `ok` with no events is the normal answer
when consent is in place and nothing has happened since it was given. When consent is missing, `consent` says
why: `device_required` (this device has not opted in, or the opt-in belongs to
another account, is dated in the future or was given under an older notice),
`none` (the account has no consent record), `withdrawn` or `outdated`.

The setting is stored as the platform setting `meta_pixel`. The generic
`PUT /api/v1/admin/settings/:key` route refuses that key
(`400 RESERVED_SETTING_KEY`) so the validation above cannot be bypassed.

## Code map

- Server: `backend/src/services/metaPixel.service.ts`, with handlers in
  `backend/src/controllers/admin.controller.ts` and
  `backend/src/controllers/analytics.controller.ts`. The consent type is listed
  in `backend/src/services/consentPrivacy.service.ts`.
- Browser: `frontend/src/lib/metaPixel/pixel.ts` (loader and the single
  dispatcher), `frontend/src/lib/metaPixel/sync.ts` (configuration, the account
  consent check and the claim), `frontend/src/lib/metaPixel/consent.ts` (the
  per-person device record), `frontend/src/lib/metaPixel/events.ts`,
  `frontend/src/lib/metaPixel/noticeVersion.ts`.
- UI: `frontend/src/components/marketing/MetaPixel.tsx` (mounted once in
  `frontend/src/app/Providers.tsx`),
  `frontend/src/components/marketing/MarketingMeasurementPreference.tsx`,
  `frontend/src/components/admin/MetaPixelSettingsCard.tsx`.
- Tests: `backend/tests/metaPixel.service.test.ts`,
  `backend/tests/metaPixel.http.test.ts`,
  `backend/tests/metaPixelConsentSeparation.test.ts` (allowing measurement
  never counts as permission for marketing messages),
  `frontend/tests/lib/metaPixel.test.ts`,
  `frontend/tests/lib/metaPixelConsentVersion.test.ts`,
  `frontend/tests/components/MetaPixel.test.tsx`,
  `frontend/tests/components/MetaPixelSettingsCard.test.tsx`.
- Real-browser verification and race check: [evidence and scripts](evidence/meta-pixel-pr186/README.md).

## Known limits

- Only signed-in activity is reported. Flight bookings are not included.
- Sign Up is never reported at present (see "Sign Up is not reported").
- Accounts created by an admin (staff roles) are not sign-ups.
- Fewer conversions are reported than happen. Anything a person did before
  allowing is left out for good, and so is anything not collected within 72
  hours of happening. Reported totals will be lower than the platform's own.
- The mobile app is not instrumented.
- A request releases at most 20 conversions, oldest first; the rest follow on
  the next requests. For each record type the server looks at the account's 200
  most recent records dated after the consent moment.
- A purchase that is reported and refunded afterwards cannot be withdrawn from
  Meta through the browser Pixel.
- The device opt-in is stated by the browser. The server checks that it belongs
  to the signed-in account, is not dated in the future and was given under the
  current notice, but it cannot prove which physical device sent it, or that
  the stated time is true. The account-wide consent record, and its time, are
  the part the server controls: nothing dated before that time is reported,
  whatever a browser states.
- A page that is already open on another device learns of a withdrawal at its
  next page load or its next request for conversions. The server releases
  nothing in the meantime.
- Switching the Pixel off stops all loading and reporting at once. It does not
  remove Meta cookies already present in browsers; those are removed the next
  time the Pixel is on and the person using the browser has not allowed it, and
  otherwise expire on Meta's own schedule.
- If the site sets a Content-Security-Policy at the edge, it must allow
  `https://connect.facebook.net` (script) and `https://www.facebook.com`
  (image and connect).
- The WhatsApp gateway (`backend/src/services/whatsapp/whatsApp.gateway.service.ts`)
  is a separate, older feature that calls Meta's Graph API to send WhatsApp
  messages. It shares nothing with the Pixel.
- Phase 2 (not built): the server-side Conversions API, which would remove the
  dependence on the browser, and a dedicated release ledger table.
