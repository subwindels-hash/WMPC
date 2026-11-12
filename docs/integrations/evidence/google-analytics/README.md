# Google Analytics 4 — evidence

What was run to check the Google Analytics integration, and what came out.
Everything here can be run again from a checkout; nothing needs a Google
account.

**Nothing in this folder is evidence of what Google receives or does.** No
request was made to Google. Where Google would have answered, a stand-in in
this folder did. None of it counts towards the
[console runbook](../../google-analytics-console-runbook.md), which has not
been run.

| Folder | What it holds |
|---|---|
| `scripts/mutate.mjs` | The deliberate-break tool (below). |
| `scripts/mutations/*.json` | The lists of deliberate breaks, one file per area. |
| `mutation-results/*.txt` | The output of the last full run of each list. |
| `scripts/e2e/` | The run against a real API and a real PostgreSQL, and the race check (further below). |
| `real-database/*.json` | The results of those runs, and of the control runs made against server code broken on purpose. |
| `scripts/browser/` | The run in a real browser, and the stand-in for Google's tag that it uses (last section). |
| `real-browser/` | The results of that run, its network log and its screenshots. |

## Deliberate-break check

A passing test suite says the code does what the tests ask. It does not say
the tests would notice if the code stopped doing it. To check that, each entry
in `scripts/mutations/` makes **one** small change to **one** source file — a
rule removed, a condition weakened, a value swapped — runs the tests for that
area, and puts the file back. If no test fails, the change is reported as
`MISSED`: the tests would not have noticed that defect.

```bash
# from the repository root, after `npm ci` in the package
node docs/integrations/evidence/google-analytics/scripts/mutate.mjs frontend \
  docs/integrations/evidence/google-analytics/scripts/mutations/frontend-tracker.json
```

The tool refuses to count three kinds of entry as caught: one whose text is
not found exactly once in the file (`SKIP`); one that leaves the file
unparseable (`INVALID`) — a file that cannot be parsed fails every test, which
proves nothing; and one whose test run produced no report at all (`BROKEN`:
killed, timed out or crashed). It exits 0 only when every change was caught.

While a change is applied, the original file is also kept in
`<package>/.mutation-restore.json`. Ctrl-C and `kill` put the file back at
once; after a `kill -9` the next start of the tool does. (An earlier version
could leave a source file changed when it was stopped; that happened once
during this work, and was noticed before anything was committed.)

A list quotes the source it changes, so it goes stale when that source is
rewritten. Entries had to be repaired when the tag module was rewritten, when
the tracker changed, and again when the claim was split into three steps
(five of the pharmacy list's entries). A stale entry is reported as `SKIP`,
never passed over.

### What the lists are, and are not

The changes were written by hand, by the author of the code, one for each rule
the code is meant to enforce. That makes the check as good as the list: a rule
nobody thought to break is not covered by it. It is a check of the tests
against known rules, not a proof that no defect exists.

### Result of the last full run

Every list was run again in full on 12 November 2026, on the code as it is
at the head of this branch, one list at a time and with nothing else running. The output of each run is in `mutation-results/`.

| List | Source under test | Changes | Caught |
|---|---|---:|---:|
| `frontend-tag.json` | `lib/analytics/gtag.ts` | 104 | 104 |
| `frontend-routes.json` | `lib/analytics/routes.ts` | 70 | 70 |
| `frontend-events.json` | `lib/analytics/events.ts` | 41 | 41 |
| `frontend-screen.json` | `lib/analytics/screen.ts` | 20 | 20 |
| `frontend-observers.json` | `lib/analytics/observers.ts`, `cartObserver.ts` | 57 | 57 |
| `frontend-tracker.json` | `lib/analytics/tracker.ts` | 97 | 97 |
| `frontend-sync.json` | `lib/analytics/sync.ts` | 94 | 94 |
| `frontend-consent.json` | `lib/analytics/consent.ts`, `config.ts` | 71 | 71 |
| `frontend-components.json` | `components/analytics/GoogleAnalytics.tsx`, `AnalyticsPreference.tsx` | 103 | 103 |
| `frontend-admin.json` | `components/admin/GoogleAnalyticsSettingsCard.tsx`, the dashboard page | 68 | 68 |
| `backend-consent-separation.json` | consent types, imports and database locks on the server | 16 | 16 |
| `backend-health-screening.json` | pharmacy / healthcare screening on the server, and its question to the database | 31 | 31 |
| `backend-claim-steps.json` | the three steps of a claim: one database connection at a time, the lock, the consent read again | 13 | 13 |
| `backend-legal-pages.json` | the generator of the assistant's snapshot of the legal pages | 11 | 11 |

796 changes in fourteen lists: 725 in the browser code, 71 on the server.
Every change was caught by a failing test; none was counted because a test
file could not load or a run did not finish.

The backend service and reporting code were checked the same way while they
were written (138 changes in four rounds, five of them missed at first and
caught after tests were added). Those lists were not kept; only the four
above were. That earlier figure therefore cannot be reproduced from this
folder, and is not offered as evidence. What this folder shows for the two
backend services is the 60 changes of the first three server lists above;
their other rules rest on their tests (383 in three files) without this
second check.

### What the first runs found

The numbers above are the end state. The first run of each frontend list was
not clean, and that is the useful part: of the 610 changes first tried, 72
went unnoticed. (The table below is that first round. Entries added later are
under "After `main` moved".)

| List | First run | Missed |
|---|---:|---:|
| tag | 48 of 52 | 4 |
| routes | 58 of 61 | 3 |
| events | 37 of 42 | 5 |
| screening | 16 of 20 | 4 |
| observers | 54 of 57 | 3 |
| tracker | 72 of 90 | 18 |
| sync | 81 of 96 | 15 |
| consent, configuration | 59 of 73 | 14 |
| components | 52 of 56 | 4 |
| admin screens | 61 of 63 | 2 |

Each of the 72 was dealt with in one of three ways. (The lists then changed
size: entries for removed code went, entries for new code came.)

**1. A test was missing — it was added (62).** The more important ones:

| Area | What the tests did not notice |
|---|---|
| Tag | Google's script loading while the configuration said "off" but carried a valid ID. A second script being injected when one was already on the page. The debug switch being on for any stored value. |
| Routes | A catalogue-table entry for an address that is not a page. The order in which patterns are matched (the site has only one catch-all page, so the order was never exercised). |
| Screening | A refused request being read as "nothing restricted" — the test server's refusal had an empty body, so reading it by mistake looked the same. A product the server never answered for being treated as fine. |
| Observers | A request for a product's sub-resource (reviews, …) being read as a product view. |
| Tracker | The excluded-area rule and the "no reportable address" rule each hid the other: either could be removed alone without a test failing. An event not waiting for its own page to be screened. The cart being read as "checkout started" on every page. |
| Sync | A refused request with a well-formed body being read as an answer (configuration, consent list and purchase release alike). Somebody else taking over the browser while the server was being asked. An "Allow" that takes two requests being overtaken by the withdrawal made right after it. |
| Consent, configuration | Two assertions that could not fail: they compared a field that has the same value whether the configuration is on or off. A stored record with an unreadable time hiding every other stored record. |
| Components | A late answer about the account that had just signed out switching off the visitor who followed. A second account that had also said yes being measured before its own account-wide choice was checked. The preference panel relying on another component to know whose choice to show. |
| Admin screens | A connection-test answer the screen could not read being shown as "Passed". The switch being sent as "on" whatever it showed. |

Where one rule hid another, each is now tested with the other one switched
off: `googleAnalyticsTrackerRouteGuards.test.ts` breaks the page table one way
at a time, `googleAnalyticsTrackerFailClosed.test.ts` makes the pharmacy check
itself fail, and `googleAnalyticsSyncGuards.test.ts` lets the page say "yes,
I can send" so that what stops a request is the sync's own check.

**2. The condition did nothing — it was removed from the source (8).** A
condition that can be deleted without any observable effect is not protecting
anything, and reads as if it were. Removed from the tracker: a second "is it
switched on" check (one remains, applied on every send); two options of the
product-event sender that could never take effect; a duplicate check on
waiting purchases; a clause of the kept-sign-in rule that repeated what every
hand-over checks anyway. From the sync: a separate "nobody is known yet" line
(nobody known already means no consent), and an identity check whose only
effect was to save one request in a rare race. From the configuration reader:
a clause for lists (a list has no "enabled" field).

For the same reason, two preconditions of the purchase sync that a later one
already implied were removed while its list was being written.

**3. The change truly cannot alter behaviour — the entry was dropped (2, and 2
more later).** Each for a stated reason:

| Dropped entry | Why no test can tell the difference |
|---|---|
| Events: a value reported while a currency is missing | With every currency missing, the later "is there a currency" checks remove the value and the prices anyway. |
| Consent: a failing listener breaks the choice | The browser reports a listener's error; it does not hand it back to the code that announced the change. |
| Tracker (added later): an unclassifiable page keeps its place in the referrer chain | The value is worked out again when the next page is entered. |
| Tracker (added later): a blocked page keeps its address | Nothing is sent from a page that is not open, whatever address it holds. Both safeguards are kept on purpose. |

The last two were among ten entries written for the fail-closed code that this
check itself led to (below); the other eight were caught.

### Behaviour that changed because of this check

Three things were not just untested but wrong or undecided, and were changed:

- **An address that cannot be classified is now no page at all.** Before, if
  classifying an address failed, the previous page stayed "current": anything
  the visitor did next would have been reported as happening there. Now the
  tag is switched off and nothing is sent until a page that can be classified
  is entered. The same applies to an address that is not text.
- **If deciding what a page may do fails, the page is treated as excluded.**
  Before, the failure was swallowed and the tag was left in whatever state it
  was in.
- **A cart or checkout event still being screened when the visitor moves on
  is reported as the page it happened on** (if the page they moved to may be
  measured), like every other event. Before, it was meant to be dropped, but
  no test said so and the rule was unreachable for product views.

### After `main` moved

`main` gained the TikTok Pixel and then Google Ads while this was being
built. Each merge added rules, and each rule added entries:

| What changed | Entries | First run |
|---|---|---|
| One consent question at a time, beside the TikTok Pixel's (`components`) | 56 → 68 | all caught |
| No integration takes another's database lock or consent type (`backend-consent-separation`) | 11 → 16 | all caught |
| The assistant's snapshot keeps legal pages whole (`backend-legal-pages`, new) | 11 | all caught |
| The Google tag shared with Google Ads: routing, consent writes, the guard, no global `set` (`tag`, rewritten) | 52 → 98 | 97 of 98 |
| The off switch without a tag of our own; stop before the page is replaced (`tag`, `tracker`) | 98 → 103, 93 → 97 | all caught |
| Google Ads' campaign cookie left alone (`tag`) | 103 → 104 | caught |

The one miss: the guard not being put on a queue that replaced the first one.
The test for it asserted the last `analytics_storage` update, which was
"granted" with or without the guard; it now asserts the command that
answered the denial.

More telling than the lists was a test that was not derived from the code at
all: `tests/lib/googleAnalyticsBesideGoogleAds.test.tsx` runs Google Ads'
real component, tag module and store middleware from `main` on the same
queue as this integration, and reads the queue the way Google's
documentation says Google's tag does. On its first run several of its tests
failed for a real reason: every page view after the first was handed over
while `analytics_storage` was still denied. (Others failed through mistakes in
the test itself; the exact counts of that first run were not kept.) No
deliberate change to this integration's own code could have shown that,
because the code did what it was written to do. The stand-in for Google's tag
in that file is an assumption about Google's code, and is listed as such in
the [verification report](../../google-analytics-verification.md).

### After the run against a real database

That run (next section) found two defects on 11 November. Neither could have
been found by a deliberate change to the code, for the same reason: the tests
ran the code against a stand-in for the database, and the stand-in did what
the tests told it to.

| What changed | Entries | First run |
|---|---|---|
| A claim in three steps, one database connection at a time (`backend-claim-steps`, new) | 12, then 13 | 11 of 12 |
| The pharmacy lookup asks the database whether it can see every tenant's records; the release reads only screened orders (`backend-health-screening`) | 23 → 31 | all caught |

The one miss: the first step looking at only the latest refunded order. No
test had more than one refunded order in a claim. One was added.

The thirteenth entry was written later, together with the assertion that
catches it (the release stops asking the database once nothing is left after
the lock). It was never run without that assertion, so it says nothing about
what the tests noticed before.

Two conditions that did nothing were removed from the new code before the
lists were run: a second "is there exactly one row" beside the check of the
answer itself, and a second early return for "nothing to screen".

### After `main` moved a third time, and after the run in a real browser

Visitor Intelligence reached `main` on 11 November, and the first run in a
real browser followed the same day (further below). Both changed the two
components, and each change added entries:

| What changed | Entries | First run |
|---|---|---|
| The wait for Visitor Intelligence's bar; the question stays once it is shown; every notice names Google Analytics (`components`) | 68 → 95 | 25 of 27 |
| Where the question stands on a phone, and that it scrolls instead of growing (`components`) | 95 → 103 | all caught |
| The admin card and the reports page name Google Analytics, and say that Visitor Analytics is a separate feature (`admin`) | 63 → 68 | all caught |

These 40 entries were written with the code and first run together, after
both changes. The two misses:

- **Nobody had answered before the bar appeared.** When a person answers the
  question, what was known about Visitor Intelligence's bar at that moment is
  thrown away, so that the next person on the browser is not asked on it.
  Removing that line was not noticed: in every test where a second person
  followed, the first had not answered, and the bar had been seen in the
  meantime. A test was added in which a visitor answers before Visitor
  Intelligence's server has said anything, the bar then appears, and an
  account signs in: the account must not be asked over the open bar, not even
  for an instant — and with the line removed it is, and stays asked.
- **One entry changed nothing.** It was meant to make the question, once
  asked of one person, count as asked of anybody. As written it altered a
  value in a case that cannot occur (the value is only set while a person is
  known), so the changed code behaved exactly like the original. It was
  rewritten to make the break its name describes; the test that already
  covered the next person on the browser catches that.

The eight entries about the phone change a list of style names, and the tests
that catch them expect those names. That is as far as a simulated browser
goes: it has no layout. What the names do on a screen is checked by the
browser run, by where a tap lands.

## The run against a real database

The tests replace the database with a stand-in. These scripts do not: they
drive the real API of this branch, started against a real PostgreSQL with the
full schema and its row-level security, and then read the database to see
what the server wrote. No browser. Described in the
[verification report](../../google-analytics-verification.md), sections 5
and 6.

| File | What it is |
|---|---|
| `scripts/e2e/verify-api.cjs` | 112 checks in 11 scenarios: off by default; who may configure it; the key, "Test connection" and the reports; pharmacy screening; consent first; refunds; withdrawal; another person; another Measurement ID; what ended up in the database; switched off. |
| `scripts/e2e/race.cjs` | The race check: 40 claims at the same instant, three rounds, one order paid before consent that must never be handed out, and a fourth burst during which another person's request is timed. |
| `scripts/e2e/google-api-stand-in.cjs` | **A stand-in for Google's reporting APIs.** It answers the five requests the reporting service makes and records what it was asked. It is not Google and proves nothing about Google. |
| `scripts/e2e/db.cjs`, `scripts/e2e/reset-db.cjs` | Connection to, and re-creation of, the verification database. |
| `real-database/results.json` | Every check of the run with its result and the data it was judged on. |
| `real-database/release-ledger.json` | The orders that were released and those that were withheld, with the reason; the server's release records as read from the database; the payment time of each released order beside the consent moment written in its record. |
| `real-database/race-results.json` | The race check. |

### The runs recorded here

All on 12 November 2026, 09:13 to 09:15 UTC, one after the other, each on a
fresh copy of the database and a freshly started API. PostgreSQL 17 (the
repository's embedded one) with the schema built by the repository's own
migration runner, the API of this branch, Node 22.

| File | Server code | Result |
|---|---|---|
| `results.json` | as it is | 112 of 112 |
| `race-results.json` | as it is | 24 of 24 |
| `race-before-fix-results.json` | **as it was at commit `99890e1`**, before the claim was split into three steps. One line of it was changed for the run: the name of the consent type, which was renamed after that commit and under which the script grants consent | 19 of 24: 30 or 31 of every 40 claims answered with an error after five seconds, and so was the other person's request |
| `race-control-results.json` | **the per-user lock removed on purpose** | 15 of 24: purchases handed out two and three times over |
| `screening-control-not-asked-results.json` | **the pharmacy lookup's right to see other tenants' records removed, and its question to the database taken out** — the code as it was | 101 of 112: four pharmacy orders and refunds released, no error |
| `screening-control-results.json` | **that right removed** — the code as it is | 91 of 112: nothing released at all |

The four files in bold rows are control runs. **They are meant to show
failures.** Each has a `control` field saying what was broken. They show that
the checks notice the defect, and what the fix prevents. After each one the
server file was put back and its checksum compared with the one before.

These six replace the runs of 11 November, which were made before `main`
moved for the third time and before the consent type was renamed. In all six
the same checks pass and the same checks fail as then, check for check.

### What these runs do not show

- **Nothing about Google.** The reporting requests went to the stand-in.
- Orders, products and medicine records were written straight into the
  verification database, because paying for an order needs a payment
  provider. Settings, the key, consent, screening and claims went through the
  API.
- "Before" and "after" are seconds apart.
- A development database: two tenants, the demo accounts, a connection pool
  of ten.
- The Measurement IDs (`G-VERIFY00001`, `G-VERIFY00002`), the property id and
  the service-account key are placeholders made up for the run. The key is
  generated when the run starts and is not kept.

### Running them again

You need the backend dependencies installed (`npm ci` in `backend`).

1. Start the local database: `npm run db:local` in `backend` (leave it
   running).
2. Build the schema: `npm run db:local:migrate` in `backend`.
3. Load the reference data and the demo accounts: `npm run db:local:reference`
   and `npm run db:seed:demo` in `backend`.
4. Make sure nothing is connected to the demo database, then create the
   verification copy: `node scripts/e2e/reset-db.cjs` from this folder.
5. Start the stand-in: `node scripts/e2e/google-api-stand-in.cjs` from this
   folder (leave it running).
6. Start the API against the copy: in `backend`, run `npm run dev:local` with
   two environment variables set — `DATABASE_URL` to the value in the local
   environment file with the database name changed to `wmpc_verify`, and
   `WMPC_GOOGLE_API_STANDIN_URL` to `http://127.0.0.1:5099`.
7. `node scripts/e2e/verify-api.cjs` from this folder. Set `WMPC_EVIDENCE` to
   the folder the results should be written to; without it they replace the
   files in `real-database/`.

Repeat steps 4 and 6 before every run, and before `node scripts/e2e/race.cjs`:
both scripts assume a database in which Google Analytics has never been
switched on, and refuse to start otherwise. Each exits with code 0 only if
every check passed.

## The run in a real browser

The tests run the website's code in a simulated browser. That has no layout,
no real cookie store and no real navigation. This run has all three: Chromium,
driven by Playwright, opens the built website of this branch — a production
build — against the real API of this branch on a real PostgreSQL, and people
act through the site's own pages: the sign-in form, the question, the Privacy
page, the admin settings card. Described in the
[verification report](../../google-analytics-verification.md), section 7.

**Google is not involved.** Google's hosts cannot be reached from the
development environment, and this run must not reach them. Every request a
page makes to a host of Google's tag is answered by the harness — the script
with a stand-in, anything the stand-in "sends" with an empty answer — and
written to the log, whichever code made the request. So the run shows what
WMPC's pages ask of Google's tag in a real browser: when the script is
requested, what is handed over, and what is not. It shows nothing about
Google's own tag, and nothing about what Google records.

| File | What it is |
|---|---|
| `scripts/browser/verify-browser.cjs` | 128 checks: a control (C0), ten scenarios (B1 to B10) and 15 totals over the whole run. |
| `scripts/browser/harness.cjs` | Starts Chromium; gives each "device" a browser profile of its own; answers and logs every request to a host of Google's tag; refuses and lists requests to any other outside host; records the calls to WMPC's own API that matter here; takes the screenshots; works out what a tap on a button would land on. |
| `scripts/browser/google-tag-stand-in.js` | **A stand-in for Google's tag. It is not Google's code.** It works through Google's queue the way Google's documentation says the tag does — consent, destinations and groups, the off switch, the two cookies — and its header lists each thing it assumes. Whether Google's tag behaves that way is what the console runbook is for. |
| `real-browser/results.json` | Every check with its result and the data it was judged on. Things that were seen and not judged are under `observations`; what each device requested and sent under `devices`. |
| `real-browser/network-log.json` | Every request to a host of Google's tag and every watched call to WMPC's API, in the order they were made, by device and scenario. |
| `real-browser/screenshots/` | Sixteen screenshots: the question on a desktop and on a phone, the admin card and the dashboard, the Privacy page, the question beside Visitor Intelligence's bar, beside the Meta Pixel's question and with Google Ads switched on. |

### The run recorded here

12 November 2026, 09:20 to 09:25 UTC. Chromium 153 (headless) driven by
Playwright 1.63; the production build of this branch served by `next start`;
the API of this branch; PostgreSQL 17; a fresh copy of the demo database.
"Desktop" is a window of 1280 × 860; "phone" is 390 × 844 with touch and a
phone's way of laying out a page.

Google Ads, the Meta Pixel and the TikTok Pixel are off, as `main` delivers
them, except where a scenario is about one of them: it is then switched on
through its own API with a placeholder ID, and switched off again.

| Scenario | Checks | What it shows |
|---|---:|---|
| C0 Control | 3 | A page that loads Google's tag unasked, and lets it report by itself, is noticed: the harness sees the script request and the page view with the browser's own address, and recognises the personal data in it. Without this, "no request was seen" would prove nothing |
| B1 Before it is switched on | 7 | Three pages: no request to any host of Google's tag, nothing of this integration on the page, nobody asked. The page asked whether it is on, was told no, and asked for nothing else |
| B2 An admin switches it on | 9 | The card is on Admin → Settings. An id that is not a GA4 Measurement ID is refused. Saving through the page switches it on; the public answer holds four things. On the admin's own pages nothing is asked and nothing is requested from Google |
| B3 A visitor says "No thanks" | 9 | The question appears, by name. Before any answer: no request to Google, no cookie, no script tag, the property already switched off. Nobody is asked on a pharmacy page. "No thanks" is kept; nothing is stored on the server for a visitor who is not signed in |
| B4 A visitor allows | 22 | Google's script is requested once, after "Allow". One consent default, everything denied; then this integration grants analytics storage and nothing else. The page is reported once, with a cleaned address: the campaign tag is kept, an email address and a token in the address are not. A search for an email address is reported without the term. Nothing from a pharmacy page or from a page opened through a personal link. "Turn off" stops it at once and removes the cookies |
| B5 A signed-in customer | 9 | Asked for themselves. "Allow" is stored with the account, and creates no other permission. The order paid before "Allow" is never released; the one paid after is reported once, with value, currency and items, under an id that is not the order number; the pharmacy order is not reported. A reload does not report it again |
| B6 The same customer on a phone | 14 | A "yes" on the laptop is not a "yes" on the phone. **Both buttons of the question are on the screen and a tap lands on them.** Each purchase is reported by one device only: three purchases, each once. "Turn off" on the phone withdraws the account's consent, and the laptop finds out on its next page load, before Google's script |
| B7 Beside Visitor Intelligence's bar | 15 | While the bar is on the screen the question is not (nine seconds watched). Once the bar is answered the question appears. Neither answer is the other's, in both directions. With a server that takes six seconds the question is asked first and stays when the bar appears; a tap on either of its buttons still lands on that button, on a desktop and on a phone |
| B9 Beside the Meta Pixel's question | 5 | The Meta Pixel's question is asked first and this one waits, on a desktop and on a phone; "No thanks" to marketing is not an answer here |
| B10 Beside Google Ads, switched on | 14 | Google Ads' own code from `main`, switched on, so that Google's tag is on the page for two destinations under two permissions. The advertising permission is given or refused through the Meta Pixel's question. Advertising allowed and this question still open: Google's tag is on the page for Google Ads, and the Google Analytics property is switched off on it, not configured, without a cookie. Both allowed: each destination in a group of its own, neither receives the other's events, and nothing from the pharmacy page reaches the Google Analytics property. Advertising allowed and "No thanks" here: the property is never configured and receives nothing. Advertising refused and "Allow" here: one script; Google Ads' code denies analytics storage again on every page, and every page view still goes out with it allowed |
| B8 An admin switches it off | 6 | A browser that had allowed it requests nothing more on its next page load, is not asked, and has its cookies removed. The server releases nothing |
| Totals | 15 | Over all seventeen browser profiles: every request for Google's script for the Google Analytics ID came from a browser whose user had chosen "Allow" here before it; the only others were Google Ads' own, after the advertising "Allow". No hit to the Google Analytics property names an excluded page, as address or as referrer; none carries an email address, a token, an order number, the pharmacy product's name or a user id. Nothing went anywhere else except Google Ads' own events to its own destination. Six orders paid, three reported, each once, three rows in the release record |

128 of 128.

### What the first run found

The first run was not clean: 70 of the 83 checks it then had passed. Most of
what failed was the script's own mistake. It expected Google's queue to be
empty until this integration wrote to it; Google Ads' code from `main` writes
to it on every page, switched on or not. The checks now judge only what this
integration wrote, and say so. (The split of those thirteen was not kept, and
neither was that run's output.)

One failure was real. **On a phone the question could not be answered.** The
site has a navigation bar fixed to the bottom of the screen on phones; the
question sat at the very bottom too, underneath it. A tap on "Allow" landed on
the bar's "Categories", a tap on "No thanks" on "Search". The question could
be neither answered nor closed, and covered every page. No test could have
shown it: a simulated browser has no layout, so nothing there is on top of
anything. It is fixed, tests pin what the fix relies on, and scenario B6
checks it the only way it can be checked — by asking the browser what lies
under the middle of each button.

With the fix in the build, three more runs were needed before every check
passed. What those found were mistakes in the script, not in the site: a
laptop left on a page that may be measured claimed a purchase before the
phone could; an order was needed that was paid after the phone's own yes; and
the Meta Pixel has to be switched on with at least one of its events.

Three sentences on the admin screens that still said "allow analytics" were
changed in the same commit as the fix; they now name Google Analytics.

Scenario B10 — Google Ads switched on beside it — was added on 12 November,
because the shared Google tag is where the two integrations can do each other
the most harm, and until then it had only been run in a simulated browser.
Every check of it passed on its first run. The stand-in was changed in two
places for it: it sets Google Analytics' cookies for a Google Analytics
destination only, and it keeps a `set` command's value when that value is
`false`.

### Seen in this run, and not judged

`results.json` lists these under `observations`. They concern `main`'s code,
which this change does not own:

- **Google Ads' code, switched off, writes to Google's queue on every page**:
  five consent updates on the home page, each denying all four types, each
  followed by its own advertising switch set to false — all before anybody
  set a default.
- **Visitor Intelligence stored every page visit it was sent without asking**:
  six of six in the scenario that counted them, as it is delivered.
- **On a phone, Visitor Intelligence's bar and the Meta Pixel's question
  cannot be tapped**, for the reason this integration's question could not: a
  tap on "Decline" lands on "Home", on "Allow analytics" on "Search"; on the
  Meta Pixel's "Allow" on "Categories", on its "No thanks" on "Search". The
  TikTok Pixel's question is placed the same way; it was not run.
- **Google Ads has no excluded areas.** With the advertising permission its
  page view was sent from the pharmacy page as from any other, with that
  page's path.
- **With advertising allowed and Google Analytics refused, analytics storage
  on the shared tag is granted** — by Google Ads' own setting. The Google
  Analytics property is switched off for that person and receives nothing;
  the consent state itself is Google Ads' to write (owner decision 3 in the
  guide).

### What this run does not show

- **Nothing about Google.** The stand-in follows Google's documentation as
  this integration reads it. Where that reading is wrong, the stand-in is
  wrong in the same way, and cannot say so.
- **One browser engine, in one environment.** Headless Chromium. Not Safari,
  not Firefox, not a real phone: the "phone" is Chromium in a phone-sized
  window with touch. It has no notch, no on-screen keyboard and no tracking
  protection of its own.
- **Orders, products and the medicine record were written straight into the
  database**, because paying for an order needs a payment provider.
  Everything a person does went through the site's pages.
- **The site ran on `127.0.0.1` without TLS.** There is no parent domain
  there, so the removal of cookies on parent domains was not exercised.
- **"Before" and "after" are seconds apart**, and every device had the same
  IP address.
- **The TikTok Pixel's question and Tag Manager mode were not run.** Of
  Google Ads only its page view was switched on: no conversion, no enhanced
  conversions, no remarketing. What Google's own tag does with two
  destinations on it is the runbook's Part 9.
- The Measurement ID (`G-VERIFY00001`), the Google Ads ID (`AW-123456789`)
  and the Meta Pixel id are placeholders.

### Running it again

You need the dependencies of both packages (`npm ci` in `backend` and in
`frontend`) and a Chromium that Playwright can drive: `npx playwright install
chromium` in `frontend`, or any Chromium binary named in `WMPC_CHROMIUM`. The
run recorded here used the Chromium of the npm package `@sparticuz/chromium`,
unpacked by hand, because Playwright's download host cannot be reached from
the development environment.

1. Steps 1 to 4 of "Running them again" above: the local database, its
   schema and demo accounts, and the verification copy.
2. Start the API against the copy as in step 6 there, with one more
   environment variable: `VISITOR_TRACK_RATE_LIMIT_MAX=100000`. Every device
   in the run has the same IP address, and Visitor Intelligence stops
   answering an address after 60 page records in a minute. (The stand-in for
   Google's reporting API is not needed: no key is uploaded in this run.)
3. Build the website and start it: `npm run build` in `frontend` (about five
   minutes), then `npx next start -p 3000 -H 127.0.0.1` there. It reaches the
   API at `127.0.0.1:5000`.
4. `node scripts/browser/verify-browser.cjs` from this folder; about five
   minutes. `WMPC_EVIDENCE` names the folder the results are written to;
   without it they replace the files in `real-browser/`. `WMPC_CHROMIUM_LIB`
   and `WMPC_FONTCONFIG` are for a Chromium that brings its own libraries and
   fonts.

Repeat steps 1 (the verification copy only) and 2 before every run: the
script refuses a database in which Google Analytics has been switched on
before. It exits with code 0 only if every check passed.

To work on one scenario, `WMPC_ONLY=B2,B10` runs only the scenarios whose
names start that way (B2 switches Google Analytics on; most others need it).
Such a run is marked `partial` in its results and exits with code 3 whatever
it found: its totals do not hold, and it is not evidence.
