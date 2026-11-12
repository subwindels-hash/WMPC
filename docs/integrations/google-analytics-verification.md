# Google Analytics 4 — verification report

What was checked for the Google Analytics 4 integration, how, and with what
result. Every number on this page is from a run made on 12 November 2026 on
the code as it is on this branch, with `main` at `ed6ac3b` merged in; the
runs of `main` itself, for comparison, were made the day before. `main` moved
three times while this was being built — the TikTok Pixel, Google Ads, then
Visitor Intelligence — and every check on this page was made again after the
last of them. Read with the [integration guide](google-analytics.md), the
[security and privacy review](google-analytics-security-privacy-review.md),
the [baseline failures](google-analytics-baseline-failures.md) and the
[console runbook](google-analytics-console-runbook.md).

## Result

| Check | Result |
| --- | --- |
| Tests written for this change, backend | 424 of 424 pass |
| Tests written for this change, website | 918 of 918 pass |
| Deliberate-break check | 796 of 796 deliberate changes to the code were caught by a failing test |
| Beside Google Ads' own code from `main`, on one Google tag | 56 of 56 pass — against a stand-in for Google's tag |
| Beside Visitor Intelligence's own code from `main` | 16 of 16 pass in a simulated browser; then run in a real one (below) |
| Real API, real PostgreSQL | 112 of 112 checks pass. **It found two defects first** (sections 5 and 6), both fixed. Google was not involved: a local stand-in answered for its reporting API |
| Race check: 40 claims at the same instant, real API and database | 24 of 24 checks pass: each purchase handed out once, none from before consent, other people's requests still served |
| Real browser: Chromium at a desktop's and a phone's size, the built website, the real API and database | 128 of 128 checks pass. **It found one defect first** (section 7), fixed: on a phone the question could not be answered. Google was not involved: a stand-in took the place of its tag |
| Whole backend test suite | 5,848 pass, 11 fail. The same 11 tests fail on `main`, with the same messages. No new failure |
| Whole website test suite | 3,140 pass, 18 fail. The same 18 tests fail on `main`, with the same messages. No new failure |
| Website type check, lint, production build | Pass |
| Backend lint, backend type check | Pass. No type error in the whole backend, here or on `main` |
| Checks run by CI (22 scripts) | 22 pass. On `main` 21 pass and one fails (the page list, which this branch brings up to date) |
| GitHub Actions | No signal: every job stops within seconds because of an account billing problem, before any code runs |
| Google: a real property, Google's real tag, Google's real reporting API | **NOT RUN.** Cannot be done from the development environment. Release condition: the [console runbook](google-analytics-console-runbook.md) |
| Independent review | **NOT DONE.** Everything on this page was written and run by the author of the change |

**Nothing on this page was checked against Google.** No request has been made
to Google, by a test, by the server or by a browser. The tests, the database
run and the browser run show what WMPC hands to Google's tag and what it asks
of Google's reporting API; they show nothing about what Google's tag then does
or what Google records. A passing check here is not evidence for any step of
the runbook and must not be filed as such.

One thing to read before the rest: **the three most serious defects of this
change were each found late, by the first contact with something real — after
every test and every deliberate break had passed.** Against a real database,
one account's claims arriving together stalled the whole API, and pharmacy
purchases would have been reported to Google without any error if the database
had been set up slightly differently. In a real browser at a phone's size, the
consent question could be neither answered nor closed. All three are fixed,
and each now has tests and a check that would notice it again. They are also
the reason the last two rows above matter: Google's real tag and an
independent reviewer have not looked at this yet.

This integration is **not approved for production**. What is still needed is
in section 8.

## 1. The tests written for this change

| File | Tests | What it covers |
| --- | ---: | --- |
| `backend/tests/googleAnalytics.service.test.ts` | 159 | Settings are off until an admin switches them on, and fail closed; what an admin may save; who may set a Tag Manager container (decided from the database, not from the access token); a status that never overstates the connection; what an anonymous browser can learn; the claim of purchases and refunds: consent first, once only, in three steps on one database connection at a time; pharmacy screening, and its question to the database about what it can see |
| `backend/tests/googleAnalyticsReporting.service.test.ts` | 116 | The uploaded key file; the key is stored write-only; where requests may go; signing in to Google as the service account, with the read-only scope; Google's errors mapped to WMPC's own codes; the reports; "Test connection" reporting how far the connection really got |
| `backend/tests/googleAnalytics.http.test.ts` | 108 | The nine operations over HTTP: who is let in; strict request bodies; the generic settings route cannot be used to get round the validated one; the key is write-only; "Test connection" and the reports; the public and customer endpoints; a source scan showing that no server code sends anything to Google's collection endpoints |
| `backend/tests/googleAnalyticsConsentSeparation.test.ts` | 32 | Google Analytics is a consent of its own. Runs the real campaign code for email, SMS, push, WhatsApp and in-app for an account that allowed only Google Analytics: every one refuses. The reverse: a marketing or advertising consent releases nothing to Google Analytics. No integration reads another's consent type or takes another's database lock. Visitor Intelligence's server code and this integration's do not know of each other |
| `backend/tests/assistantLegalPagesComplete.test.ts` | 9 | The assistant's snapshot of the site keeps the Privacy Policy and the other legal pages whole, and the generator refuses to write a cut one |
| `frontend/tests/lib/googleAnalyticsRoutes.test.ts` | 80 | Every one of the site's 339 page patterns is classified; excluded areas, Visitor Intelligence's eleven admin pages among them; an unknown address is refused; what an address is reduced to; referrer; search terms; page titles |
| `frontend/tests/lib/googleAnalyticsConfig.test.ts` | 79 | Identifier formats; reading the public configuration; anything malformed counts as "off" |
| `frontend/tests/lib/googleAnalyticsConsent.test.ts`, `googleAnalyticsConsentVersion.test.ts` | 35, 9 | The choice per person and per device; that it is not the advertising choice; a changed notice invalidates earlier answers |
| `frontend/tests/lib/googleAnalyticsEvents.test.ts` | 55 | The eighteen events and their parameters; items, value and currency; nothing that identifies a person |
| `frontend/tests/lib/googleAnalyticsScreen.test.ts` | 26 | Product screening against the pharmacy records; "not known" counts as "do not report" |
| `frontend/tests/lib/googleAnalyticsObservers.test.ts` | 50 | Which API calls, clicks and cart changes become events |
| `frontend/tests/lib/googleAnalyticsTag.test.ts` | 54 | The only module that talks to Google's tag: loading, Consent Mode, sending, stopping, the off switch, cookies, DebugView, Tag Manager mode |
| `frontend/tests/lib/googleAnalyticsTracker.test.ts`, `…TrackerFailClosed.test.ts`, `…TrackerRouteGuards.test.ts` | 142, 8, 17 | The gate every event passes: nothing unless everything allows it; page views; excluded areas; the end of consent; each event; what happens when a check itself fails |
| `frontend/tests/lib/googleAnalyticsSync.test.ts`, `…SyncGuards.test.ts` | 81, 15 | The account's consent; purchases and refunds released by the server; never asking for a release that cannot be sent at once; another person taking over the browser mid-request |
| `frontend/tests/lib/googleAnalyticsSourcePins.test.ts` | 29 | Source scans: one file names Google's tag, and nothing in the website names Google's collection endpoints; Google's script is added by address only; no user id, user properties or user data are set; cookies are touched in one place; the library has its own requests and its own storage; no page or business component measures anything itself; the Meta Pixel, the TikTok Pixel, Google Ads and Visitor Intelligence do not know this integration exists, and it reads from each only whether their question is on the screen |
| `frontend/tests/lib/googleAnalyticsBesideGoogleAds.test.tsx` | 56 | Section 3 |
| `frontend/tests/components/GoogleAnalytics.test.tsx` | 94 | The prompt, by name; where it stands on a phone; one question at a time beside the Meta Pixel's, the TikTok Pixel's and Visitor Intelligence's (section 4); each person asked for themselves; the Privacy page control; the Privacy Policy states the same rules as the prompt, word for word |
| `frontend/tests/components/GoogleAnalyticsSettingsCard.test.tsx` | 62 | The admin card |
| `frontend/tests/components/GoogleAnalyticsDashboard.test.tsx` | 23 | The reports page |
| `frontend/tests/components/DashboardPageMountSweep.test.tsx` | 3 of 156 | The reports page added to the existing sweep of dashboard pages |

Backend: 424 tests in 5 files. Website: 915 tests in 18 files, and 3 in the
sweep.

Run them:

```bash
cd backend && npx vitest run tests/googleAnalytics.service.test.ts tests/googleAnalyticsReporting.service.test.ts tests/googleAnalytics.http.test.ts tests/googleAnalyticsConsentSeparation.test.ts tests/assistantLegalPagesComplete.test.ts
cd frontend && npx vitest run tests/lib/googleAnalytics tests/components/GoogleAnalytics tests/components/DashboardPageMountSweep.test.tsx
```

## 2. Deliberate-break check

A test that passes says little unless it would fail when the code is wrong.
So the code was broken on purpose, one small change at a time, and the tests
were run against each broken version. A change that no test notices marks a
rule that nothing protects.

| | Lists | Changes | Caught |
| --- | ---: | ---: | ---: |
| Website code | 10 | 725 | 725 |
| Server code | 4 | 71 | 71 |

Every list was run again in full on 12 November, on the code as it is now,
one list at a time and with nothing else running.
The lists, the tool and the output of each run are in the
[evidence folder](evidence/google-analytics/README.md), which also says what
the first runs found: of the 610 changes first tried on the website code, 72
went unnoticed. 62 tests were added, eight conditions that did nothing were
removed from the code, and four entries were dropped because the changed code
behaved exactly like the original.

Forty entries were added after `main` moved for the third time and after the
browser run — the wait for Visitor Intelligence's bar, the wording by name,
where the question stands on a phone. They were first run together, and 38
were caught. One miss was a missing test, which was added: a person answering
before Visitor Intelligence's bar appears, and another person following on the
same browser. The other was an entry whose change altered nothing; it was
rewritten to make the break its name describes.

Limits of this check:

- It covers the browser library, the components, and four server rules
  (consent separation, pharmacy screening, the three steps of a claim, the
  legal pages in the assistant's snapshot). **The rest of the two backend
  services — settings, the reporting service — has no list in the folder.**
  They were checked the same way while they were written — 138 changes, five
  missed at first — but those lists were not kept, so that figure cannot be
  reproduced and is not counted here.
- The changes are hand-written, by the author of the code. They are the
  mistakes the author thought of. **None of the three defects in sections 5
  to 7 was among them.** Two lie in how the code meets a real database, which
  the tests replace with a stand-in; the third in where a box ends up on a
  real screen, which a simulated browser does not have. A list of deliberate
  breaks measures the tests against the code; it says nothing about what the
  tests leave out.
- The eight entries about where the question stands on a phone change a list
  of style names, and are caught by tests that expect those names. That shows
  the names cannot change unnoticed. That those names put the question where
  a finger can reach it is shown only by the browser run (section 7).

## 3. Beside Google Ads

Google Ads arrived on `main` while this was being built. It uses the same
Google tag on the page — one queue, one `gtag`, one Consent Mode state — under
a different permission (advertising measurement).

`frontend/tests/lib/googleAnalyticsBesideGoogleAds.test.tsx` runs Google Ads'
real component, tag module and store middleware from `main`, unchanged, next
to this integration on one queue, and checks that:

- analytics storage follows the analytics choice, although Google Ads writes
  that setting too, from the advertising choice, on every navigation;
- Google Analytics writes nothing that is Google Ads' to decide;
- neither integration's events are delivered to the other's destination;
- withdrawing one permission, or leaving a page for an excluded area, leaves
  the other integration as it was;
- the guard that restates the analytics grant cannot be drawn into a loop.

56 of 56 pass. On its first run several of its tests failed for a real
reason: every page view after the first was handed to Google's tag while
analytics storage was still denied (defect 8 in the
[review](google-analytics-security-privacy-review.md)). Defects 5 to 7 there
were found before it, by reading Google Ads' code, and 9 and 10 after it,
while the documentation was being written. None of the six was found by a
test of this integration's own code: that code did what it was written to do.

The browser run (section 7) then ran both in a real browser, on one stand-in
for Google's tag. With Google Ads switched off — as `main` delivers it — its
code still wrote to the shared queue on every page: updates that deny all
four consent types, analytics storage among them. On every page the last word
in the queue was this integration's grant, and every hit went out with
analytics storage granted. With Google Ads switched on (scenario B10) the two
destinations stayed apart in every combination of the two permissions.

**What this cannot show.** Google's tag is Google's code and was not loaded.
The test reads the queue with a model of Google's tag written from Google's
documentation, and so does the stand-in of the browser run. The model is an
assumption, and these are the things it assumes:

| Assumed of Google's tag | Confirmed by runbook step |
| --- | --- |
| A destination configured with `groups` is in those groups only; an event with `send_to` goes only where it names; an event without goes to the `default` group only | 9.5, 1.4 |
| A consent `update` outranks a `default`, and consent is read at the moment each command is processed, so a grant restated just before a command applies to it. (A second reading, "the latest command wins", was also run: same result) | 9.1, 9.2 |
| `window['ga-disable-<ID>']` is honoured when it is set after the tag has loaded, and stops the cookieless pings of Consent Mode as well | 4.2, 4.4, 5.5, 9.3 |
| With `send_page_view: false` the tag sends no page view of its own, and uses the address, referrer and title it is given instead of the browser's | 4.6, 5.1 to 5.4, 9.9 |
| `gtag('set', …)` is global to the queue (the reason this integration does not use it) | 9.9 |
| The names of Google Analytics' cookies | 4.4, 8.2, 11.2 |
| Consent updates that arrive before any default (Google Ads' denials, on every page) do no harm when every one of them is a denial | 4.5 |

If the first row is wrong, each integration's events are recorded in the
other's destination. If the second is wrong, page views after the first
arrive without consent. The runbook says what to do in either case.

## 4. Beside Visitor Intelligence

Visitor Intelligence — the site's own visitor statistics — reached `main` on
11 November, after everything in sections 1 to 3 had first been run. It has
nothing to do with Google. But it calls itself analytics, it can put a
question of its own on the screen (a bar with a button that reads "Allow
analytics"), and as delivered it records page visits without asking, on every
page.

The merge reported 17 textual conflicts: counts, generated files, none in
this integration's code. No test failed. What had to change was found by
reading Visitor Intelligence's code (defect 15 in the review), and each
change has tests:

| Rule | Checked by |
| --- | --- |
| Every notice names Google Analytics; "analytics" never stands alone in the prompt, the Privacy page control, the policy's section, the admin card or the reports page | `GoogleAnalytics.test.tsx`, `GoogleAnalyticsSettingsCard.test.tsx`, `GoogleAnalyticsDashboard.test.tsx`, `assistantLegalPagesComplete.test.ts` |
| One question at a time: the prompt waits while Visitor Intelligence's bar is on the screen, and until it is known that no bar is coming | 16 tests in `GoogleAnalytics.test.tsx` that run Visitor Intelligence's real tracker and bar from `main`, unchanged, beside this integration's component |
| Neither answer is the other's, in both directions; nothing is sent to the other's server | The same 16 |
| Once on the screen the prompt stays: a bar that appears late does not take it from under a finger. The next person on the browser is not asked over an open bar | The same 16 |
| The consent type is `google_analytics_measurement` | `googleAnalyticsConsentSeparation.test.ts`, `googleAnalyticsSync.test.ts`, the database run and the browser run, which read the stored record |
| The two share nothing: this integration reads two things from Visitor Intelligence (has its bar been answered here; why has its tracker stopped) in one component, touches none of its storage, and neither side's code names the other | `googleAnalyticsSourcePins.test.ts` (website), `googleAnalyticsConsentSeparation.test.ts` (server) |
| Visitor Intelligence's eleven admin pages are staff pages and are never measured | `googleAnalyticsRoutes.test.ts` |

Then the same rules were run in a real browser, with Visitor Intelligence's
real server behind it (section 7, scenario B7).

**What this cannot show.** The prompt gives Visitor Intelligence's server
three seconds to say that a bar is coming; that figure is a guess about a
server this change does not own. When the guess is wrong both questions are
on the screen together — the case the tests and the browser run force with a
slow server, to check that the prompt's buttons can still be reached. And
nothing here is a statement about Visitor Intelligence itself: what was seen
in its code is listed for the owner in the review, and was not changed.

## 5. Real API, real database

The tests in section 1 replace the database with a stand-in that returns what
the test gives it. This run does not: the API of this branch, started against
a real PostgreSQL 17 with the full schema from the repository's migrations and
its row-level security in force (the API's queries run as the unprivileged
role, as in production). No browser. Requests to Google's reporting API went
to a local stand-in.

112 checks in 11 scenarios, all pass. Run on 12 November 2026, 09:13 UTC.

| Scenario | Checks | What it shows |
| --- | ---: | --- |
| S1 Off by default | 5 | An anonymous browser is told "off" and nothing else; the screening route answers "report none"; a claim releases nothing although a paid order is waiting |
| S2 Who may configure it | 16 | 401 without a sign-in, 403 for a customer; a Universal Analytics id, a missing id, an unknown field and the generic settings route are refused and store nothing; an ADMIN cannot set a Tag Manager container, a Super Admin can; the change is in the audit log; the public answer has four fields and no more |
| S3 The key, "Test connection", the reports | 28 | The key is one encrypted vault row and appears in no answer, no setting and no audit row; the token request is signed with that key, asks for the read-only scope only, and is addressed to Google's token endpoint, not to the address written in the uploaded file; nothing sent names a person, an order or a product; the status says "connected" and not "receiving" unless activity was seen on this stream; Google's page-change tracking being on is reported and kept |
| S4 Pharmacy screening | 8 | Of three products exactly the one with a medicine record is restricted; **a medicine record belonging to another tenant is found too**; shown on the database itself: the customer's own context cannot see that record (fewer rows, no error), the screening's context can |
| S5 Consent comes first | 23 | A device opt-in without the account's consent releases nothing, and the reverse; an opt-in given by somebody else, or dated in the future, does not count; a claim that names an order, a value or a start date is refused; **orders paid before consent are not released, then or later**; one paid after is released once, with the stored value, currency and lines; a second device that opted in later gets only what was paid after its own opt-in; of eight further orders (unpaid, cancelled, demo, pharmacy, mixed, pharmacy fulfilment record, refund in progress, refund rejected) only the last is released |
| S6 Refunds | 3 | A completed refund of a reported purchase is released once, with the purchase's transaction id; a refund of a purchase that was never reported, and of a pharmacy order, is not |
| S7 Withdrawal | 4 | After withdrawal nothing is released although the device still presents its opt-in; allowing again does not release what was paid in between |
| S8 Another person | 4 | Customer B gets nothing with customer A's opt-in; advertising and marketing consent do not stand in for analytics consent |
| S9 Another Measurement ID | 5 | A browser that loaded another id is released nothing; a new property is not sent an order paid before it was configured; the stored currency is reported as stored |
| S10 What ended up in the database | 12 | The release ledger holds six rows — five purchases and one refund — none twice; none of the withheld orders has a row; every row carries the customer's tenant, the Measurement ID and the two consents it relied on, and no name, e-mail address, order number or item name; **every released order was paid on or after the consent moment written in its own row**; counted from the pharmacy's own records, no released order or refund is a pharmacy one |
| S11 Switched off | 4 | "Off" again for an anonymous browser; a claim releases nothing; removing the key deletes the vault row |

In the whole run 18 orders were created. 5 were reported. The other 13 were
not: 2 dated before a consent that could have covered them (one before the
first consent, one while it was withdrawn), 3 pharmacy orders, 4 that were not
completed sales (unpaid, cancelled, a demo order, a refund in progress), 2
paid while Google Analytics was switched off, 1 paid before the site was
pointed at another Measurement ID, and 1 of a customer who never consented.

### The defect it found: pharmacy purchases could be released without any error

A medicine record belongs to the pharmacy's tenant, not the customer's. The
database decides whose rows a query may see, and when it decides "not these"
it does not fail — it returns fewer rows. The pharmacy lookup therefore runs
in a context of its own that may see every tenant's records, and a test pins
that context.

What no test could show is what happens if the database does not honour that
context — a change to how contexts are passed, a changed policy, a role set up
differently. A control run showed it: with the lookup's right taken away on
purpose, **four pharmacy orders and refunds were released, with no error
anywhere**. The lookup found no medicine record, because it could see none,
and cleared everything.

Fixed on 11 November: before it reads a single record, the lookup asks the
database whether its transaction may see every tenant's rows, and stops unless
the answer is yes. "Nothing found" is then accepted only from a lookup the
database has confirmed. The same control run now releases nothing at all.

| Control run (server code broken on purpose) | Result |
| --- | --- |
| The lookup's right removed, and its question taken out — the code as it was | 101 of 112. **4 pharmacy orders and refunds released** |
| The lookup's right removed — the code as it is | 91 of 112. **0 released**: every claim with something to screen is refused, and the screening route answers "report none" |

This closes one way of failing open, not all of them. The question asks about
the right the policies use today. A policy changed so that even that right no
longer shows health records would again return fewer rows without an error;
scenario S4 would catch that, and only when it is run.

### What this run does not show

- **Nothing about Google.** The stand-in for the reporting API answers in the
  shape of Google's published documentation as this code expects it. That
  shape is the assumption; the stand-in cannot contradict it.
- **Orders, products and medicine records were written straight into the
  database**, because paying for an order needs a payment provider. Settings,
  the key, consent, screening and claims went through the API.
- **"Before" and "after" are seconds apart.** Enough to test a rule that
  compares times; not a test over days, and not a test of the 72-hour limit.
- **A development database.** One tenant with demo accounts, and a second
  tenant holding one medicine record. The connection pool had its default
  size of 10.

The schema was built with the repository's own migration runner. (Until `main`
moved on 11 November that runner stopped on a fresh database, and the first
runs of this section used a copy of it that stepped over the fault. `main`
has fixed it; the copy is gone, and the runs recorded here do not use it.)

Scripts, results and how to run them:
[evidence folder](evidence/google-analytics/README.md).

## 6. Race check

Many requests for the same account's purchases at the same instant: is each
purchase handed out once, and is everybody else still served?

Consent first — the account's and two devices' — then 12 orders paid, then 40
claims sent together from two sessions of the same customer. Three rounds, and
a fourth during which a request from somebody else is timed. One further order
was paid before consent. Real API, real PostgreSQL.

**24 checks, 24 pass.** In every round all 40 claims were answered normally,
exactly 12 purchases were handed out, no event twice, and the release ledger
had one row per order. The order paid before consent was never handed out, to
any of the 160 claims in the four bursts. The other person's request was
answered in under half a second.

### The defect it found: one account's claims could stall the whole API

On its first run this check failed: 30 of the 40 claims were answered with an
error, each after five seconds.

The pharmacy lookup ran inside the transaction that holds the per-user lock,
and needed a second database connection for it. Requests for the same account
wait for that lock, each holding a connection. With as many of them waiting as
the pool has connections — ten — the one holding the lock could never get its
second connection. Nothing moved until the pool gave up after five seconds.
The pool is shared: **every request to the API, from anyone, waited as long.**
Two tabs do not cause this; ten simultaneous requests from one account do,
and any signed-in customer can send them.

Fixed on 11 November: a claim now works in three steps, each on one connection
that is given back before the next begins, and the lookup runs between them
(guide, "Purchases and refunds are decided by the server"). A test counts the
connections a claim holds at once.

| Run | Result |
| --- | --- |
| The code as it is | 24 of 24. 40 claims in 1.3 to 1.6 s; the other person's request: 0.4 s |
| The code as it was before the fix (commit `99890e1`, with the consent type's present name) | 19 of 24. 30 or 31 of every 40 claims failed after 5 s; **the other person's request failed after 5.4 s** |
| Control: the per-user lock removed on purpose | 15 of 24. Purchases handed out two and three times over (24 and 36 instead of 12). So the check notices a double release, and the lock is what prevents one |

The file checksum of the server code was compared before and after each
control run.

What remains is in the guide under "Known limits": claims for one account are
answered one after the other, and each one waiting holds a connection for that
long.

## 7. Real browser

The website's tests run in a simulated browser. It has no layout — nothing in
it is above, below or on top of anything — no real cookie store and no real
navigation. This run has all three: Chromium, driven by Playwright, at a
desktop's size (1280 × 860) and a phone's (390 × 844, with touch), against a
production build of the website, the real API of this branch and a real
PostgreSQL. People act through the site's own pages: the sign-in form, the
question, the Privacy page, the admin settings card.

Google's tag was replaced by a stand-in, and every request to one of Google's
hosts was answered locally and logged, whichever code made it. Nothing reached
Google.

**128 checks, 128 pass.** Run on 12 November 2026, 09:20 to 09:25 UTC.

| Scenario | Checks | What it shows |
| --- | ---: | --- |
| C0 Control | 3 | A page that loads Google's tag unasked and lets it report by itself is noticed by the harness, with the personal data in the address it sends. Without this, "no request was seen" would prove nothing |
| B1 Before it is switched on | 7 | No request to any host of Google's tag on three pages; nothing of this integration on the page; nobody is asked |
| B2 An admin switches it on | 9 | Through the settings page. An id that is not a GA4 Measurement ID is refused. On the admin's own pages nothing is asked and nothing is requested from Google |
| B3 A visitor says "No thanks" | 9 | Asked first, by name. Before any answer: no request to Google, no cookie, no script, the property already switched off. Nobody is asked on a pharmacy page. The "no" is kept on the device, and nothing is stored on the server |
| B4 A visitor allows | 22 | Google's script is requested once, after "Allow". Analytics storage is the only consent this integration grants. Each page is reported once, with a cleaned address: a campaign tag is kept, an email address and a token in the address are not. Nothing is reported from a pharmacy page or a page opened through a personal link, and neither is named as a referrer. "Turn off" stops it at once and removes Google Analytics' cookies |
| B5 A signed-in customer | 9 | Asked for themselves; "Allow" is stored with the account and creates no other permission. An order paid before "Allow" is never released; one paid after is reported once; a pharmacy order is not reported and its product is named nowhere |
| B6 The same customer on a phone | 14 | Asked again there. **Both buttons of the question are on the screen, and a tap on each lands on it.** Three purchases, each reported once, by one device. A withdrawal on the phone reaches the laptop on its next page load, before Google's script |
| B7 Beside Visitor Intelligence | 15 | While its bar is on the screen the question is not; once the bar is answered the question appears. Neither answer is the other's. With a slow server both end up on the screen, and a tap on either button of the question still lands on that button, on a desktop and on a phone |
| B9 Beside the Meta Pixel | 5 | Its question is asked first and this one waits; "No thanks" to marketing is not an answer here |
| B10 Beside Google Ads, switched on | 14 | Google Ads' own code from `main`, so that Google's tag is on the page for two destinations under two permissions. Advertising allowed, this question still open: the Google Analytics property is switched off on that tag, not configured, and has no cookie. Both allowed: each destination in a group of its own, and neither receives the other's events; nothing from a pharmacy page reaches the Google Analytics property. Advertising allowed, "No thanks" here: the property is never configured and receives nothing. Advertising refused, "Allow" here: Google Ads' code denies analytics storage again on every page, and every page view still goes out with it allowed |
| B8 An admin switches it off | 6 | A browser that had allowed it requests nothing more, is not asked, and loses Google Analytics' cookies; the server releases nothing |
| Totals over the whole run | 15 | Every request for Google's script for the Google Analytics ID came from a browser whose user had chosen "Allow" here before it. No hit to the property names an excluded page, as address or referrer; none contains an email address, a token, an order number, the pharmacy product's name or a user id. Nothing went anywhere else except Google Ads' own events to its own destination. Six orders paid, three reported, each once |

### The defect it found: on a phone the question could not be answered

On a phone the site has a navigation bar fixed to the bottom of the screen,
drawn above everything else there. The question sat at the very bottom of the
screen too. Its two buttons were underneath the bar: on the first run, a tap
on "Allow" landed on the bar's "Categories" and a tap on "No thanks" on
"Search". The question could be neither answered nor closed, and stayed over
every page.

Every test had passed. None could have failed: where things lie on a screen
does not exist in a simulated browser.

Fixed on 11 November: where one of the site's bottom bars can be showing, the
question stands on top of it. It is never taller than the screen — the notice
scrolls inside it and the buttons stay in view. Tests now pin the style names
that do this, and the height and placement of the seven navigation components
they rely on, so a change on either side fails a test. Whether a finger
reaches the buttons is checked the only way it can be, in scenario B6: the
browser is asked what lies under the middle of each button.

That first run passed 70 of the 83 checks it then had. The other failures were
the script's own mistakes — chiefly that it expected Google's queue to be
empty until this integration wrote to it, when Google Ads' code writes to it
on every page. Its output was not kept. Three more runs followed before every
check passed; what they found was wrong in the script, not in the site.

Scenario B10 was added on 12 November: Google Ads switched on, in a real
browser, because the shared tag is where the two integrations could do each
other the most harm. Every check of it passed on its first run. That is the
one first contact in this report that found nothing.

### Seen in this run and not changed

These are recorded in the results as observations, not as checks. They are
`main`'s code:

- **On a phone, Visitor Intelligence's bar and the Meta Pixel's question
  cannot be answered**, for the reason above: taps on their buttons land on
  the navigation bar. The TikTok Pixel's question is placed the same way and
  was not run. This integration's question waits for theirs — so while one of
  them is switched on, nobody on a phone is asked about Google Analytics, and
  nobody there is measured. It fails closed; it is also not what an admin
  expects.
- **Visitor Intelligence, as delivered, stored every page visit it was sent
  without asking** — six of six in the scenario that counted.
- **Google Ads' code, switched off, writes consent updates to Google's queue
  on every page**, before anybody has set a default.
- **Google Ads has no excluded areas**: with the advertising permission its
  page view was sent from the pharmacy page too. And with advertising allowed
  and Google Analytics refused, **analytics storage on the shared tag is
  granted**, by Google Ads' own setting. The Google Analytics property is
  switched off for that person and received nothing; what the tag is told
  about consent is then Google Ads' to say (owner decision 3 in the guide).

All of these are in the review, for the owner.

### What this run does not show

- **Nothing about Google.** The stand-in follows Google's documentation as
  this integration reads it (the table in section 3). Where that reading is
  wrong, the stand-in is wrong in the same way.
- **One browser engine.** Headless Chromium. Not Safari, not Firefox, and not
  a real phone: the "phone" is Chromium in a phone-sized window with touch.
- **Orders, products and the medicine record were written straight into the
  database.** Everything a person does went through the pages.
- **The site ran on `127.0.0.1`, without TLS and without a parent domain.**
  Cookie removal on parent domains was not exercised.
- **Of Google Ads, only its page view was switched on** — no conversions, no
  enhanced conversions, no remarketing. **The TikTok Pixel's question and Tag
  Manager mode were not run.**

Scripts, results, screenshots and how to run it:
[evidence folder](evidence/google-analytics/README.md).

## 8. What has not been run

| Not run | What it leaves open | How it gets closed |
| --- | --- | --- |
| **Google's tag and a real property** | Everything in the table of section 3; whether Google's own automatic events are off; what Google's reports show | Runbook parts 1 to 12, on staging, with a test property |
| **Google's reporting API** | The request and response shapes were written from Google's published documentation and exercised against a local stand-in. The first real request will be the owner's "Test connection" | Runbook 3.3 to 3.5 and 12.4 |
| **Other browsers, and a real phone** | Section 7 used one engine. Safari and Firefox, a real phone's safe area and keyboard, and browsers that block trackers by themselves have not been seen | Runbook parts 4 to 9, in the browsers the site's visitors use; row 4.7 on a real phone |
| **Google Ads beside it, on Google's real tag** | Sections 3 and 7 ran both on stand-ins for Google's tag. What Google's tag itself does with two destinations and two permissions has not been seen | Runbook part 9 |
| **A production-like database** | Sections 5 and 6 used a development database: one machine, a pool of ten connections, two tenants, seconds between "before" and "after". The repository's own database tests (1,379, which need a live PostgreSQL) were not run; none belongs to this change. Nothing was run under load from many accounts at once | Staging; runbook 7.5 and 11.3; the CI job that runs against PostgreSQL, once CI runs |
| **Payments** | Orders were written into the database as paid. That a real payment sets the fields the claim relies on is taken from the payment code, not observed | Runbook part 7 |
| **Tag Manager mode** | Only what WMPC hands to the container | Runbook part 10, and only if a container will be used |
| **Hosted CI** | Every job of every run for this pull request stopped within seconds, before any code was checked out | The account's billing; then the comparison in section 9 can be repeated there |
| **Independent review** | Code, tests, deliberate-break lists, verification scripts and these documents have one author | A second person |

Results of the runbook are to be recorded here when it has been run:

| Runbook part | Run on | By | Build | Result |
| --- | --- | --- | --- | --- |
| 1 to 12 | — | — | — | Not yet run |

## 9. Whole test suites, compared with `main`

Both sides were run in full on the same machine: this branch, and a second
checkout of `main` at `ed6ac3b`. This branch was run on 12 November, after
the last change to its code and its tests; `main` on 11 November, and it has
not moved since.

| | Files | Tests | Passed | Failed | Not run |
| --- | ---: | ---: | ---: | ---: | ---: |
| Backend, `main` | 514 | 6,814 | 5,424 | 11 | 1,379 |
| Backend, this branch | 519 | 7,238 | 5,848 | 11 | 1,379 |
| Website, `main` | 195 | 2,240 | 2,222 | 18 | 0 |
| Website, this branch | 213 | 3,158 | 3,140 | 18 | 0 |

- Backend: the same 11 tests fail on both sides, each with the same
  message word for word once the path of the checkout is set aside. The
  1,379 tests not run need a live PostgreSQL, on both sides alike;
  none of them belongs to this change.
- Website: the same 18 tests fail on both sides, with the same
  messages.
- Not one test fails here that passes on `main`.

Each failing test and its owner are in
[baseline failures](google-analytics-baseline-failures.md).

This table was longer before `main` moved for the third time: 32 backend
tests failed on both sides then, most of them counts that `main` had outgrown.
`main` has since set those right. Two of them were counts this change moves by
one; they are now `main`'s figure plus one, and pass.

## 10. Static checks

| Check | Result |
| --- | --- |
| Website: `npm run typecheck` | Pass |
| Website: `npm run lint` | Pass. One warning, in `frontend/src/app/vendor/products/page.tsx`, a file this change does not touch |
| Website: `npm run build` | Pass. 354 static pages |
| Backend: `npm run lint` | Pass |
| Backend type check | Pass. The compiler run over the whole backend in one go reports no error, here (1,067 files) or on `main` (1,065) |
| Derived files — OpenAPI, GraphQL, the five SDKs, the documentation portal, the page list, the capability matrix, the assistant's snapshot | All in step with the code: `openapi:check`, `graphql:check`, `sdk:check`, `docs-portal:check`, `routes:check`, `capability:check` and `assistant:sources:check` pass. On `main` the page list is behind by Visitor Intelligence's eleven admin pages, and `routes:check` fails there; this branch brings it up to date in a commit of its own |
| Governance — feature freeze, inventory | Pass, here and on `main`. This change's own additions (two services, one page, seven API paths, nine operations) are registered in `docs/ops/owner-tickets/FF-2026-11-11-google-analytics.md`, which is **awaiting the owner's signature** |

The API description after this change: 1,971 paths and 2,442 operations
(`main`: 1,964 and 2,433); GraphQL 1,095 queries and 1,347 mutations (`main`:
1,091 and 1,342).

## 11. Things noticed along the way

1. **`main` moved three times during the work**: the TikTok Pixel, Google Ads,
   then Visitor Intelligence. Git reported the textual conflicts. It did not
   report that two integrations had chosen the same database lock number, that
   two consent questions could now be on screen at once, that Google Ads
   writes to the same Google tag, or that a second feature now called itself
   analytics and asked with the words this one used. Those were found by
   looking for them. Once a merge was clean for the wrong reason: a count had
   the same number on both sides, for two different sets of files, and had to
   be one higher. The defects found and fixed — sixteen by now — are in the
   review.
2. **The consent wording was changed twice on 11 November**, each time because
   of something that had arrived on `main`. First to speak for this
   integration only: the earlier wording made statements about the whole site
   that stopped being true when Google Ads was merged. Then to say "Google
   Analytics" wherever it said "analytics", when Visitor Intelligence arrived.
   The consent type was renamed with it. The notice version stays 1: no
   earlier wording was ever shown to anyone. The wording still needs the
   owner's approval.
3. **There is no "Integrations" level under Admin → Settings.** The card is
   on the Settings page itself, next to the Meta Pixel's. Messages and
   documents say "Admin → Settings → Google Analytics".
4. **The deliberate-break tool changes a source file while it runs.** Stopping
   an early version of it left one file changed. That was seen in `git status`
   before anything was committed, the file was restored, and the tool now
   restores the file when it is stopped and at its next start.
5. **The first version of this change's backend service made three of the
   Meta Pixel's tests fail.** This change's code was altered. The branch
   changes no test of another integration; outside its own tests it touches
   three counts (the audit writers, the tenant-context census, the governance
   figures) and adds one page to the dashboard sweep.
6. **Fewer purchases are reported than happen.** That follows from the rules:
   a purchase is reported only after this person allowed Google Analytics on
   this device and for this account, at most once, and only within 72 hours.
   A pharmacy or health order is never reported, nor an order that contains
   one such product.
7. **Things were seen in other features' code on `main` and left as they
   are**, because this change does not own that code: seven in Google Ads,
   seven in Visitor Intelligence, one in the Meta Pixel and the TikTok Pixel.
   Among them: Google Ads has no excluded areas and no pharmacy screening in
   the browser; Visitor Intelligence is on by default, asks nobody, and is not
   in the Privacy Policy; three consent questions cannot be answered on a
   phone. They are listed in the review for the owner.
8. **Two things that were wrong on `main` while this was being built are no
   longer wrong there.** A fresh database could not be built with the
   repository's migration runner, and several counts and generated files were
   behind the code. `main` fixed both on 11 November. What is left on `main`
   is in [baseline failures](google-analytics-baseline-failures.md).
9. **The runs against real things were made last, and should have been made
   first.** The repository could start a real PostgreSQL all along, and a real
   browser could be had; both were assumed out of reach. Everything in
   sections 1 to 4 had passed by then, and what those two runs found are the
   three most serious of the sixteen defects in the review.
10. **A generated file was left behind once, and running everything again at
    the end found it.** The commit that fixed the phone defect (`7b1edec`)
    also changed a sentence on the reports page, and did not regenerate the
    assistant's snapshot of the site, which holds that page's text. From then
    until it was regenerated four commits later (`7e288c7`), one check
    (`assistant:sources:check`) and one of this change's own backend tests
    failed on this branch. This change's backend tests had not been run after
    that commit, because it touched only the website. One line; no behaviour
    was affected.

## 12. How to repeat this

```bash
# The tests of this change: section 1.

# A deliberate-break list (from the repository root)
node docs/integrations/evidence/google-analytics/scripts/mutate.mjs frontend docs/integrations/evidence/google-analytics/scripts/mutations/frontend-tag.json

# Whole suites. The backend suite needs a Redis; the repository's stand-in does.
cd backend && node scripts/miniredis.mjs &
cd backend && npx vitest run --reporter=json --outputFile=/tmp/backend.json
cd frontend && npx vitest run --reporter=json --outputFile=/tmp/frontend.json

# Static checks
cd frontend && npm run typecheck && npm run lint && npm run build
cd backend && npm run lint
cd backend && node --max-old-space-size=3200 node_modules/typescript/bin/tsc -p tsconfig.json --noEmit --incremental false
```

Sections 5 and 6 need a local PostgreSQL and a running API; section 7 needs
those, the built website and a Chromium. The steps are in the
[evidence folder](evidence/google-analytics/README.md) under "The run against
a real database" and "The run in a real browser". The database run takes
about twenty seconds, the race check about fifteen, the browser run about
five minutes after a build of about five.

For the comparison with `main`: a second checkout of `main` beside this one
(`git worktree add`), the same commands in it, and the two result files
compared test by test — by file, name and the whole failure message, with the
path of the checkout set aside. While a deliberate-break list runs, run
nothing else in that package: the source file under test is changed on disk
for the length of each run.
