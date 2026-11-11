# TikTok Pixel integration (Phase 1)

WMPC can report events to TikTok through the TikTok Pixel. An admin controls
it; it is **off by default** and nothing is loaded or sent until it is switched
on with a valid Pixel ID.

| WMPC event | TikTok event | Sent from | Reported when… |
| --- | --- | --- | --- |
| `page_view` | `PageView` (via `ttq.page()`) | Browser | a consenting visitor views a public route (never admin, auth, dashboard, checkout, messages, orders, wallet, account or settings routes) |
| `view_content` | `ViewContent` | Browser | a consenting visitor opens a product or service detail page |
| `search` | `Search` | Browser | a consenting visitor performs a marketplace search (the term itself is never sent) |
| `add_to_cart` | `AddToCart` | Browser | a consenting visitor adds a line to the cart |
| `remove_from_cart` | `RemoveFromCart` (a custom event; TikTok has no equivalent standard event) | Browser | a consenting visitor removes a line from the cart |
| `initiate_checkout` | `InitiateCheckout` | Browser | a consenting visitor opens the checkout page with items in the cart |
| `add_payment_info` | `AddPaymentInfo` | Browser | a consenting visitor submits the checkout form. An attempt, never proof of payment |
| `place_order` | `PlaceAnOrder` | **Server only** | an order row exists and is stored server-side. The browser never originates it |
| `complete_payment` | `CompletePayment` | **Server only** | the payment layer reports the order paid after gateway verification |
| `contact` | `Contact` | Browser | a consenting signed-in customer starts a direct conversation with a vendor or service provider |
| `submit_form` | `SubmitForm` | Browser | a consenting visitor submits a marketplace form (currently the sourcing request / RFQ form) |

These eleven are the complete list. `CompleteRegistration` and `Subscribe`
(sign-up conversions) are deliberately absent: an account exists before it can
consent, so sign-up conversion tracking is excluded unless the owner
separately approves it.

The nine browser events are **intent signals, never proof of anything**. Only
the two server-released events count as verified outcomes, because the browser
never tells the server that a purchase happened — the server derives its answer
from stored records.

A conversion is reported only if it happened **after the person allowed it**
and **after its event was switched on**. Nothing from before either moment is
ever reported, and no setting changes this.

Related documents:

- [Meta Pixel integration](meta-pixel.md) — the same design applied to Meta;
  read this one first if you want the background.
- [Baseline failures](meta-pixel-baseline-failures.md) — tests and checks that
  already fail on `main` and are not caused by this change.

Not done yet, and required before this can be considered verified: the TikTok
Events Manager test with a real Pixel (the TikTok analogue of the
[Meta Events Manager runbook](meta-pixel-events-manager-runbook.md)), and the
owner sign-off on the consent wording (see “Decisions that need an owner”).

## For admins

1. Go to **Dashboard → Admin → Settings → TikTok Pixel**.
2. Paste the Pixel ID from TikTok Events Manager (8–32 letters and digits).
3. Switch on **Enable TikTok Pixel** and the events you want, then save.
4. Optionally switch on **Test Events mode** while setting up; see
   "Test Events mode" below.

The status line shows whether the Pixel is live. It is live only when the
master switch is on, the ID is valid and at least one event is on.

Things to know before switching it on:

- **People are asked first, on every device and for every account.** TikTok's
  script loads only after the person using the browser chooses "Allow". A
  different account on the same browser is asked again, and the same account
  on another device is asked again.
- **Only what happens after consent is reported.** A conversion counts only if
  it happened after the customer allowed TikTok measurement, and after its
  event was switched on. There is no backfill and no look-back, and the admin
  screen and the API have no setting for one.
- **Switching the Pixel on does not replay history.** Changing the Pixel ID,
  or switching the Pixel or an event off and on again, restarts the clock for
  that event.
- **PageView is sent.** Unlike the Meta integration (which sends no PageView),
  this Pixel fires `ttq.page()` once per public route change for consenting
  visitors. Navigation inside `/dashboard`, `/admin`, `/login`, `/register`,
  `/auth`, `/checkout`, `/messages`, `/orders`, `/wallet`, `/account`,
  `/settings` and `/api` sends nothing.
- **The other eight browser events are not wired to any route yet.** They are
  available in the dispatcher (`dispatchTikTokBrowserEvent`) and the admin
  screen can switch them on, but no page calls them in this phase. Nothing
  leaves the browser except PageView and the two server-released conversions
  until a follow-up change wires a specific route and reviews it.
- **No secrets anywhere.** A Pixel ID is public by design. Neither the web app
  nor the server holds a TikTok access token, and this feature never talks to
  TikTok's Events API.
- **Every change is audit-logged** (`tiktok_pixel_settings_update`) with the
  previous and new values, like other platform settings.
- **Before production:** run the Events Manager test with the real Pixel and
  have the consent wording on the prompt and on the Privacy page approved
  (see "Decisions that need an owner").
- **API artifact convention:** the OpenAPI document (`x-schema-derived: false`)
  follows the generator's convention — POST operations answer `201` with an
  untyped object. The handlers actually answer `200` (`conversions/claim`, the
  `successResponse` default) and `204` (`.../diagnostics`, no body). The
  document's own description text for each operation is the generated
  "Handled by …" line; this paragraph is the authoritative response-code note.

### Test Events mode

**Test Events mode** stores `testMode` on the setting and echoes it in the
public configuration. It tells the browser the traffic is test traffic; Events
Manager → your Pixel → **Test Events** shows this traffic labelled as test
while the mode is on. It grants no capability, changes no consent rule and
releases nothing by itself. It does not retroactively label earlier events.
Turn it off before directing real ad traffic. The admin diagnostics view shows
`testMode` and a notice while it is on.

Note: the current web build does not label individual events differently when
test mode is on (the dispatcher behaves identically); the flag is a visible,
auditable record of intent and is consumed by Events Manager's Test Events
filtering on TikTok's side.

## Consent

Nothing is loaded from TikTok and nothing is reported without consent. Consent
has two parts, and a conversion is released only when both are present.

1. **This device, this person.** The answer to the prompt is stored in the
   browser per person: one record for visitors who are not signed in and one
   per account. A "yes" is personal — it is never passed on to another account
   or to a signed-out visitor on the same browser. A "no" also becomes the
   browser's default. Each record keeps the time and the version of the
   consent notice.
2. **The account.** For a signed-in person, "Allow" also stores a consent of
   type `tiktok_measurement` in the Consent Center, with the notice version.
   This is the account-wide record. Withdrawing it — on the Privacy page of
   any device, or in the Consent Center — stops reporting for that account
   everywhere.

`tiktok_measurement` is its own consent type. It is deliberately **not** the
`marketing` type (which the campaign engine reads as permission to send
marketing messages) and **not** `advertising_measurement` (which authorises
the Meta Pixel release path). Allowing TikTok measurement does not opt anyone
into messages or into Meta reporting, and turning either of those off does
not change this one.

What each choice does:

| Choice | On this device | On the account |
| --- | --- | --- |
| "Allow" (prompt or Privacy page) | recorded as allowed for this person | `tiktok_measurement` GRANTED |
| "No thanks" (prompt) | recorded as declined; also the browser's default | nothing is stored |
| "Turn off" (Privacy page) | recorded as declined; TikTok's library is told to stop; TikTok's cookies are removed | `tiktok_measurement` REVOKED |

Further rules:

- **Signed-in accounts are checked with the server before TikTok's script
  loads.** If the account's consent has been withdrawn on another device,
  this device turns itself off and loads nothing. If the account's consent
  cannot be read, nothing is loaded.
- **Visitors who are not signed in** have only the device record. For them
  "Allow" loads TikTok's script; no conversion is reported, because
  conversions belong to accounts.
- **TikTok's first-party cookie (`_ttp`) stays in the browser only while the
  person using it has allowed measurement.** It is removed on "No thanks" or
  "Turn off", on sign-out, and when an account that has not answered signs in.
- **A withdrawal reaches a page that is already open at its next load or its
  next conversion request.** The server releases nothing in the meantime.
- **A new notice version asks everyone again.** The version lives in
  `frontend/src/lib/tiktokPixel/noticeVersion.ts` and in
  `TIKTOK_PIXEL_CONSENT_POLICY_VERSION` on the server. Raise both when the
  prompt or the Privacy page wording changes in substance.
- **The notice version is still 1.** If any environment did run an earlier
  build of this branch with the Pixel switched on, then before using this
  build there, either delete that environment's `tiktok_measurement` consent
  records or raise the version to 2 in both places.

### Consent is prospective only

Owner decision, 10 November 2026. Consent covers what a person does after they
give it. It never reaches back.

The server works out one moment for each request: **the later of** the time the
account's consent was recorded in the Consent Center (the server's clock) and
the time this device was opted in (the browser's clock). A record is reported
only if it is dated at or after that moment — and at or after the event's
activation time and within 72 hours of now. Every one of those terms can only
move the floor later.

What follows from this:

- **Nothing from before consent, however recent.** An order placed one minute
  before "Allow" is never reported — not then and not later.
- **An order placed before consent and paid after it is reported.** The
  payment is the conversion, and it happened after consent.
- **Withdrawing and allowing again starts a new moment.** Nothing from the
  withdrawn period, and nothing from before the new consent, is reported.
- **Each device counts from its own opt-in.** A second device that is opted in
  later reports only what happens after that.
- **The browser's clock can only delay.** A browser that states an early
  opt-in time cannot reach back before the account's recorded consent.
- **There is no backfill.** The settings and the claim request reject any
  field that asks for one.
- **A 72-hour upper limit still applies.** It can only withhold: a conversion
  that happened after consent but is not collected by a consenting browser
  within 72 hours is dropped rather than reported late.

## How it works

```
browser                                   server
  │  GET  /api/v1/analytics/tiktok-pixel/config        (public, cached 30 s)
  │  ── person chooses "Allow" ──
  │  POST /api/v1/consent-center/consents            tiktok_measurement GRANTED
  │  GET  /api/v1/consent-center/consents            is the account's consent still valid?
  │  ── only now is TikTok's script requested ──
  │  POST /api/v1/analytics/tiktok-pixel/conversions/claim
  │        { pixelId, deviceConsent: { userId, grantedAt, policyVersion } }
  │                                         ├─ Pixel enabled and same ID?
  │                                         ├─ this device's own opt-in present and current?
  │                                         ├─ account consent valid, current notice version?
  │                                         ├─ consent moment = later of account consent and device opt-in
  │                                         ├─ per-user advisory lock
  │                                         ├─ read the account's recent orders
  │                                         ├─ drop anything before the consent moment / activation / 72 h
  │                                         ├─ drop anything already released
  │                                         └─ record the release, return the rest
  │  ttq.track('PlaceAnOrder' | 'CompletePayment', { value, currency }, { event_id })
```

The claim request carries no event data. Anything else in the body — an event
name, a value, an order number — is rejected with `400`.

### PlaceAnOrder and CompletePayment are verified on the server

**PlaceAnOrder** is released for an order that meets **all** of these, read
from the stored order in the same transaction that records the release:

- it was created at or after the floor for `place_order` (consent moment,
  activation, 72 h — whichever is latest);
- it is not a demo order;
- it has no cancellation time.

**CompletePayment** is released only for an order that additionally meets the
full paid-order test (`isVerifiedPaidOrder`):

- status is PAID, PROCESSING, SHIPPED, OUT_FOR_DELIVERY, DELIVERED or COMPLETED;
- it has a recorded payment time;
- it is not a demo order;
- it has no cancellation time;
- it has no refund, other than a refund request that was rejected.

Orders are PENDING until the payment layer verifies a gateway callback, wallet
debit or equivalent, so an unpaid, failed, cancelled or abandoned checkout
never produces a CompletePayment. The stored order is the only source of the
value and currency; they are read in the same transaction that records the
release. `CompletePayment` is not released if the order's totals are not
reportable (a missing, negative or non-numeric amount, or a currency that is
not three letters). `PlaceAnOrder` may carry the same `value`/`currency` when
they are reportable, since TikTok recommends them.

### Duplicate prevention

- **One conversion per record.** The event ID is derived from the record
  (`wmpc.<event>.<sha256>`), deterministic, so one order is one PlaceAnOrder and
  one CompletePayment however many payment attempts, gateway retries or
  webhook replays it took. PlaceAnOrder and CompletePayment for one order are
  two separate releases with separate event IDs; they never deduplicate against
  each other.
- **Released once, ever.** Each release is written to the audit log
  (`tiktok_pixel_conversion_released`) in the same transaction that hands the
  event to the browser, under a per-user advisory lock. A refresh, a second
  tab or a second device gets nothing for a conversion that was already
  released.
- **The browser refuses repeats too.** The dispatcher remembers the event IDs
  it has sent (in memory, and in `localStorage` under
  `wmpc:tiktok-pixel:fired:v1`, capped at 200) and passes the ID to TikTok as
  `event_id`.

Release is at-most-once by design: if the response is lost after the release
is recorded, that conversion is not reported. Under-reporting was preferred to
double-counting revenue.

### What is recorded

Each release is one audit-log row: the account, the tenant, the record
(`entity_type`, `entity_id`), the event, the Pixel ID, for purchases the value
and currency, and the consent it relied on — the account's consent record (its
id, version and time), the device's opt-in (its time and notice version), and
the moment consent took effect for that request (`effectiveFrom`). No name,
email address or other personal detail is stored in it.

### Failure isolation

Tracking is isolated from the flows it measures. The browser module uses its
own `fetch` (never the shared API client, so a failed tracking call cannot
trigger a token refresh or a redirect to sign-in), swallows every error, and
is not imported by sign-up, enquiry, checkout, payment or booking code. A
passive response interceptor on the shared API client
(`observeApiResponse`) schedules a conversion sync after any successful write;
it observes only — the response is returned untouched and the interceptor
cannot throw. If TikTok's script is blocked, nothing is claimed — so no
conversion is used up — and nothing breaks.

### What TikTok receives

- A released event carries an opaque event ID and, for Placed orders /
  payments, the order value and currency. No name, email, phone number,
  address, password, PIN, payment credential or internal ID is sent.
- A PageView carries no parameters at all; `ttq.page()` is called with nothing.
  Browser events would carry, when dispatched, only `contents` (content id and
  type), `value`, `currency` and `quantity` — anything else is dropped by the
  parameter sanitizer.
- TikTok's script itself sends what any third-party script can see: the page
  address, referrer, its own cookies, IP address and user agent.
- The server never calls TikTok. There is no Events API integration and no
  TikTok access token anywhere in this feature.

## API

| Method and path | Access | Purpose |
| --- | --- | --- |
| `GET /api/v1/admin/tiktok-pixel` | ADMIN, SUPER_ADMIN | Read the settings and live status. Also states the rule: `prospectiveConsentOnly: true`, `conversionMaxAgeHours: 72`. Both are read-only |
| `PUT /api/v1/admin/tiktok-pixel` | ADMIN, SUPER_ADMIN | Update `{ enabled, pixelId, testMode, events }` (strict: unknown keys are rejected, including any backfill or look-back field) |
| `GET /api/v1/admin/tiktok-pixel/diagnostics` | ADMIN, SUPER_ADMIN | The diagnostic view (see "Diagnostics" below) |
| `GET /api/v1/analytics/tiktok-pixel/config` | Public | `{ enabled: false }` or `{ enabled: true, pixelId, events, consentVersion, testMode }`. Cached 30 s |
| `POST /api/v1/analytics/tiktok-pixel/conversions/claim` | Signed-in user | Release this account's unreported conversions. Body: `{ pixelId, deviceConsent: { userId, grantedAt, policyVersion } }`, strict |
| `POST /api/v1/analytics/tiktok-pixel/diagnostics` | Public, anonymous, counter-only | Best-effort report of browser-side attempts. Shape-restricted; never carries user data |

The claim answers `{ status, consent, events }`. `status` is `ok`, `disabled`,
`pixel_mismatch` or `consent_required`. `ok` with no events is the normal
answer when consent is in place and nothing has happened since it was given.
When consent is missing, `consent` says why: `device_required` (this device
has not opted in, or the opt-in belongs to another account, is dated in the
future or was given under an older notice), `none` (the account has no consent
record), `withdrawn` or `outdated`.

The setting is stored as the platform setting `tiktok_pixel` (category
`marketing`). The diagnostics blob lives at `tiktok_pixel_diagnostics`. The
generic `PUT /api/v1/admin/settings/:key` route refuses both keys
(`400 RESERVED_SETTING_KEY`) so the validation above cannot be bypassed.

## Diagnostics

TikTok's browser pixel has no delivery receipt, and this integration has no
server-to-TikTok channel — so "TikTok received this event" is a question only
TikTok Events Manager can answer. What the server does know, and exposes at
`GET /api/v1/admin/tiktok-pixel/diagnostics`:

- `health`: `disabled`, `incomplete` (enabled but nothing usable), `active` or
  `degraded` (a reported error after the last reported event).
- `verifiedReleases`, `verifiedPlaceOrders`, `verifiedCompletePayments` and
  `lastReleaseAt`: counted from the append-only audit log. These are the
  authoritative numbers.
- `attempted` (per browser event key), `failed`, `blockedByConsent`,
  `duplicatesPrevented`, `lastError`, `lastEventAt`: best-effort counters
  merged from the public `POST /api/v1/analytics/tiktok-pixel/diagnostics`
  endpoint. **The current web build does not call this endpoint**, so these
  counters read zero until a follow-up wires a reporter; the audit-log counts
  above them are unaffected. The endpoint exists so a reporter can be added
  without a schema change, and it is public by design because it carries no
  user data (counters only, capped, merged best-effort).
- `duplicatesPrevented` is clamped as the sum of the browser-reported and
  server-observed counters; treat it as a signal, not an exact figure.
- `tiktokConfirmsReceipt` is always `false` — until an Events API integration
  exists (a separate, optional phase with its own credentials and privacy
  review), nothing here can confirm receipt.

## Code map

- Server: `backend/src/services/tiktokPixel.service.ts`, with handlers in
  `backend/src/controllers/admin.controller.ts` and
  `backend/src/controllers/analytics.controller.ts`. The consent type is listed
  in `backend/src/services/consentPrivacy.service.ts`.
- Browser: `frontend/src/lib/tiktokPixel/pixel.ts` (loader and the single
  dispatcher), `frontend/src/lib/tiktokPixel/sync.ts` (configuration, the
  account consent check and the claim), `frontend/src/lib/tiktokPixel/consent.ts`
  (the per-person device record), `frontend/src/lib/tiktokPixel/events.ts`
  (the eleven-event allowlist), `frontend/src/lib/tiktokPixel/noticeVersion.ts`.
- UI: `frontend/src/components/marketing/TikTokPixel.tsx` (mounted once in
  `frontend/src/app/Providers.tsx`),
  `frontend/src/components/marketing/TikTokMeasurementPreference.tsx` (Privacy
  page), `frontend/src/components/admin/TikTokPixelAdminPanel.tsx`
  (Admin → Settings).
- Tests: `backend/tests/tiktokPixel.service.test.ts`,
  `backend/tests/tiktokPixel.http.test.ts`,
  `frontend/tests/lib/tiktokPixel.test.ts`,
  `frontend/tests/lib/tiktokPixelConsentVersion.test.ts`,
  `frontend/tests/components/TikTokPixel.test.tsx`,
  `frontend/tests/components/TikTokPixelAdminPanel.test.tsx`.
- The web app also ships the nine browser events through the dispatcher API
  only; wire a route deliberately, and review it, before relying on it.

## Known limits

- Only signed-in activity is reported. One request releases at most 20
  conversions, oldest first; for each event the server looks at the account's
  200 most recent records dated after the consent moment.
- Sign-up conversions (`CompleteRegistration`, `Subscribe`) are not built and
  are not switchable. They need an owner decision, because an account can only
  consent after it exists.
- Eight of the nine browser events (everything except `page_view`) have no
  route wired yet. They can be switched on in the admin screen; nothing
  dispatches them today.
- Fewer conversions are reported than happen. Anything a person did before
  allowing is left out for good, and so is anything not collected within 72
  hours of happening. Reported totals will be lower than the platform's own.
- The mobile app is not instrumented.
- A purchase that is reported and refunded afterwards cannot be withdrawn from
  TikTok through the browser Pixel.
- The device opt-in is stated by the browser. The server checks that it
  belongs to the signed-in account, is not dated in the future and was given
  under the current notice, but it cannot prove which physical device sent it.
  The account-wide consent record, and its time, are the part the server
  controls.
- `RemoveFromCart` is a custom event; TikTok Events Manager will list it as
  such. There is no built-in standard event for it.
- `PlaceAnOrder` is released whenever an order row exists — including an
  order the person never paid for — because it describes an order being
  placed, not a payment. Use `CompletePayment` for paid-order measurement.
- If the site sets a Content-Security-Policy at the edge, it must allow
  `https://analytics.tiktok.com` (script) and `https://analytics.tiktok.com`
  and any TikTok image/connect endpoints the deployed library uses for cookie
  sync (check Events Manager → your Pixel → Settings after the first real
  page load).
- The Meta Pixel integration (`docs/integrations/meta-pixel.md`) is a separate
  system with its own consent type and release path; the two share no state.
  The WhatsApp gateway (`backend/src/services/whatsapp/whatsApp.gateway.service.ts`)
  is a separate, older feature that calls Meta's Graph API. It shares nothing
  with the Pixel.
- Phase 2 (not built): the server-side Events API, which would remove the
  dependence on the browser; a dedicated release ledger table in place of the
  audit log; and browser-side diagnostics reporting (the public endpoint and
  admin view already exist for it).

## Decisions that need an owner

1. **Sign-up conversions.** Whether to support `CompleteRegistration` /
   `Subscribe` at all, and under what rule, given an account can only consent
   after it exists.
2. **The consent wording** on the prompt, the Privacy page and the
   `TikTokMeasurementPreference` card — these are the notice whose version is
   recorded with every consent; approval should be obtained before production.
3. **Whether to wire the browser events** (`view_content`, `search`,
   `add_to_cart`, …) to routes, and in which phase.
4. **Test Events mode in the web build** — whether the dispatcher should
   visibly label test traffic when `testMode` is on.
5. **The Events Manager test with a real Pixel** — cannot be done from the
   development sandbox; it is a release condition.

## Verification status

At the time of writing this document (after the 2026-11-10 remediation of the
independent review's two findings — see below):

- Feature tests pass: backend 165 service + 92 HTTP; frontend 196 lib
  (including the consent-version suite) + 49 prompt/preference + 35 admin
  panel — 280 frontend tests in total, including the source scans (no server
  call to TikTok, no access token anywhere, no backfill option, no hardcoded
  Pixel ID in the integration surface) and the consent-separation guard.
- An independent review (2026-11-10) found two release blockers, both
  remediated here: (F1) the Privacy Policy, the prompt and the preference
  card said page views are never shared, while the admin panel can switch on
  route-wired `page_view` reporting — the notice now says exactly that (a
  separate `page-view reporting` setting, off by default, public routes
  only, sensitive routes never, no other browsing activity); (F2) a
  `place_order` whose value/currency could not be constructed was recorded
  as released anyway and could never be delivered or re-claimed — the
  candidate is now withheld symmetrically with `complete_payment`, and
  regression tests pin "nothing released, nothing ledgered, still eligible".
  The corrected wording still awaits owner approval before production.
- Independent re-review of the remediation is required before merge; this
  document is not evidence of one.
- Whole backend suite after remediation: 5,277 pass (8 more than before —
  the regression tests), 34 fail, 850 skipped. Every one of the 34 also
  fails, file-for-file and assertion-for-assertion, on the pre-remediation
  branch (verified against a pristine checkout of it); none is related to
  this change, and neither the remediation nor this branch fixes them.
- Whole frontend suite after remediation: 2,198 pass, 18 fail — exactly the
  recorded baseline on `main` (environment/ICU issues in unrelated areas);
  TikTok/consent-related suites all pass.
- Type checks pass (`tsc --noEmit`) on both apps. Frontend lint: 0 errors,
  one pre-existing warning in a file this change does not touch.
- SDKs regenerate byte-identically (`sdk:check` passes; all five SDK
  `GENERATED.md` files pin the sha256 of the committed OpenAPI artifact).
  The committed spec's TikTok sections are byte-for-byte the generator's
  output, so a future full regeneration diffs only the unrelated `main`
  drift. `openapi:check` and `graphql:check` fail on `main` today for that
  unrelated drift and still fail with it here; the TikTok operations
  contribute zero divergence to either artifact.
- Feature-freeze accounting: only the intended additions are registered
  (`backendServices` +1, `openApiPaths` +5, `openApiOperations` +6), with
  `frontendPages` unchanged — the admin UI is a panel inside the existing
  Admin → Settings page. `freeze:check` fails with exactly the four
  unapproved categories it reports on `main`, unchanged. The one new audit
  writer is accounted for in `tenantIsolationBatchAuditLog.test.ts` (pins 68;
  that suite remains red only for the two unregistered logistics writers
  inherited from `main`).
- The assistant's public-sources corpus (`backend/src/data/assistantPublicSources.json`,
  regenerated by `npm run assistant:sources:generate` and enforced in CI by
  `assistant:sources:check`) carries the TikTok section of the Privacy Policy,
  so the assistant does not misstate the policy. Legal pages get a larger
  excerpt cap (5000 chars) in the generator for the same reason. The diff
  also carries two pre-existing stale lines unrelated to this change (locale
  wording on the register pages), which CI would have flagged anyway.
- Not done: the real-pixel Events Manager test, the mutation testing and
  browser run reports that the Meta integration went through, and the owner
  sign-offs listed above. Until those exist, no claim is made here about
  TikTok's own library behaviour.
