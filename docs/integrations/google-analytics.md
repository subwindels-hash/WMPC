# Google Analytics 4 integration

WMPC can measure how the site is used with Google Analytics 4. An admin
controls it; it is **off by default**, and nothing is loaded from Google and
nothing is sent until it is switched on with a valid Measurement ID **and** the
person using the browser has chosen "Allow".

**Status: not approved for production.** Nothing here has been run against a
real Google Analytics property or with Google's own tag. The website has been
run in a real browser, with a stand-in for Google's tag. What was verified, and
how, is in [the verification report](google-analytics-verification.md); what
the owner still has to do in Google's console is in
[the console runbook](google-analytics-console-runbook.md).

Related documents:

- [Console runbook](google-analytics-console-runbook.md) — set-up in Google
  Analytics, and the checks with a real property that are a release condition.
- [Verification report](google-analytics-verification.md) — what was checked,
  what the result was, what could not be checked.
- [Security and privacy review](google-analytics-security-privacy-review.md).
- [Baseline failures](google-analytics-baseline-failures.md) — tests and checks
  that fail on `main` as well and are not caused by this change.
- [Evidence](evidence/google-analytics/README.md) — the deliberate-break lists,
  the run against a real database and the run in a real browser, with their
  results.
- Owner ticket: `docs/ops/owner-tickets/FF-2026-11-11-google-analytics.md`.
- The other measurement integrations, which this one sits next to and does not
  depend on: [Meta Pixel](meta-pixel.md), [TikTok Pixel](tiktok-pixel.md),
  Google Ads (`docs/GOOGLE_ADS_INTEGRATION.md`).

## What is reported

Eighteen events, and no others. Sixteen are noticed in the browser; two are
released by the server.

| Event | Reported when… | Noticed by |
| --- | --- | --- |
| `page_view` | a page that may be measured is opened. A change of query string alone is not a new page | the page tracker |
| `view_item_list` | a catalogue, search or store page receives the first page of its product list (up to 24 products; a list of fewer than 12 requested is a preview, not a list) | API response |
| `search` | a search returns its first page. Carries the term, lower-cased — unless it is shorter than 2 or longer than 100 characters, looks like an email address or a phone or account number, or the results include a pharmacy product; then no `search` is sent | API response |
| `select_item` | a link to a product is followed from a catalogue page | click |
| `view_item` | a product page has loaded its product | API response |
| `add_to_wishlist` | a product is saved to a wishlist | API response |
| `add_to_cart`, `remove_from_cart` | a cart line gains or loses units (not when the cart is restored from storage or emptied after an order) | store middleware |
| `view_cart`, `begin_checkout` | the cart page or the checkout page is opened with something in the cart | the page tracker |
| `add_payment_info` | an order is placed from the checkout page. Carries the kind of payment (`card`, `wallet`…), never payment details | API response |
| `login` | a sign-in succeeds. Carries `password` or `oauth`, never who | API response |
| `sign_up` | an account is created | API response |
| `generate_lead` | a sourcing request (RFQ) is submitted | API response |
| `review_submitted` | a review is submitted | API response |
| `service_booking_requested` | a professional-services booking is requested. Pharmacy and health bookings have a different address and are never reported | API response |
| `purchase` | **Server only.** The payment layer has marked the order paid and it is still a completed sale | server release |
| `refund` | **Server only.** A refund is COMPLETED, for an order whose purchase was itself reported | server release |

The browser events are noticed by three passive observers — responses of the
shared API client, the cart's own actions, and clicks on product links. No
product page, cart button, checkout form or sign-in form calls into analytics,
and an observer cannot change, delay or fail the thing it watches.

An event carries public catalogue data only: product id, product name, the
vendor's store name, the category, a price and a quantity. A value is sent only
together with its currency, and only when every item's currency is known and
the same; nothing is converted. Never a name, an email address, a phone number,
an address, an order number or a payment reference. No user id is ever set.

### Pages: what is measured, and under which name

Google's tag would report the browser's address and title on its own — order
ids, invoice tokens, search text and all. Nothing here trusts the browser's
address. Every path is matched against the generated list of the site's pages
(`frontend/src/lib/pageRoutes.json`, 339 patterns) and placed in one of three
areas.

| Area | Pages | What is reported |
| --- | ---: | --- |
| **excluded** | 167 | Nothing. Google Analytics is not loaded on a direct visit, and is switched off if it was loaded earlier |
| **standard** (the default) | 138 | A page view under the page's *pattern* — `/dashboard/invoices/[id]`, never the real address — and only shopping and sign-in events: cart, checkout, payment, purchase, refund, `login`, `sign_up` |
| **catalogue** (an explicit list) | 34 | Also product, list, search and enquiry events. Ten of these report their real address, because it names public content and nothing about the visitor |

Excluded, and why:

| Reason | Patterns | Sections |
| --- | ---: | --- |
| staff | 66 | `/admin`, `/dashboard/admin`, `/dashboard/super-admin`, `/dashboard/control-admin`, `/control-admin`, `/super-admin`, `/pos` |
| console | 57 | operator workspaces listed in the site catalogue's "Platform" group (secrets, CRM, tenants, financial crime, …), except the vendor's own back office |
| health | 18 | `/pharmacy`, `/health`, `/dashboard/vendor/pharmacy` |
| credential | 13 | pages whose address is, or carries, a credential: `/invoice`, `/wishlist/shared`, `/gift-cards/claim`, `/gift-cards/card`, `/gift-cards/verify`, `/track`, `/r`, `/reset-password`, `/auth`, `/checkout/tg`, `/checkout/wa`, `/account/link-telegram`, `/telegram-mini-app` |
| identity | 2 | `/identity-verification`, `/digital-identity` |

A prefix covers everything beneath it, including pages added later, and is
compared without regard to case.

The ten pages that report their real address: `/products/[id]`,
`/stores/[vendorId]`, `/s/[store]/[[...slug]]`, `/auctions/[id]`,
`/events/[id]`, `/blog/[slug]`, `/help/[slug]`, `/pages/[slug]`,
`/courses/[id]`, `/stream/[id]`. An address longer than 200 characters, or
containing `@` or a space, falls back to the pattern.

Further rules:

- **A page added tomorrow is `standard`** without anyone deciding anything: its
  page views are reported under its pattern and it can report no product,
  search or enquiry event. Whether a new page belongs in an excluded section
  is a decision to make when it is added; the admin dashboard lists every page
  with its area ("All 339 pages").
- **The page title is never read from the browser.** It comes from the site
  catalogue or from a table in the code, so a title such as "Order 1234"
  cannot reach Google.
- **Query strings are dropped**, except campaign and ad-click parameters
  (`utm_*`, `gclid`, `dclid`, `gbraid`, `wbraid`, `gad_source`, `srsltid`) —
  and those too when the value looks like an email address or a phone number.
- **The referrer** is another site's origin only, never its path; from this
  site, the reported address of the previous page.
- **An address that is not a page of this site** is reported as
  `/(not-found)`. An address that cannot be classified at all is treated as no
  page: nothing is sent and Google Analytics is switched off.
- **If deciding what a page may do fails, the page is excluded.**

### Pharmacy and health are never reported

What somebody looks at or buys from a pharmacy is health information. On this
platform a medicine is an ordinary product with a pharmacy record attached, so
it turns up in the general catalogue, in search results and in carts, and
nothing in a product payload marks it.

- **In the browser**, before any product is named in an event, the server is
  asked which of the ids are pharmacy products
  (`GET /api/v1/analytics/google-analytics/products/screen`). Those are left
  out; an event with nothing left is not sent. A product page is treated as an
  excluded page if its product is one. The term of a search whose results
  include one is not reported: such a search is very likely about health.
- **On the server**, an order is left out altogether — purchase and refund,
  value included — when the pharmacy vertical holds a fulfilment record for
  it or a medicine record for any product in it.
- **Both fail closed.** If the pharmacy records cannot be read, nothing is
  released and every product asked about is answered "do not report". The
  browser remembers an answer for 10 minutes (at most 2,000 ids) and does not
  ask again about a failure for 30 seconds.
- **"Cannot be read" includes the case the database does not call an error.**
  A medicine record belongs to the pharmacy's tenant, and the database decides
  whose rows a lookup may see; when it decides "not these" it answers with
  fewer rows, not with a failure. A lookup that could not see the pharmacy's
  records would find nothing and clear everything. So the lookup first asks
  the database whether it may see every tenant's records, and stops if the
  answer is anything but yes. On a real database, with that right taken away
  on purpose: before this question was added, four pharmacy orders and refunds
  were released without any error; with it, nothing is released at all.

## For admins

1. Go to **Dashboard → Admin → Settings** and find the card **Google
   Analytics 4**.
2. Enter the **Measurement ID** of the web data stream (`G-` followed by
   letters and digits; Google Analytics → Admin → Data streams).
3. Optionally enter the numeric **Property ID** and store a **service-account
   key**: both are needed only for the dashboard and for "Test connection".
4. Switch on **Enable Google Analytics** and save.
5. Run **Test connection**, then work through the
   [console runbook](google-analytics-console-runbook.md).

The reporting dashboard is at **Dashboard → Admin → Google Analytics**
(`/dashboard/admin/google-analytics`), for ADMIN and SUPER_ADMIN.

Things to know before switching it on:

- **People are asked first, on every device and for every account.** Google's
  script is requested only after "Allow". Another account on the same browser
  is asked for itself.
- **Only what happens after consent is measured.** Nothing from before is
  reported, and there is no setting for a look-back.
- **A new Measurement ID starts from now.** A purchase paid before tracking
  became effective for the current Measurement ID is never released to it.
- **The status line does not overstate.** "Switched on" never means
  "connected", and a later failed test takes a "connected" status away again:

  | Status | Meaning |
  | --- | --- |
  | `not_configured` | no Measurement ID saved |
  | `disabled` | configured, switched off: nothing loads for anyone |
  | `enabled_unverified` | loads for consenting visitors; no test run, the latest test failed, or the Measurement ID is not a stream of the property |
  | `enabled_connected` | the latest test reached Google's Data API for the property, but saw no activity on this stream |
  | `enabled_receiving` | the latest test also saw activity on this stream in the 30 minutes before it ran |

  No status says that the tag on this site works. That is confirmed in
  Google's DebugView (see the runbook).
- **"Test connection"** uses the saved settings (it is disabled while there
  are unsaved changes) and reports five steps: the key, the Data API, whether
  the Measurement ID is a web stream of the property, recent activity on that
  stream, and whether Google's own page-change tracking is switched off — see
  "Known limits" for why that last one matters.
- **The service-account key is write-only.** It is stored encrypted in the
  secrets vault (`secret_entries`, AES-256-GCM under `SECRETS_MASTER_KEY`). No
  endpoint returns it, in whole or in part. The integration asks Google for
  read-only access (`analytics.readonly`) and nothing else.
- **A Tag Manager container can only be set, changed or removed by a
  SUPER_ADMIN.** A container can run any script its publishers choose on
  every page it loads on. When one is set, the site loads the container
  *instead of* gtag.js, never both, and the container must be configured as
  the runbook says.
- **Every change is audit-logged**: `google_analytics_settings_update` (with
  the previous and new values), `google_analytics_credentials_update`,
  `google_analytics_connection_test`.
- **If Google Ads is also switched on,** read "Beside the other integrations"
  below before enabling this.
- `NEXT_PUBLIC_GA_MEASUREMENT_ID`, if set, only pre-fills the admin form. It
  switches nothing on.

### The dashboard

Figures are read from Google's Analytics Data API by the server, as the
service account; the browser never talks to Google's reporting API. Periods of
7, 28 or 90 days. Eight sections — totals, a timeline, top pages, channels,
countries, devices, events and e-commerce — each requested on its own, so one
that Google rejects is shown as unavailable without hiding the others. Answers
are kept for 5 minutes in the server's memory. The figures are Google's: they
can lag by a day or two and Google withholds small numbers.

The dashboard also has a per-browser **DebugView** switch: it adds
`debug_mode` to this browser's own events from the next page load, so an admin
can watch them arrive in Google's DebugView. It is stored in that browser
only and affects nobody else.

Outside production, and only for a loopback address,
`WMPC_GOOGLE_API_STANDIN_URL` points the server at a local stand-in for
Google's APIs. Figures from a stand-in are labelled as such on the dashboard
and in the test result.

## Consent

Nothing is loaded from Google for analytics and nothing is reported without
consent. Consent has two parts.

1. **This device, this person.** The answer to the prompt is kept in the
   browser per person: one record for the visitor who is not signed in and one
   per account (`wmpc:analytics-measurement-consent:v1`, at most 25 people per
   browser). A "yes" is personal — it is never passed on to another account or
   to a signed-out visitor on the same browser. A "no" also becomes the
   browser's default, so the same person is not asked again after signing in
   or out. Each record keeps the time and the version of the notice.
2. **The account.** For a signed-in person, "Allow" also stores a consent of
   type `google_analytics_measurement` in the Consent Center, with the notice
   version. Withdrawing it — on the Privacy page of any device, or in the
   Consent Center — stops measurement for that account everywhere.

`google_analytics_measurement` is its own consent type. It is **not** `marketing`
(permission to send messages), **not** `advertising_measurement` (the Meta
Pixel and Google Ads), **not** `tiktok_measurement`, and not the generic
`cookie` type. Allowing Google Analytics allows none of those, and none of
those allows Google Analytics.

It is named for Google Analytics, not for "analytics", because the Consent
Center shows the name to the customer as it is, and because the site also
keeps visitor statistics of its own — Visitor Intelligence, see "Beside the
other integrations" — which this consent does not cover and which do not ask
for it. (Until 11 November the type was called `analytics_measurement`. It was
renamed before any release, so no stored record carries the old name.)

| Choice | On this device | On the account |
| --- | --- | --- |
| "Allow" (prompt or Privacy page) | recorded as allowed for this person; Google Analytics starts with the page that is open | `google_analytics_measurement` GRANTED (stored first) |
| "No thanks" (prompt) | recorded as declined; also the browser's default | nothing is stored |
| "Turn off" (Privacy page) | recorded as declined; Google Analytics is switched off; its cookies are removed | `google_analytics_measurement` REVOKED |

Further rules:

- **One question at a time.** The prompt is shown only when Google Analytics
  is switched on, it is known who is using the browser, that person has not
  answered, the page may be measured, and no other question is on the screen:
  not the Meta Pixel's, not the TikTok Pixel's, and not Visitor Intelligence's
  bar (see "Beside the other integrations" for how that last one is waited
  for).
- **On a phone the question stands above the site's bottom navigation bar**,
  and it is never taller than the screen: the notice scrolls inside it and the
  two buttons stay in view. Until the first run in a real browser at a
  phone's size (11 November 2026) both buttons lay under that bar, and on a
  phone the question could be neither answered nor closed.
- **A signed-in account is checked with the server before Google's script
  loads.** If the account's consent was withdrawn on another device, this
  device turns itself off. If it cannot be read, nothing is loaded.
- **A visitor who is not signed in** has only the device record. Purchases
  and refunds belong to accounts and are never released to such a browser.
- **Google Analytics' cookies** (`_ga`, `_ga_<stream>`, `_gid`, `_gat*`,
  `_gac_<property>`) stay in the browser only while the person using it has
  said yes. Google Ads' cookies (`_gcl_…`, `_gac_gb_…`) are not touched: they
  are kept under the advertising permission.
  They are removed on "No thanks" or "Turn off", and as soon as the browser is
  known to be used by someone who has not answered. When an admin switches
  Google Analytics off, they are removed from browsers that still hold them;
  an unreachable server is not treated as "off".
- **A new notice version asks everyone again.** The version is
  `ANALYTICS_CONSENT_NOTICE_VERSION` in
  `frontend/src/lib/analytics/noticeVersion.ts` and
  `GOOGLE_ANALYTICS_CONSENT_POLICY_VERSION` in the backend service. Raise both
  when the prompt or the Privacy Policy's "Google Analytics" section changes
  in substance.
- **The notice version is 1 and has never been shown to anyone.** Its wording
  was changed twice on 11 November 2026, each time because of something that
  had arrived on `main` (see "Beside the other integrations").
  If any environment did run an earlier build of this branch with Google
  Analytics switched on, raise the version to 2 in both places before using
  this build there.
- **The notice speaks for Google Analytics only, and by name** — "Allow Google
  Analytics?", "For Google Analytics we do not send Google…", "left out of
  Google Analytics altogether", "Google Analytics measures only what you do
  after you choose Allow", "Your answer is about Google Analytics only". The
  word "analytics" never stands alone in the prompt, in the control on the
  Privacy page or in the policy's section; tests check that. Other
  integrations have their own question and their own notice, and the site's
  own visitor statistics are called analytics too.

### Purchases and refunds: consent is prospective only

The server works out one moment for each request: **the later of** the time
the account's consent was recorded in the Consent Center (the server's clock)
and the time this device was opted in (the browser's clock). A record is
reported only if it is dated at or after that moment, at or after the moment
tracking became effective for the current Measurement ID, and within 72 hours
of now. Every one of those terms can only move the floor later; none can make
activity from before consent reportable. The 72-hour limit can only withhold:
an event not collected by a consenting browser in time is dropped, not
reported late.

## How it works

```
browser                                        server
  │  GET  /api/v1/analytics/google-analytics/config          (public, cached 30 s)
  │  ── the person chooses "Allow" ──
  │  POST /api/v1/consent-center/consents                    google_analytics_measurement GRANTED
  │  GET  /api/v1/consent-center/consents                    is the account's consent still valid?
  │  ── the page is classified; only now is Google's script requested ──
  │  gtag: consent default (all denied) → analytics_storage granted → config → page_view
  │  GET  /api/v1/analytics/google-analytics/products/screen?ids=…   before a product is named
  │  POST /api/v1/analytics/google-analytics/events/claim
  │        { measurementId, deviceConsent: { userId, grantedAt, policyVersion } }
  │                                              ├─ tracking on, and the same Measurement ID?
  │                                              ├─ this device's own opt-in, for this account, current notice?
  │                                              ├─ account consent valid, current notice?
  │                                              ├─ floor = latest of consent, activation, 72 h
  │                                              ├─ 1. which paid orders and completed refunds are there
  │                                              │     on or after the floor? (ids only)
  │                                              ├─ 2. leave out pharmacy and health orders
  │                                              ├─ 3. in one transaction: consent again, per-user
  │                                              │     advisory lock, the screened orders, drop anything
  │                                              │     already released, record the release
  │                                              └─ return what was recorded
  │  gtag: event purchase | refund  { transaction_id, value, currency, items }
```

The claim carries no event data. Anything else in the body — an event name, a
value, an order number — is rejected with `400`.

### The gate

Every browser event passes through one function
(`frontend/src/lib/analytics/tracker.ts`). It is handed to Google's tag only
when all of this holds at the moment of sending: an admin has Google Analytics
switched on; the person using this browser has said yes and, for an account,
the account-wide choice still stands; the page is not excluded and is not the
page of a pharmacy product; the event is one that may be reported from that
kind of page; and every product it names has been checked.

Measurement starts with the page that is open when somebody allows it.

Only `frontend/src/lib/analytics/gtag.ts` talks to Google's tag. It starts
Consent Mode with everything denied and grants `analytics_storage` only; it
never grants an advertising type; `send_page_view`, `allow_google_signals` and
`allow_ad_personalization_signals` are off for this property; "stop" sets
Google's documented off switch (`window['ga-disable-<ID>']`) together with
`analytics_storage` denied.

### Purchases and refunds are decided by the server

A browser can claim anything — a click on "Pay", a redirect back from a
gateway, a failed payment. So the browser never states that a purchase
happened. It asks which of its events it may report, and the server answers
from stored records only:

- **`purchase`** — an order with a paid status (PAID, PROCESSING, SHIPPED,
  OUT_FOR_DELIVERY, DELIVERED or COMPLETED) **and** a recorded payment time,
  not a demo order, never cancelled, and with no refund other than a rejected
  one.
- **`refund`** — a refund whose status is COMPLETED, for an order whose
  purchase was itself released. A refund without a purchase would subtract
  revenue that was never added.

Value, currency and line items are read from the stored order in the same
transaction that records the release. The amount and the currency stored on
the order are reported together, unchanged; a display-currency quote is never
reported as the transaction value. The transaction id is a digest of the order
id (`wmpc.<24 hex>`), never the order number or a payment reference. At most
200 lines per order and 20 events per claim.

**Released once, ever.** Each release writes one audit-log row
(`google_analytics_event_released`) in the same transaction, under a per-user
advisory lock (7316405 — this integration's own number). A refresh, a second
tab, another device, a payment retry or a replayed webhook finds the row and
gets nothing. Release is at-most-once by design: if the response is lost after
the release is recorded, that event is not reported. Under-reporting was
preferred to double-counting revenue.

**Three steps, one database connection at a time.** A claim first finds which
orders there could be (ids only), then asks the pharmacy records about them,
then releases — and each step gives its database connection back before the
next begins. Only the third step takes the lock, and only orders the second
step has cleared can be released in it; one paid in between waits for the next
claim. The account's consent is read again in the third step, so a permission
withdrawn in the meantime releases nothing. With nothing to release — the
usual answer — no lock is taken at all.

It is built this way because of a defect found by firing 40 claims at once at
a real database: the pharmacy lookup used to run inside the locked
transaction, on a second connection. With as many requests waiting behind the
lock as the pool has connections, the one holding the lock could not get its
second connection, and every request to the API — from anyone — stalled for
five seconds and then failed. See the
[verification report](google-analytics-verification.md), section 6.

A released event waits in the page (at most 40) if the visitor has just moved
into an excluded area, and is handed over from the next page that may report
it. It is not kept for whoever uses the browser next.

The browser asks when the signed-in account, its choice or the page changes,
after any successful write through the shared API client, and when the tab
comes back to the front — at most every 15 seconds, and 1.5 seconds after the
trigger. It asks only when Google's script has actually
loaded and a purchase could be handed over at that moment, so a blocked script
or a visit to an excluded page never uses up a purchase.

### Failure isolation

The browser code uses its own `fetch`, never the shared API client, so a
failed tracking request cannot trigger a token refresh or a redirect to
sign-in. Every exported function swallows its errors. Sign-up, checkout,
payment and booking code does not import it, and no order, payment, refund,
wallet, sign-up, enquiry or review service on the server knows the
integration exists (a test checks both). If Google's script is blocked,
nothing breaks.

## Beside the other integrations

Google Analytics shares nothing with the Meta Pixel and the TikTok Pixel
except the screen: only one consent question is shown at a time.

**On a phone that rule has a consequence on `main` as it stands.** The Meta
Pixel's question sits at the very bottom of the screen, under the site's
navigation bar, and cannot be answered there: in the browser run a tap on
either of its buttons landed on the navigation bar. The TikTok Pixel's question
is placed in the same way, and so was this integration's until that run. The
Google Analytics question waits for theirs — so while the Meta Pixel (or the
TikTok Pixel) is switched on, a phone user who has not answered it elsewhere
is never asked about Google Analytics, and Google Analytics measures nobody on
a phone. The same holds for Visitor Intelligence's bar where an admin has made
it need consent (below). Each is a small change in another feature's file, and
is left to that feature's owner; all three are listed in the
[review](google-analytics-security-privacy-review.md).

**Google Ads is different: it uses the same Google tag.** One queue
(`window.dataLayer`), one `gtag`, one Consent Mode state per page — under two
different permissions. Google Ads' code is not changed by this integration and
knows nothing of it; the rules that keep the two apart are all in
`frontend/src/lib/analytics/gtag.ts`:

1. **Routing.** The Google Analytics property is configured in a group of its
   own (`groups: 'wmpc_analytics'`), and every event sent for it names its
   destination (`send_to`). Google's tag delivers an event that names no
   destination to its default group — which is how Google Ads sends — so
   neither integration's events reach the other's destination.
2. **Consent.** After the page's first all-denied default, this integration
   writes one Consent Mode setting, `analytics_storage`. The three advertising
   settings are Google Ads' to grant or deny. A default that is already queued
   is not repeated.
3. **`analytics_storage` follows the analytics choice.** Google Ads writes
   that setting too — from the advertising choice, on every navigation, also
   while Google Ads is switched off. While Google Analytics is measuring, a
   command from anyone else that takes `analytics_storage` away is noticed and
   the grant is stated again: before the next thing handed over for the
   property, and in any case as soon as the code that took it away has
   finished. After 20 such answers within 10 seconds it stops answering on its
   own for that page load, so that it cannot be drawn into a loop. When Google
   Analytics is not measuring it has no say and writes nothing.
4. **Nothing global.** The page's address, referrer and title are given to
   this property's configuration and to each event, never with
   `gtag('set', …)`, which would rewrite them for Google Ads as well.
5. **The off switch does not wait for a tag of our own.** Google's tag can be
   on the page for Google Ads, on every page, and what a Google tag measures
   for is also decided in Google's own settings. While Google Analytics is
   switched on for the site and this browser, or this page, may not be
   measured, `window['ga-disable-<ID>']` is set for the configured property
   whether or not this integration ever started Google's tag: before an
   answer, after a refusal, in excluded areas, and while a product page is
   being checked. A site that has Google Analytics switched off sets nothing.

What follows for admins who use both:

- **Never enter the Google Analytics Measurement ID (`G-…`) as Google Ads'
  "Google tag ID".** Google Ads accepts it, and would then send its own events
  — product names that Google Analytics screens out, vendor ids, search terms
  as typed — to the Google Analytics property. Rule 5 stops that where Google
  Analytics may not measure; nothing in this code can stop it on a page that
  is being measured.
- **Keep the two Google tags separate in Google's settings** (do not combine
  them), and **keep "User-provided data collection" off in the Google
  Analytics property.** Google Ads can set hashed contact details on the
  shared tag under the advertising permission; a property that collects
  user-provided data would take them. Both are in the runbook.
- **Google Ads has no excluded areas and does no pharmacy screening.** Under
  the advertising permission its tag is on every page, pharmacy and
  credential pages included. That is Google Ads' behaviour on `main` and is
  not changed here; it is why this integration's notice speaks for analytics
  only. See "Decisions that need an owner".

None of this can be shown without a real property: how Google's tag itself
behaves is Google's code. The tests check what is handed to it, against a
stand-in that follows Google's documentation — in a simulated browser, and,
with Google Ads' own code switched on, in a real one. The runbook lists the
checks to make with both integrations switched on and Google's real tag.

### Visitor Intelligence: the site's own visitor statistics

Since 11 November `main` has a second thing that calls itself analytics:
Visitor Intelligence (`frontend/src/lib/visitorTracker.ts`, admin pages
"Visitor Analytics", "Who's online", "Live Visitor Map" and others). It is
WMPC's own: it sends nothing to Google and loads nothing from Google. Google
Analytics and Visitor Intelligence share **nothing** — no consent, no storage,
no setting, no table, no code beyond the two readers named below — and each
is unaware of the other. Tests pin that in both directions.

What an admin should know, because the two are easy to take for one:

| | Google Analytics (this integration) | Visitor Intelligence (on `main`, not part of this change) |
| --- | --- | --- |
| Out of the box | Off | **On** |
| Asks the visitor | Always, before anything is loaded | Only if an admin switches "consent required" on; off by default |
| Pharmacy, health, identity and personal-link pages | Left out | Not left out by anything in this change |
| Recorded where | In the Google Analytics property | In WMPC's own database |
| Figures | Only people who allowed it, only measured pages | Its own rules; the two dashboards will not agree |

So the rules on this page are Google Analytics' rules. **Switching Google
Analytics off, or a visitor refusing it, does not stop Visitor Intelligence,**
and nothing a visitor answers to one is an answer to the other.

Three things in this integration exist because of it:

1. **Its wording names Google Analytics every time.** "Left out of analytics"
   or "only what you do after Allow is measured" would be read as covering
   the site's own statistics, and would not be true. The prompt's heading is
   "Allow Google Analytics?"; Visitor Intelligence's own bar has a button that
   reads "Allow analytics".
2. **One question at a time.** Where an admin has made Visitor Intelligence
   need consent, it asks in a bar across the bottom of the page, about two
   seconds after the page appears. The Google Analytics prompt waits while
   that bar is on the screen and appears once it has been answered. Because
   the bar comes late, and nothing announces it, the prompt also waits up to
   three seconds for Visitor Intelligence's server to say whether a bar is
   coming. It does not wait when the bar was answered on this device before,
   and it stops waiting as soon as that server says that Visitor Intelligence
   is switched off or will not record this visitor.
3. **Once on the screen, the prompt stays.** If Visitor Intelligence's server
   takes longer than those three seconds, its bar can still appear while the
   prompt is open. The prompt does not step aside then: a question that
   vanishes under somebody's finger hands the tap to whatever lies beneath,
   and beneath would be "Allow analytics". The prompt lies above the bar, so
   its buttons stay reachable; both are on the screen until one is answered.

The consent type was renamed for the same reason (see "Consent").

Seen in Visitor Intelligence and left as it is — it is not this change's code
— but listed for the owner in the
[review](google-analytics-security-privacy-review.md): it is on by default and
by default asks nobody; the Privacy Policy does not describe it; and its
browser code sends the page's full address with every page view, on every
page.

## API

| Method and path | Access | Purpose |
| --- | --- | --- |
| `GET /api/v1/admin/google-analytics` | ADMIN, SUPER_ADMIN | Settings, status, last test, whether a key is stored. Also states the rule: `prospectiveConsentOnly: true`, `eventMaxAgeHours: 72` |
| `PUT /api/v1/admin/google-analytics` | ADMIN, SUPER_ADMIN | Update `{ enabled, measurementId, gtmContainerId, propertyId }` (strict: unknown keys are rejected). Changing `gtmContainerId` needs SUPER_ADMIN |
| `PUT /api/v1/admin/google-analytics/credentials` | ADMIN, SUPER_ADMIN | Store the service-account key: `{ serviceAccountJson }`. Answers with the key's status and the service account's e-mail address, never the key |
| `DELETE /api/v1/admin/google-analytics/credentials` | ADMIN, SUPER_ADMIN | Remove the stored key |
| `POST /api/v1/admin/google-analytics/test` | ADMIN, SUPER_ADMIN | Run the connection test against the saved settings and record its outcome |
| `GET /api/v1/admin/google-analytics/report?days=7\|28\|90` | ADMIN, SUPER_ADMIN | The dashboard's figures |
| `GET /api/v1/analytics/google-analytics/config` | Public | `{ enabled: false }` or `{ enabled: true, measurementId, gtmContainerId, consentVersion }`. Cached 30 s |
| `GET /api/v1/analytics/google-analytics/products/screen?ids=1,2,3` | Public | `{ restricted: [ids] }` — which of up to 100 product ids must not be named. Cached 120 s |
| `POST /api/v1/analytics/google-analytics/events/claim` | Signed-in user | Release this account's unreported purchases and refunds. Body: `{ measurementId, deviceConsent: { userId, grantedAt, policyVersion } }`, strict |

The claim answers `{ status, consent, events }`. `status` is `ok`, `disabled`,
`measurement_id_mismatch` or `consent_required`. `ok` with no events is the
normal answer when consent is in place and nothing has happened since. When
consent is missing, `consent` says why: `device_required` (this device has not
opted in, or the opt-in belongs to another account, is dated in the future or
was given under an older notice), `none`, `withdrawn` or `outdated`.

Settings errors: `400 INVALID_MEASUREMENT_ID`, `400 INVALID_GTM_CONTAINER_ID`,
`400 INVALID_PROPERTY_ID`, `400 MEASUREMENT_ID_REQUIRED`,
`403 GTM_REQUIRES_SUPER_ADMIN`. The role is read from the database at the
moment of the change, not from the access token.

The setting is stored as the platform setting `google_analytics` (category
`analytics`). The generic `PUT /api/v1/admin/settings/:key` route refuses that
key (`400 RESERVED_SETTING_KEY`) so the validation above cannot be bypassed.

**API artifact convention.** The OpenAPI document (`x-schema-derived: false`)
follows the generator's convention: every POST answers `201` with an untyped
object. The two POST handlers here answer `200`. This paragraph is the
authoritative response-code note.

## Code map

| Where | What |
| --- | --- |
| `backend/src/services/googleAnalytics.service.ts` | Settings, public configuration, product screening, the release of purchases and refunds |
| `backend/src/services/googleAnalyticsReporting.service.ts` | Service-account key, Google's Data and Admin APIs, the dashboard report, "Test connection" |
| `backend/src/controllers/{admin,analytics}.controller.ts`, `backend/src/routes/{admin,analytics}.routes.ts` | The nine operations |
| `backend/src/services/consentPrivacy.service.ts` | `google_analytics_measurement` registered as a consent type |
| `frontend/src/lib/analytics/` | Eleven files: `noticeVersion`, `config`, `consent`, `routes`, `screen`, `gtag`, `events`, `tracker`, `sync`, `observers`, `cartObserver` |
| `frontend/src/components/analytics/GoogleAnalytics.tsx` | Mounted once in `app/Providers.tsx`: the prompt, and the wiring of the observers |
| `frontend/src/components/analytics/AnalyticsPreference.tsx` | The control on the Privacy page |
| `frontend/src/components/admin/GoogleAnalyticsSettingsCard.tsx` | The admin card |
| `frontend/src/app/dashboard/admin/google-analytics/page.tsx` | The dashboard |
| `frontend/src/store/index.ts` | `cartObserverMiddleware`, after Google Ads' own middleware |
| `frontend/src/app/privacy/page.tsx` | The "Google Analytics" section of the Privacy Policy |
| `frontend/src/lib/pageRoutes.json` | The site's page list (generated): every one of its 339 patterns is classified by `routes.ts`, and a page that is not in it is not measured |

Structural rules that tests enforce (`frontend/tests/lib/googleAnalyticsSourcePins.test.ts`,
`backend/tests/googleAnalyticsConsentSeparation.test.ts`): only five files may
import the browser library; only `gtag.ts` (and Google Ads' own `tag.ts`) may
name Google's tag; no file contains a Google collection endpoint; the other
integrations' files do not mention this one; no integration reads another's
consent type or takes another's database lock.

## Known limits

- **Not run against Google.** No real property, and Google's own tag has
  never been loaded: in the tests and in the run in a real browser a stand-in
  written from Google's documentation took its place. The first real request
  to Google's reporting APIs will be the owner's "Test connection"; the first
  real event, the owner's check in DebugView.
- **One browser.** The browser run used Chromium, at a desktop's and at a
  phone's size. Safari, Firefox and a real phone — with its own safe area,
  keyboard and tracking protection — have not been tried.
- **A burst of claims from one account uses database connections while it
  lasts.** Claims for the same account are answered one after the other; each
  one that is waiting its turn holds a connection. They are short (40 at once
  were answered in about a second and a half on a development machine, and another
  person's request during the burst in half a second), and the API's general
  rate limit applies, but a signed-in account can slow the API down for the
  length of such a burst. The Meta Pixel's and the TikTok Pixel's claims work
  the same way.
- **The pharmacy check is a look at one moment.** An order is released if, at
  the time of the claim, the pharmacy holds no fulfilment record for it and no
  medicine record for any product in it. A record created later does not take
  a released purchase back.
- **Google's own page-change tracking must be off.** GA4's Enhanced
  measurement has an option "Page changes based on browser history events".
  While it is on, Google's tag records a page view of its own on every in-site
  navigation, with the browser's full address — which this code cannot clean
  or stop. "Test connection" reports whether it is on; the runbook says where
  to switch it off.
- **On a phone, Google Analytics depends on other features' questions being
  answerable — and on `main` three of them are not.** See "Beside the other
  integrations". With the Meta Pixel and the TikTok Pixel off and Visitor
  Intelligence not asking for consent — the state `main` is delivered in —
  nothing stands in the way.
- **The wait for Visitor Intelligence's bar is a guess about its server.** The
  prompt gives that server three seconds to say that a bar is coming. If it
  takes longer, both questions can be on the screen together (the prompt
  above the bar). Visitor Intelligence announces nothing, so its state is
  looked at twice a second while the prompt is waiting or open. And where
  Visitor Intelligence records without asking — the default — everybody who
  has not answered sees the prompt three seconds later than before.
- **Consent Mode is shared with Google Ads.** While advertising is refused and
  analytics allowed, `analytics_storage` is taken away and restored on every
  navigation. What Google's tag does in that instant cannot be observed from
  here.
- **The off switch is toggled at run time.** Google documents
  `ga-disable-<ID>` as something to set before its tag is called. That it is
  honoured when set later is to be confirmed in a browser.
- **Search terms** are filtered by pattern (email addresses, runs of seven or
  more digits). Free text that identifies somebody in another way would be
  reported.
- **Cookie removal** covers the site's own host and its parent domains.
  Removal on the site's own host was seen in a real browser's cookie store;
  removal on parent domains could not be exercised, because the site under
  test had no parent domain.
- **A cart line does not record its currency.** It is taken from the product
  as last seen on this browser (500 products, for the session); when it is not
  known, the event goes without value, currency and prices.
- **One page, one property.** After the site is pointed at another Measurement
  ID, a page that already started the earlier one sends nothing more until it
  is reloaded. A change of settings reaches open tabs within 30 seconds of a
  page load, or when a tab comes back to the front after 5 minutes.
- **Tag Manager mode** hands events to the container as data-layer objects.
  Routing and the DebugView switch are then the container's business; the
  runbook says how it must be set up.
- **Under-reporting by design:** at-most-once release; the 72-hour limit; a
  refund only after its purchase was reported; a sign-in that completes on a
  credential page (the return page of "Sign in with Google", for one) is
  reported from the next page that may be measured, if one follows within two
  minutes; a sign-in on a staff, health, identity or operator page is never
  reported.

## Decisions that need an owner

1. **The consent wording** — the prompt and the Privacy Policy's "Google
   Analytics" section. Not approved. Notice version 1.
2. **The feature-freeze exception** —
   `docs/ops/owner-tickets/FF-2026-11-11-google-analytics.md`.
3. **`analytics_storage` under the advertising permission.** Google Ads grants
   it when a person allows *advertising*, if its own "analytics_storage" box
   is ticked (the default on `main`). A person who refused analytics and
   allowed advertising therefore has `analytics_storage` granted on the shared
   tag. This integration keeps its own property switched off for that person
   and does not overrule Google Ads' setting. Either untick that box when
   Google Analytics is in use, or decide that the setting should follow the
   analytics choice alone — which is a change to Google Ads' code.
4. **Google Ads on excluded pages.** See "Beside the other integrations".
   Whether Google Ads should observe the same excluded areas and the same
   pharmacy screening is a decision about that integration.
5. **Who may see the dashboard.** ADMIN and SUPER_ADMIN, like the settings.
6. **Settings in Google Analytics itself** — data retention, Google signals,
   user-provided data, the linked products. They decide what Google does with
   what it receives, and are not in this repository. The runbook lists them.
7. **Two things called analytics.** Visitor Intelligence arrived on `main`
   while this was being built; it is on by default, by default asks nobody,
   records the pages this integration leaves out, and is not described in the
   Privacy Policy. This integration now says "Google Analytics" wherever it
   said "analytics" and keeps the two questions apart, but it cannot make the
   site's privacy statement complete. What the Privacy Policy says about the
   site's own statistics, whether they should observe the same excluded
   areas, and whether a visitor should be asked once for both, are decisions
   about Visitor Intelligence and about the site as a whole.

## Verification status

See [the verification report](google-analytics-verification.md). In short:

- the code is covered by tests that were themselves checked by deliberately
  breaking the code;
- the server's rules were run against a real API and a real PostgreSQL, which
  found two defects the tests could not;
- the website was run in a real browser against that API, with a stand-in for
  Google's tag, which found a third: on a phone the question could not be
  answered;
- in that browser Google Ads' own code was switched on beside it, and the two
  stayed apart on the shared tag in every combination of the two permissions;
- every test that fails on this branch also fails on `main`, with the same
  message;
- nothing has been confirmed against Google, and nobody but the author has
  reviewed it.
