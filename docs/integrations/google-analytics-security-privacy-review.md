# Google Analytics 4 — security and privacy review

Review of the Google Analytics integration as it stands on 11 November 2026,
after `main` gained the TikTok Pixel, Google Ads and Visitor Intelligence.
Written by the author of the code; **an independent review has not taken
place.** Read with the
[integration guide](google-analytics.md) and the
[verification report](google-analytics-verification.md).

## Summary

- Off by default. With it off, no page makes a request to Google on account
  of this integration, and no off switch, cookie or queue entry is set.
- With it on, Google's script is not requested and nothing is reported until
  the person using the browser has said yes — on that device, for themselves —
  and, for a signed-in account, the account-wide choice still stands.
- Google Analytics measures only what a person does after saying yes. There
  is no backfill and no setting for one.
- `google_analytics_measurement` is its own consent. It is not permission to
  send messages, not consent to advertising measurement (Meta Pixel, Google
  Ads) and not consent to the TikTok Pixel; none of those is consent to
  Google Analytics. Tests hold them apart in every direction.
- **Everything on this page is about Google Analytics, and only that.** Since
  11 November the site also keeps visitor statistics of its own (Visitor
  Intelligence, on `main`): on by default, without asking, on every page.
  This integration shares nothing with it, and its notices now say "Google
  Analytics" wherever they said "analytics" (defect 15). What the site tells
  visitors about its own statistics is not settled by this change — see
  "Seen on `main`" and the decisions at the end.
- 167 of the site's 339 pages are never measured by Google Analytics: staff
  and operator consoles,
  pharmacy and health, identity checks, and pages whose address is a
  credential. Elsewhere, the address and title Google is given are built from
  the site's own page list, never read from the browser.
- Pharmacy and health products are never named, and orders that contain one
  are never reported. Both checks fail closed — including when the database
  would silently show the check fewer records than there are (defect 14).
- A browser cannot make up a purchase, a refund, a value or a currency. Those
  come from stored records, once.
- WMPC sends Google no name, e-mail address, phone number, postal address,
  order number, payment reference or account id for analytics, and never sets
  a user id.
- One secret exists: the service-account key for the reporting dashboard. It
  is stored encrypted, is write-only, and grants read-only access.
- Google Ads, merged to `main` while this was being built, uses the same
  Google tag on the page under a different permission. Eight defects in how
  the two would have behaved together were found and fixed on this
  integration's side (below). **How Google's own tag behaves with both
  switched on has not been observed**; that is Part 9 of the
  [runbook](google-analytics-console-runbook.md) and a release condition.
- The server's rules were run against a real API and a real PostgreSQL on 11
  November. That run found the two most serious defects of the sixteen below
  (13 and 14), after every test had passed.
- The website was then run in a real browser (Chromium, at a desktop's and a
  phone's size) against the real API, with a stand-in for Google's tag. That
  run found that the question could not be answered on a phone (16). Twice,
  then, the first contact with the real thing found what the tests could not.
  A third first contact — Google Ads' own code switched on beside it in that
  browser — found nothing: the two destinations stayed apart on the stand-in
  in every combination of the two permissions.
  Read that as a statement about what has still not been looked at: Google's
  own tag, a real property, and a reviewer who did not write the code.

## What goes where

| From | To | What | When |
| --- | --- | --- | --- |
| Browser | `www.googletagmanager.com` | A request for Google's script, with the Measurement ID (or the Tag Manager container ID) | After "Allow", on a page that may be measured |
| Browser (Google's script) | Google's collection servers | The events in the guide, each with the sanitised page address, referrer and title; Google's own cookies and client id; and what any third-party script sees — IP address, user agent, language, screen size | After "Allow", while Google Analytics is not switched off for the page |
| Server | `oauth2.googleapis.com` | A signed assertion for the service account; an access token comes back | When an admin opens the dashboard or runs "Test connection" |
| Server | `analyticsdata.googleapis.com`, `analyticsadmin.googleapis.com` | Read-only report requests for the configured property; a read of the property's streams and of one Enhanced-measurement setting | Same |
| Server | Browser | The public configuration; which product ids must not be named; this account's releasable purchases and refunds | On request |

The server never sends an event to Google. There is no Measurement Protocol
integration and no API secret for one. The browser never talks to Google's
reporting API.

`allow_google_signals` and `allow_ad_personalization_signals` are set to
`false` for this property on the page. Whether Google signals, user-provided
data collection, product links or a long retention period are switched on in
the property itself is decided in Google's console (runbook, steps 1.6–1.8).

## What WMPC stores

| Where | What |
| --- | --- |
| Platform setting `google_analytics` | Switch, Measurement ID, container ID, Property ID, activation time, the last connection test's outcome. No credential |
| Secrets vault (`secret_entries`, key `google_analytics_service_account`) | The service-account key, encrypted (AES-256-GCM under `SECRETS_MASTER_KEY`) |
| Consent Center | One `google_analytics_measurement` record per account choice, with the notice version |
| Audit log | Settings changes (before and after), key changes (no key material), connection tests, and one row per released purchase or refund: the account, the record, the event, the Measurement ID, value and currency, the number of items, and the consent it relied on (the account's record, the device's opt-in time and notice version, the moment consent took effect). No item names, no personal details |
| The browser, `localStorage` | The choice per person on this device (`wmpc:analytics-measurement-consent:v1`); the DebugView switch (`wmpc:google-analytics:debug`) |
| The browser, `sessionStorage` | The currency of products seen (`wmpc:google-analytics:product-currency:v1`) |
| Server memory | Access tokens and five minutes of report answers. Never in Redis, never logged, never returned |

## Abuse cases

| # | Somebody tries to… | What stops it |
| --- | --- | --- |
| 1 | report a purchase that did not happen, or with another value | The claim accepts a Measurement ID and the device's opt-in, nothing else (strict schema; any other field is `400`). Events are derived from the caller's own stored orders in the same transaction |
| 2 | get a purchase reported twice (refresh, two tabs, two devices, replayed webhook, retried payment) | One audit-log row per release, written under a per-user advisory lock in the transaction that returns the event |
| 3 | claim another account's purchases | The claim reads `req.user`'s orders only, and the device opt-in must name the same account |
| 4 | reach back before consent by stating an early opt-in time | The floor is the later of the account's server-recorded consent and the device's stated time; a time more than five minutes in the future is refused |
| 5 | keep reporting after withdrawing on another device | The server refuses the claim (`withdrawn`), and the device turns itself off on its next page load or claim |
| 6 | put a script on every page through the Tag Manager field | Only SUPER_ADMIN may set, change or remove the container; the role is read from the database at that moment, not from the access token. Every change is audit-logged |
| 7 | bypass the validation through the generic settings route | `PUT /admin/settings/google_analytics` answers `400 RESERVED_SETTING_KEY` |
| 8 | read the service-account key | No endpoint returns it. The admin view shows the service account's e-mail address and the last four characters of the key id. Google's error text is never passed on to the browser; errors are mapped to WMPC's own codes |
| 9 | use the server to call another host with the key | Google's hosts are constants. The signed assertion's audience is always Google's real token endpoint. A stand-in address is honoured only outside production and only for a loopback address |
| 10 | inject markup through an identifier | Measurement ID, container ID and Property ID are pattern-checked on the server and again in the browser, and URL-encoded where they enter an address |
| 11 | have events sent to a property the admin has since replaced | The claim refuses a Measurement ID that is not the configured one, and a new Measurement ID starts its own clock |
| 12 | learn about other tenants' data through the claim | Orders are read in the caller's own tenant context. The pharmacy lookup runs platform-wide (a medicine record belongs to the pharmacy's tenant) but selects ids only and returns nothing but a yes or no per id |
| 13 | make the server work hard | At most 100 ids per screening request, 200 orders scanned and 20 events released per claim; the public answers are cached (30 s and 120 s). A claim holds one database connection at a time and takes no lock when there is nothing to release. What remains: many claims at once from one account are answered one after the other, each waiting one holding a connection (see "Limits that remain") |
| 16 | stall the API for everyone by sending one account's claims together | Until 11 November this worked: ten simultaneous claims from one account exhausted the connection pool (defect 13 below). Now each step of a claim gives its connection back before the next begins. Checked against a real database: 40 at once, all answered, another person's request served in about half a second |
| 14 | pass one person's "yes" on to the next person on a shared device | A choice is kept per person; an account is asked for itself; cookies are removed when someone who has not answered takes over the browser; purchases waiting in the page are dropped when permission ends |
| 15 | have the page break when tracking fails | Own `fetch` with `credentials: 'omit'`, never the shared API client; every exported function swallows its errors; observers cannot alter what they watch |

## Defects found and fixed while this was built

All were in this branch's own code or in how it met code that arrived on
`main` during the work. None reached `main`.

Number 16 was found the same way as 13 and 14: by the first contact with the
real thing — there a database, here a browser at a phone's size.

Numbers 13 and 14 were found on 11 November, by running the server against a
real database for the first time. Every test and every deliberate-break list
had passed by then: both defects lie in how the code meets a real database,
which the tests replace with a stand-in. Number 13 was in the code from the
commit that added the pharmacy lookup (`b4e71d1`).

| # | Defect | Found by | Fixed in |
| --- | --- | --- | --- |
| 1 | **Pharmacy and health purchases and products would have been reported.** The first version treated a medicine as an ordinary product and a pharmacy order as an ordinary order | Review of the data model | `b4e71d1`: orders left out on the server; the screening route; product ids screened in the browser |
| 2 | Google Analytics and the TikTok Pixel had picked the same database lock number, so a claim for one waited for the other's | Looking for identifiers both sides chose, after merging `main` | `96ae0ba` (7316405) |
| 3 | Two consent questions could be on the screen at once: this one and the TikTok Pixel's | Same merge | `96ae0ba`: one at a time |
| 4 | The assistant's snapshot of the Privacy Policy would have been cut inside the new section, so the assistant would have answered from an incomplete policy | Checking the regenerated snapshot after the merge | `bcc2b02`: legal pages are kept whole and the generator refuses to write a cut one |
| 5 | **A person who allowed analytics and refused advertising had `analytics_storage` denied again from the second page on.** Google Ads writes all four Consent Mode settings from the advertising choice on every navigation, also while it is switched off | Reading Google Ads' code after merging `main` | `f33df6a`: the guard and the restated grant |
| 6 | **Google Ads' events would have been recorded in the Google Analytics property** — product names that Google Analytics screens out, vendor ids, search terms as typed. They name no destination, and the property was in Google's default group | Same | `f33df6a`: own routing group; `send_to` on every event |
| 7 | Google Analytics gave the page with `gtag('set', …)`, which is global to the queue: Google Ads would have been handed the sanitised address as well | Same | `f33df6a`: the page is part of this property's configuration |
| 8 | The first version of the guard answered only after the current task. On a navigation, Google Analytics' own page view was handed over before that, with `analytics_storage` still denied | The test that runs Google Ads' real component beside this one | `f33df6a`: the grant is restated before each thing handed over |
| 9 | **Google's off switch did not exist until Google Analytics had started Google's tag itself.** With Google's tag on the page for Google Ads, a person who refused analytics, or a pharmacy page opened directly, had nothing between that tag and the property | Writing the documentation | `9d7ede5` |
| 10 | On the way into an excluded area, Google Analytics granted `analytics_storage` again for an instant before denying it | Same | `9d7ede5`: stop first |
| 11 | The prompt and the policy said "Nothing is loaded unless you choose Allow" and "We do not send Google your name, email address, phone number…". True of this integration; no longer true of the site once Google Ads was merged | Same | `9d7ede5`: the notice speaks for analytics only |
| 12 | The cookie cleaner's pattern also matched `_gac_gb_…`, a cookie Google's tag keeps for Google Ads under the advertising permission | Writing the runbook | `772e4fb` |
| 13 | **Ten simultaneous claims from one account stalled the whole API.** The pharmacy lookup ran inside the transaction that holds the per-user lock and needed a second database connection. Requests for the same account wait for that lock, each holding a connection; with as many waiting as the pool has connections, the lock holder could never get its second one. Every request to the API, from anyone, waited five seconds and failed. Any signed-in customer could cause it | The first run of the race check against a real database: 30 of 40 claims failed | 11 November: a claim works in three steps, one connection at a time, with the lookup between them. A test counts the connections held at once |
| 14 | **Pharmacy purchases could have been released without any error.** The database decides whose rows a query may see and answers with fewer rows, not with a failure. Had the pharmacy lookup's right to see other tenants' records not been honoured — a change to how contexts are passed, a changed policy, a differently set-up role — it would have found no medicine record and cleared every order | A control run against a real database with that right removed on purpose: four pharmacy orders and refunds were released | 11 November: the lookup first asks the database whether it may see every tenant's records and stops unless the answer is yes. The same control run now releases nothing |
| 15 | **Two questions about "analytics" could be on the screen together, and this integration's wording spoke for more than itself.** Visitor Intelligence, merged to `main` on 11 November, calls itself analytics, asks with a button that reads "Allow analytics", and by default records page visits without asking — on the pages this integration leaves out as well. Beside it, "Allow analytics?", "left out of analytics altogether" and "only what you do after you choose Allow is measured" were no longer true of the page, and the consent type shown in the Consent Center, `analytics_measurement`, read as if it covered both | Reading Visitor Intelligence's code after merging `main` — no test failed, and no conflict was reported in any of these files | 11 November: every notice names Google Analytics; the prompt waits for Visitor Intelligence's bar and never vanishes once shown; the consent type is `google_analytics_measurement` (renamed before any release) |
| 16 | **On a phone the question could be neither answered nor closed.** The site has a navigation bar fixed to the bottom of every page on phones and tablets, drawn above everything else there. The question sat at the very bottom of the screen: its two buttons were underneath that bar, and the box — more than half a phone's screen — stayed over every page | The first run in a real browser at a phone's size (11 November). No test in a simulated browser could have shown it: it has no layout | 11 November: below the wide-screen width, on a device without a mouse, the question stands on top of the bar; it is never taller than the screen, and the buttons stay in view while the notice scrolls. Checked in the browser run by where a tap on each button lands |

Three behaviours were also changed because a deliberately broken version of
the code was not caught by any test, and the right fix was to the code: an
address that cannot be classified is no page at all; if deciding what a page
may do fails, the page is excluded; and a cart or checkout event still being
screened when the visitor moves on is reported as the page it happened on.

## Limits that remain

- **Nothing has been observed against Google.** Every statement about what
  Google's tag does with what it is handed — that it routes by `groups` and
  `send_to`, that it honours `ga-disable-<ID>` set after it loaded, that it
  reads consent at the moment a command is processed — is taken from Google's
  documentation and modelled in a stand-in. The runbook exists to replace
  those assumptions with observations.
- **Loading Google's script discloses the visit to Google**: IP address, user
  agent and Google's own cookies. That is what the consent is for; it cannot
  be reduced from the site's code.
- **Google's own automatic events** (Enhanced measurement) do not pass through
  any rule here. The one that matters most, page-change tracking, is checked
  by "Test connection"; the rest are a console setting (runbook 1.3).
- **A Tag Manager container** runs whatever is published to it. Restricting
  the field to SUPER_ADMIN limits who can point the site at a container, not
  what the container's publishers do afterwards.
- **`analytics_storage` is shared.** It is one setting for the whole Google
  tag. Google Ads can grant it under the advertising permission (owner
  decision 3 in the guide). This integration keeps its own property switched
  off for a person who refused analytics; it cannot make the setting itself
  say "denied" without overruling Google Ads on every navigation.
- **Search text** is filtered by pattern only. A name typed into the search
  box is reported as a search term.
- **Real addresses of public content** (ten page kinds) are reported as they
  are, if they are at most 200 characters and contain no `@` or space. A
  storefront or article address chosen by a vendor is public content, but is
  not screened further.
- **The public screening route** tells anyone whether a product id has a
  medicine record — published or not. That a product is sold through the
  pharmacy is public for published medicines; for an unpublished record it
  discloses that the record exists. It discloses nothing about any person.
- **Claims for one account are answered one after the other**, and each one
  waiting its turn holds a database connection for that long. A signed-in
  account can therefore slow the API down for the length of a burst of its own
  claims (40 at once took about a second and a half on a development machine). The
  API's general rate limit applies; nothing here limits claims per account.
  The Meta Pixel's and the TikTok Pixel's claims work the same way. A lock
  that does not wait would remove this — a claim arriving while another for
  the same account is being answered would then get nothing — and is a
  possible change for all three.
- **The pharmacy lookup's question to the database covers the right the
  policies use today.** If a policy were changed so that even a platform-wide
  lookup no longer saw health records, the database would again return fewer
  rows without an error. Only a run against a real database shows that
  (verification report, section 5, scenario S4); no check in CI does.
- **The pharmacy lookup is a look at one moment.** A fulfilment or medicine
  record created after an order was released does not take the release back.
- **Cookie removal on parent domains** is written but could not be exercised
  in the test environment. (Removal on the site's own host was seen in a real
  browser's cookie store.)
- **Where the question is placed rests on what the site's bottom navigation
  looks like today**: 4rem tall plus the safe area, shown below a certain
  width on devices without a mouse. A test pins those facts in the seven
  navigation components, so a change there fails a test here; a new bar that
  is none of the seven would not.
- **On a phone, whether anybody is asked depends on other features.** The
  question waits for the Meta Pixel's, the TikTok Pixel's and Visitor
  Intelligence's. As `main` stands, none of those can be answered on a phone
  ("Seen on `main`", 14 and 16). While one of them is switched on, Google
  Analytics measures nobody there. It fails closed; it is also not what an
  admin expects.
- **The wait for Visitor Intelligence's bar is three seconds, and a guess.**
  If its server takes longer, both questions are on the screen together, this
  one on top; on a desktop the bar's text is partly covered until this
  question is answered.
- **The audit log grows by one row per released event**, like the other
  measurement integrations'.
- **Admins see Google's figures.** The dashboard shows aggregate reports to
  ADMIN and SUPER_ADMIN, including top page paths — which, by the rules
  above, are patterns and public addresses.

## Seen on `main`, and not changed here

These concern code this change does not own. They are recorded because they
were found while making the two integrations work side by side, and because
some of them bear on what a visitor is told.

1. **Google Ads has no excluded areas and no pharmacy screening in the
   browser.** Under the advertising permission its tag is on every page, and
   its `page_view` carries the path of pharmacy, health and credential pages;
   its cart events carry the names of pharmacy products. A test in this
   change pins that behaviour as a fact about `main`, so that it cannot change
   unnoticed. Seen in the browser run as well: with the advertising
   permission, its page view was sent from the pharmacy page, with that
   page's path.
2. **Google Ads writes Consent Mode settings on every navigation, also while
   it is switched off**, and creates the Google tag's queue on every page to
   do so. Seen in a real browser on 11 November, with Google Ads switched
   off: five such updates on the home page, each denying all four types, all
   of them queued before anybody had set a default. (This integration's
   default therefore comes after them in the queue. With every earlier update
   a denial, the order changes nothing in any reading of Consent Mode; whether
   Google's tag reports it as a fault is a runbook check.)
3. **Google Ads grants `analytics_storage` from the advertising choice** (its
   own setting, on by default). Seen in the browser run: for a person who
   allowed advertising and refused Google Analytics, analytics storage on the
   shared tag was granted. The Google Analytics property was switched off for
   that person, was never configured and received nothing.
4. **Google Ads' "Google tag ID" accepts a `G-` id** and configures it as a
   destination for everything Google Ads sends.
5. **Google Ads' database lock number (7316403) is the TikTok Pixel's.** A
   claim for one waits for the other's; nothing is lost or duplicated.
6. **The advertising question, and its control on the Privacy page, are shown
   only while the Meta Pixel is switched on**, although the same answer now
   also governs Google Ads. With the Meta Pixel off nobody can give the
   advertising permission, so Google Ads stays off for everyone: it fails
   closed, but it is not what an admin who switches Google Ads on expects.
7. **The review files for the Google Ads change (`docs/reviews/`, PR #188)
   say "NO GO — DO NOT MERGE OR DEPLOY"**, and one of them records that the
   appointment of reviewers was blocked. The change is on `main`.
8. *(Closed on `main`.)* A fresh database could not be built from `main` at
   `46a92f0` with the repository's migration runner: one migration created
   tables the baseline already contained. Found here on 11 November; `main`
   fixed it the same day (in `ed6ac3b`), and the database runs in the
   verification report now use the repository's own runner.

Visitor Intelligence — the site's own visitor statistics — reached `main` on
11 November (PR #187), after everything above was written. What follows is
what was seen in its code while making this integration sit beside it. It was
read for that purpose only; it has not been reviewed here.

9. **It is on by default and by default asks nobody.** Its migration stores a
   platform configuration with tracking on and "consent required" off. Every
   page view of every visitor is recorded from the first deployment: the
   page's path, the referring site, the device type, the country worked out
   from the IP address, and a key kept in the browser.
10. **The Privacy Policy does not describe it.** The policy's only section
    about measuring how the site is used is this integration's, which now
    says of itself that it is about Google Analytics only.
11. **It has no excluded areas.** Pharmacy and health pages, identity checks
    and pages opened from a personal link are recorded like any other. This
    integration leaves them out of Google Analytics; that says nothing about
    the site's own statistics, and the wording here no longer suggests it
    does.
12. **Its browser code sends the page's full address with every page view**
    (`pageUrl`, up to 1,000 characters), on every page — a password-reset
    link or an invoice link included. Its server code uses that field to read
    `utm_source` and, by its own account, stores nothing else of it; the path
    is sent separately. The address still travels to the server in the
    request.
13. **Its question says "Allow analytics".** Where an admin switches "consent
    required" on, a bar asks with those words and a default text that says
    "No personal identifiers are stored". This integration cannot change
    another feature's wording; it changed its own so that the two cannot be
    taken for each other (defect 15 above).
14. **On a phone its consent bar cannot be answered.** The bar sits at the
    very bottom of the screen, under the site's navigation bar; in the browser
    run a tap on "Decline" landed on "Home" and a tap on "Allow analytics" on
    "Search". Where an admin switches "consent required" on, a phone user can
    therefore never answer it — and the Google Analytics question, which
    waits for the bar, is never asked there.
15. **Its eleven admin pages were not added to the page inventory**
    (`frontend/src/lib/pageRoutes.json`), so `npm run routes:check` in
    `frontend/` fails on `main`. This branch regenerates the inventory in a
    commit of its own; the pages fall in an excluded area either way.

And one more about the Meta Pixel and the TikTok Pixel, found in the same run:

16. **On a phone the Meta Pixel's question cannot be answered either**, for
    the same reason as Visitor Intelligence's bar: a tap on "Allow" landed on
    "Categories", a tap on "No thanks" on "Search" (the Meta Pixel was
    switched on for that one scenario). The TikTok Pixel's question is placed
    with the same classes; it was not run. This integration's question was
    placed that way too until this run (defect 16 above). While one of those
    questions is open this integration waits for it, so on a phone it
    inherits their problem: nobody is asked about Google Analytics there, and
    nobody is measured.

## Decisions that need an owner

The seven listed in the [guide](google-analytics.md#decisions-that-need-an-owner):
the consent wording; the feature-freeze exception; `analytics_storage` under
the advertising permission; Google Ads on excluded pages; who may see the
dashboard; the property's own settings in Google's console; and what the site
says and does about its own visitor statistics now that there are two things
called analytics. And one more:

8. **An independent review of this change.** The Meta Pixel and TikTok Pixel
   changes each had one, and each review found release blockers. This change
   has had none.
