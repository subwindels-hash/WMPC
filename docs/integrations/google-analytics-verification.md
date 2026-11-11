# Google Analytics 4 — verification report

What was checked for the Google Analytics 4 integration, how, and with what
result. Every number on this page is from a run made on 11 November 2026 on
the code as it is on this branch, with `main` at `46a92f0` merged in. Read
with the [integration guide](google-analytics.md), the
[security and privacy review](google-analytics-security-privacy-review.md),
the [baseline failures](google-analytics-baseline-failures.md) and the
[console runbook](google-analytics-console-runbook.md).

## Result

| Check | Result |
| --- | --- |
| Tests written for this change, backend | 398 of 398 pass |
| Tests written for this change, website | 895 of 895 pass |
| Deliberate-break check | 735 of 735 deliberate changes to the code were caught by a failing test |
| Beside Google Ads' own code from `main`, on one Google tag | 56 of 56 pass — against a stand-in for Google's tag |
| Whole backend test suite | 5,735 pass, 32 fail. The same 32 tests fail on `main`. No new failure; three that fail on `main` pass here |
| Whole website test suite | 3,104 pass, 18 fail. The same 18 tests fail on `main`. No new failure |
| Website type check, lint, production build | Pass |
| Backend lint | Pass |
| Backend type check | One error in the whole backend. It is on `main`, in a file this change does not touch. No other error, on either side |
| Checks run by CI (22 scripts) | 16 pass, 6 fail. The same 6 fail on `main`, which fails 2 more |
| GitHub Actions | No signal: every job stops within seconds because of an account billing problem, before any code runs |
| Real database | **NOT YET RUN.** The server's rules were tested with the database replaced by a stand-in |
| Real browser | **NOT YET RUN.** The website's code was tested in a simulated browser (jsdom) |
| Google: a real property, Google's real tag, Google's real reporting API | **NOT RUN.** Cannot be done from the development environment. Release condition: the [console runbook](google-analytics-console-runbook.md) |
| Independent review | **NOT DONE.** Everything on this page was written and run by the author of the change |

**Everything above the last four rows was checked against stand-ins.** No
request has been made to Google, no page has been opened in a browser, and no
query has been sent to PostgreSQL. The tests show what WMPC hands to Google's
tag and what it asks of Google's reporting API; they show nothing about what
Google's tag then does or what Google records. A passing test here is not
evidence for any step of the runbook and must not be filed as such.

This integration is **not approved for production**. What is still needed is
in section 4.

## 1. The tests written for this change

| File | Tests | What it covers |
| --- | ---: | --- |
| `backend/tests/googleAnalytics.service.test.ts` | 134 | Settings are off until an admin switches them on, and fail closed; what an admin may save; who may set a Tag Manager container (decided from the database, not from the access token); a status that never overstates the connection; what an anonymous browser can learn; the checks that come before any customer record is read; the account's own consent; a purchase is a verified payment, from stored records; nothing personal or internal leaves the server; only activity after consent, after activation and recent enough; each event released once; refunds; pharmacy and healthcare purchases never reported; which products a browser must not name |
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

Backend: 398 tests in 5 files. Website: 892 tests in 18 files, and 3 in the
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
| Server code | 3 | 50 | 50 |

Every list was run again in full after the last change to the code it tests.
The lists, the tool and the output of each run are in the
[evidence folder](evidence/google-analytics/README.md), which also says what
the first runs found: of the 610 changes first tried on the website code, 72
went unnoticed. 62 tests were added, eight conditions that did nothing were
removed from the code, and four entries were dropped because the changed code
behaved exactly like the original.

Limits of this check:

- It covers the browser library, the components, and three server rules
  (consent separation, pharmacy screening, the legal pages in the assistant's
  snapshot). **The two backend services have no list in the folder.** They
  were checked the same way while they were written — 138 changes, five
  missed at first — but those lists were not kept, so that figure cannot be
  reproduced and is not counted here.
- The changes are hand-written, by the author of the code. They are the
  mistakes the author thought of.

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

56 of 56 pass. On its first run 7 of its then 36 tests failed for a real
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

## 4. What has not been run

| Not run | What it leaves open | How it gets closed |
| --- | --- | --- |
| **Google's tag and a real property** | Everything in the table of section 3; whether Google's own automatic events are off; what Google's reports show | Runbook parts 1 to 12, on staging, with a test property |
| **Google's reporting API** | The request and response shapes were written from Google's published documentation and exercised against a local stand-in. The first real request will be the owner's "Test connection" | Runbook 3.3 to 3.5 and 12.4 |
| **A real browser** | The components and the library ran in jsdom. Layout, the real cookie jar (removal on parent domains in particular), and the order in which a real browser runs scripts have not been seen | Runbook parts 4 to 9. Before that, a run in a headless browser against the local API and database, with a stand-in for Google's tag — as was done for the Meta Pixel — would show everything but Google's part. Not yet done |
| **A real database** | Every server rule was tested with the database replaced by a stand-in that returns what the test gives it. That purchases and refunds are released **at most once** rests on a PostgreSQL lock per user and on reading the release records inside the same transaction; neither has run against PostgreSQL, and no test sends many requests at the same instant. The queries themselves have never been executed, and neither have the database's row-level-security rules been applied to them | The repository can start a local PostgreSQL (`npm run db:local` in `backend/`). A run of the claim against it, and a race check as was done for the Meta Pixel (40 requests at the same instant), are not yet done. Runbook 7.5 and 11.3 show single cases |
| **Tag Manager mode** | Only what WMPC hands to the container | Runbook part 10, and only if a container will be used |
| **Hosted CI** | No job has run for this branch | The account's billing; then the comparison in section 5 can be repeated there |
| **Independent review** | Code, tests, deliberate-break lists and these documents have one author | A second person |

Results of the runbook are to be recorded here when it has been run:

| Runbook part | Run on | By | Build | Result |
| --- | --- | --- | --- | --- |
| 1 to 12 | — | — | — | Not yet run |

## 5. Whole test suites, compared with `main`

Both sides were run in full on the same machine, one after the other: this
branch, and a second checkout of `main` at `46a92f0`.

| | Files | Tests | Passed | Failed | Not run |
| --- | ---: | ---: | ---: | ---: | ---: |
| Backend, `main` | 512 | 6,730 | 5,334 | 35 | 1,361 |
| Backend, this branch | 517 | 7,128 | 5,735 | 32 | 1,361 |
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

## 6. Static checks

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

## 7. Things noticed along the way

1. **`main` moved twice during the work**: the TikTok Pixel, then Google Ads.
   Git reported the textual conflicts. It did not report that two
   integrations had chosen the same database lock number, that two consent
   questions could now be on screen at once, or that Google Ads writes to the
   same Google tag. Those were found by looking for them, and by the test in
   section 3. The twelve defects found and fixed are in the review.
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

## 8. How to repeat this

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

For the comparison with `main`: a second checkout of `main` beside this one
(`git worktree add`), the same commands in it, and the two result files
compared test by test — by file, name and first line of the failure message.
While a deliberate-break list runs, run nothing else in that package: the
source file under test is changed on disk for the length of each run.
