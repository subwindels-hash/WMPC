# Google Analytics 4 — verification report

What was checked for the Google Analytics 4 integration, how, and with what
result. Every number on this page is from a run made on 11 November 2026 on
the code as it is on this branch, with `main` at `46a92f0` merged in. The
backend numbers are from runs made after the last change to the backend that
day (the two defects in sections 4 and 5). Read
with the [integration guide](google-analytics.md), the
[security and privacy review](google-analytics-security-privacy-review.md),
the [baseline failures](google-analytics-baseline-failures.md) and the
[console runbook](google-analytics-console-runbook.md).

## Result

| Check | Result |
| --- | --- |
| Tests written for this change, backend | 423 of 423 pass |
| Tests written for this change, website | 895 of 895 pass |
| Deliberate-break check | 756 of 756 deliberate changes to the code were caught by a failing test |
| Beside Google Ads' own code from `main`, on one Google tag | 56 of 56 pass — against a stand-in for Google's tag |
| Real API, real PostgreSQL | 112 of 112 checks pass. **It found two defects first** (sections 4 and 5), both fixed. Google was not involved: a local stand-in answered for its reporting API |
| Race check: 40 claims at the same instant, real API and database | 24 of 24 checks pass: each purchase handed out once, none from before consent, other people's requests still served |
| Whole backend test suite | 5,760 pass, 32 fail. The same 32 tests fail on `main`. No new failure; three that fail on `main` pass here |
| Whole website test suite | 3,104 pass, 18 fail. The same 18 tests fail on `main`. No new failure |
| Website type check, lint, production build | Pass |
| Backend lint | Pass |
| Backend type check | One error in the whole backend. It is on `main`, in a file this change does not touch. No other error, on either side |
| Checks run by CI (22 scripts) | 16 pass, 6 fail. The same 6 fail on `main`, which fails 2 more |
| GitHub Actions | No signal: every job stops within seconds because of an account billing problem, before any code runs |
| Real browser | **NOT YET RUN.** The website's code was tested in a simulated browser (jsdom) |
| Google: a real property, Google's real tag, Google's real reporting API | **NOT RUN.** Cannot be done from the development environment. Release condition: the [console runbook](google-analytics-console-runbook.md) |
| Independent review | **NOT DONE.** Everything on this page was written and run by the author of the change |

**Nothing on this page was checked against Google.** No request has been made
to Google and no page has been opened in a browser. The tests and the
database run show what WMPC hands to Google's tag and what it asks of Google's
reporting API; they show nothing about what Google's tag then does or what
Google records. A passing check here is not evidence for any step of the
runbook and must not be filed as such.

One thing to read before the rest: **the two most serious defects of this
change were found on the last day, by the first run against a real database —
after every test and all 735 deliberate breaks of that morning had passed.** One stalled the
whole API when one account's claims arrived together. The other would have
reported pharmacy purchases to Google without any error if the database had
been set up slightly differently. Both are fixed, and both now have tests and
a control run. They are also the reason the remaining rows above matter: a
real browser, Google's real tag and an independent reviewer have not looked at
this yet.

This integration is **not approved for production**. What is still needed is
in section 6.

## 1. The tests written for this change

| File | Tests | What it covers |
| --- | ---: | --- |
| `backend/tests/googleAnalytics.service.test.ts` | 159 | Settings are off until an admin switches them on, and fail closed; what an admin may save; who may set a Tag Manager container (decided from the database, not from the access token); a status that never overstates the connection; what an anonymous browser can learn; the checks that come before any customer record is read; the account's own consent; a purchase is a verified payment, from stored records; nothing personal or internal leaves the server; only activity after consent, after activation and recent enough; each event released once, in three steps that never hold two database connections at a time; refunds; pharmacy and healthcare purchases never reported, and "nothing found" accepted only from a lookup the database confirms can see every tenant; which products a browser must not name |
| `backend/tests/googleAnalyticsReporting.service.test.ts` | 116 | The uploaded key file; the key is stored write-only; where requests may go; signing in to Google as the service account, with the read-only scope; Google's errors mapped to WMPC's own codes; the reports; "Test connection" reporting how far the connection really goes; Google's own page-change tracking being on |
| `backend/tests/googleAnalytics.http.test.ts` | 108 | The nine operations over HTTP: who is let in; strict request bodies; the generic settings route cannot be used to get round the validated one; the key is write-only; "Test connection" and the reports; the public and customer endpoints; a source scan showing that nothing else in the backend was given a way to send data to Google Analytics |
| `backend/tests/googleAnalyticsConsentSeparation.test.ts` | 31 | Analytics is a consent of its own. Runs the real campaign code for email, SMS, push, WhatsApp and in-app for an account that allowed only analytics: every one refuses. The reverse: a marketing or advertising consent releases nothing to Google Analytics. No measurement integration reads another's consent type or takes another's database lock (the Meta Pixel, the TikTok Pixel and Google Ads are included) |
| `backend/tests/assistantLegalPagesComplete.test.ts` | 9 | The assistant's snapshot of the site keeps the Privacy Policy and the other legal pages whole, and the generator refuses to write a cut one |
| `frontend/tests/lib/googleAnalyticsRoutes.test.ts` | 79 | Every one of the site's 328 page patterns is classified; excluded areas; an unknown address is refused; what an address is reduced to; referrer; search terms; page titles |
| `frontend/tests/lib/googleAnalyticsConfig.test.ts` | 79 | Identifier formats; reading the public configuration; anything malformed counts as "off" |
| `frontend/tests/lib/googleAnalyticsConsent.test.ts`, `googleAnalyticsConsentVersion.test.ts` | 35, 9 | The choice per person and per device; that it is not the advertising choice; a changed notice invalidates earlier answers |
| `frontend/tests/lib/googleAnalyticsEvents.test.ts` | 55 | The eighteen events and their parameters; items, value and currency; nothing that identifies a person |
| `frontend/tests/lib/googleAnalyticsScreen.test.ts` | 26 | Product screening against the pharmacy records; "not known" counts as "do not report" |
| `frontend/tests/lib/googleAnalyticsObservers.test.ts` | 50 | Which API calls, clicks and cart changes become events |
| `frontend/tests/lib/googleAnalyticsTag.test.ts` | 54 | The only module that talks to Google's tag: loading, Consent Mode, sending, stopping, the off switch, cookies, DebugView, Tag Manager mode |
| `frontend/tests/lib/googleAnalyticsTracker.test.ts`, `…TrackerFailClosed.test.ts`, `…TrackerRouteGuards.test.ts` | 142, 8, 17 | The gate every event passes: nothing unless everything allows it; page views; excluded areas; the end of consent; each event; what happens when a check itself fails |
| `frontend/tests/lib/googleAnalyticsSync.test.ts`, `…SyncGuards.test.ts` | 81, 15 | The account's consent; purchases and refunds released by the server; never asking for a release that cannot be sent at once; another person taking over the browser mid-request |
| `frontend/tests/lib/googleAnalyticsSourcePins.test.ts` | 26 | Source scans: one file names Google's tag, and nothing in the website names Google's collection endpoints; Google's script is added by address only; no user id, user properties or user data are set; cookies are touched in one place; the library has its own requests and its own storage; no page or business component measures anything itself |
| `frontend/tests/lib/googleAnalyticsBesideGoogleAds.test.tsx` | 56 | Section 3 |
| `frontend/tests/components/GoogleAnalytics.test.tsx` | 75 | The prompt; one question at a time beside the Meta Pixel's and the TikTok Pixel's; each person asked for themselves; the Privacy page control; the Privacy Policy states the same rules as the prompt, word for word |
| `frontend/tests/components/GoogleAnalyticsSettingsCard.test.tsx` | 62 | The admin card |
| `frontend/tests/components/GoogleAnalyticsDashboard.test.tsx` | 23 | The reports page |
| `frontend/tests/components/DashboardPageMountSweep.test.tsx` | 3 of 156 | The reports page added to the existing sweep of dashboard pages |

Backend: 423 tests in 5 files. Website: 892 tests in 18 files, and 3 in the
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
| Website code | 10 | 685 | 685 |
| Server code | 4 | 71 | 71 |

Every list was run again in full after the last change to the code it tests.
The lists, the tool and the output of each run are in the
[evidence folder](evidence/google-analytics/README.md), which also says what
the first runs found: of the 610 changes first tried on the website code, 72
went unnoticed. 62 tests were added, eight conditions that did nothing were
removed from the code, and four entries were dropped because the changed code
behaved exactly like the original.

Limits of this check:

- It covers the browser library, the components, and four server rules
  (consent separation, pharmacy screening, the three steps of a claim, the
  legal pages in the assistant's snapshot). **The rest of the two backend
  services — settings, the reporting service — has no list in the folder.**
  They were checked the same way while they were written — 138 changes, five
  missed at first — but those lists were not kept, so that figure cannot be
  reproduced and is not counted here.
- The changes are hand-written, by the author of the code. They are the
  mistakes the author thought of. **Neither defect in sections 4 and 5 was
  among them**: both lie in how the code meets a real database, which the
  tests replace with a stand-in. A list of deliberate breaks measures the
  tests against the code; it says nothing about what the tests leave out.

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

**What this cannot show.** Google's tag is Google's code and was not loaded.
The test reads the queue with a model of Google's tag written from Google's
documentation. The model is an assumption, and these are the things it
assumes:

| Assumed of Google's tag | Confirmed by runbook step |
| --- | --- |
| A destination configured with `groups` is in those groups only; an event with `send_to` goes only where it names; an event without goes to the `default` group only | 9.5, 1.4 |
| A consent `update` outranks a `default`, and consent is read at the moment each command is processed, so a grant restated just before a command applies to it. (A second reading, "the latest command wins", was also run: same result) | 9.1, 9.2 |
| `window['ga-disable-<ID>']` is honoured when it is set after the tag has loaded, and stops the cookieless pings of Consent Mode as well | 4.2, 4.4, 5.5, 9.3 |
| With `send_page_view: false` the tag sends no page view of its own, and uses the address, referrer and title it is given instead of the browser's | 4.6, 5.1 to 5.4, 9.9 |
| `gtag('set', …)` is global to the queue (the reason this integration does not use it) | 9.9 |
| The names of Google Analytics' cookies | 4.4, 8.2, 11.2 |

If the first row is wrong, each integration's events are recorded in the
other's destination. If the second is wrong, page views after the first
arrive without consent. The runbook says what to do in either case.

## 4. Real API, real database

The tests in section 1 replace the database with a stand-in that returns what
the test gives it. This run does not: the API of this branch, started against
a real PostgreSQL 17 with the full schema from the repository's migrations and
its row-level security in force (the API's queries run as the unprivileged
role, as in production). No browser. Requests to Google's reporting API went
to a local stand-in.

112 checks in 11 scenarios, all pass. Run on 11 November 2026, 13:10 UTC.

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
- **The schema could not be built with the repository's own migration runner**
  — it stops on a fresh database, on `main` as well. See
  [baseline failures](google-analytics-baseline-failures.md), section 8, for
  what was done instead.

Scripts, results and how to run them:
[evidence folder](evidence/google-analytics/README.md).

## 5. Race check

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
answered in about half a second.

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
| The code as it is | 24 of 24. 40 claims in about 1.3 s; the other person's request: 0.4 s |
| The code as it was before the fix (commit `99890e1`) | 19 of 24. 30 or 31 of every 40 claims failed after 5 s; **the other person's request failed after 5.3 s** |
| Control: the per-user lock removed on purpose | 15 of 24. Purchases handed out two and four times over (24 and 48 instead of 12). So the check notices a double release, and the lock is what prevents one |

The file checksum of the server code was compared before and after each
control run.

What remains is in the guide under "Known limits": claims for one account are
answered one after the other, and each one waiting holds a connection for that
long.

## 6. What has not been run

| Not run | What it leaves open | How it gets closed |
| --- | --- | --- |
| **Google's tag and a real property** | Everything in the table of section 3; whether Google's own automatic events are off; what Google's reports show | Runbook parts 1 to 12, on staging, with a test property |
| **Google's reporting API** | The request and response shapes were written from Google's published documentation and exercised against a local stand-in. The first real request will be the owner's "Test connection" | Runbook 3.3 to 3.5 and 12.4 |
| **A real browser** | The components and the library ran in jsdom. Layout, the real cookie jar (removal on parent domains in particular), and the order in which a real browser runs scripts have not been seen | Runbook parts 4 to 9. Before that, a run in a headless browser against the local API and database, with a stand-in for Google's tag — as was done for the Meta Pixel — would show everything but Google's part. Not yet done |
| **A production-like database** | Sections 4 and 5 used a development database: one machine, a pool of ten connections, two tenants, seconds between "before" and "after". The repository's own database tests (1,361, which need a live PostgreSQL) were not run; none belongs to this change. Nothing was run under load from many accounts at once | Staging; runbook 7.5 and 11.3; the CI job that runs against PostgreSQL, once CI runs |
| **Payments** | Orders were written into the database as paid. That a real payment sets the fields the claim relies on is taken from the payment code, not observed | Runbook part 7 |
| **Tag Manager mode** | Only what WMPC hands to the container | Runbook part 10, and only if a container will be used |
| **Hosted CI** | No job has run for this branch | The account's billing; then the comparison in section 7 can be repeated there |
| **Independent review** | Code, tests, deliberate-break lists and these documents have one author | A second person |

Results of the runbook are to be recorded here when it has been run:

| Runbook part | Run on | By | Build | Result |
| --- | --- | --- | --- | --- |
| 1 to 12 | — | — | — | Not yet run |

## 7. Whole test suites, compared with `main`

Both sides were run in full on the same machine: this branch, and a second
checkout of `main` at `46a92f0`. The backend suite was run again on this
branch after the fixes of sections 4 and 5; the website's code has not changed
since its run.

| | Files | Tests | Passed | Failed | Not run |
| --- | ---: | ---: | ---: | ---: | ---: |
| Backend, `main` | 512 | 6,730 | 5,334 | 35 | 1,361 |
| Backend, this branch | 517 | 7,153 | 5,760 | 32 | 1,361 |
| Website, `main` | 194 | 2,227 | 2,209 | 18 | 0 |
| Website, this branch | 212 | 3,122 | 3,104 | 18 | 0 |

- Backend: the same 32 tests fail on both sides; 29 with the same message
  word for word, three with different numbers or a different checkout path
  in it. Three more fail on `main` only. The 1,361 tests not run need a live
  PostgreSQL, on both sides alike; none of them belongs to this change.
- Website: the same 18 tests fail on both sides, with the same messages.
- Not one test fails here that passes on `main`.

Each failing test, its message and its owner are in
[baseline failures](google-analytics-baseline-failures.md).

Two of the 32 are counts that this change moves by one and deliberately does
not set to the measured value, because that would sign off two additions of
another change. Both pass in full on a temporary copy with the measured
numbers; see section 2 of that page.

## 8. Static checks

| Check | Result |
| --- | --- |
| Website: `npm run typecheck` | Pass |
| Website: `npm run lint` | Pass. One warning, in `frontend/src/app/vendor/products/page.tsx`, a file this change does not touch |
| Website: `npm run build` | Pass. 343 static pages |
| Backend: `npm run lint` | Pass |
| Backend: `npm run typecheck` | Stops at one error that is on `main`. The compiler run over the whole backend in one go reports that error and no other, here (1,063 files) and on `main` (1,061) |
| Derived files — OpenAPI, GraphQL, the five SDKs, the documentation portal, the page list, the assistant's snapshot | All in step with the code: `openapi:check`, `graphql:check`, `sdk:check`, `docs-portal:check`, `routes:check` and `assistant:sources:check` pass. On `main` the SDKs and the portal are behind; this branch brings them up to date in a commit of their own |
| Governance — feature freeze, inventory | Fail, by exactly `main`'s amounts. This change's own additions (two services, one page, seven API paths, nine operations) are registered in `docs/ops/owner-tickets/FF-2026-11-11-google-analytics.md`, which is **awaiting the owner's signature** |

The API description after this change: 1,962 paths and 2,432 operations
(`main`: 1,955 and 2,423); GraphQL 1,088 queries and 1,344 mutations (`main`:
1,084 and 1,339).

## 9. Things noticed along the way

1. **`main` moved twice during the work**: the TikTok Pixel, then Google Ads.
   Git reported the textual conflicts. It did not report that two
   integrations had chosen the same database lock number, that two consent
   questions could now be on screen at once, or that Google Ads writes to the
   same Google tag. Those were found by looking for them, and by the test in
   section 3. The defects found and fixed — fourteen by now — are in the
   review.
2. **The consent wording was changed on 11 November** to speak for analytics
   only ("For analytics we do not send Google your name…"). The earlier
   wording made statements about the whole site that stopped being true when
   Google Ads was merged. The notice version stays 1: the earlier wording was
   never shown to anyone. The wording still needs the owner's approval.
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
   a purchase is reported only after this person allowed analytics on this
   device and for this account, at most once, and only within 72 hours. A
   pharmacy or health order is never reported, nor an order that contains one
   such product.
7. **Seven things were seen in Google Ads' code on `main` and left as they
   are**, because this change does not own that code. One of them: Google Ads
   has no excluded areas and no pharmacy screening in the browser. They are
   listed in the review for the owner.
8. **A fresh database cannot be built from `main` with the repository's
   migration runner.** It stops at one migration that creates tables the
   baseline migration already contains. Found when setting up section 4; not
   caused by this change and not changed by it. The CI job that runs against
   PostgreSQL starts with the same step. Details in
   [baseline failures](google-analytics-baseline-failures.md), section 8.
9. **The run against a real database was made last, and should have been made
   first.** The repository could start a real PostgreSQL all along; it was
   assumed it could not. Everything in sections 1 to 3 had passed by then,
   and the two defects that run found are the two most serious of the
   fourteen in the review.

## 10. How to repeat this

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

Sections 4 and 5 need a local PostgreSQL and a running API; the steps are in
the [evidence folder](evidence/google-analytics/README.md) under "The run
against a real database". A full run takes about twenty seconds, the race
check about fifteen.

For the comparison with `main`: a second checkout of `main` beside this one
(`git worktree add`), the same commands in it, and the two result files
compared test by test — by file, name and first line of the failure message.
While a deliberate-break list runs, run nothing else in that package: the
source file under test is changed on disk for the length of each run.
