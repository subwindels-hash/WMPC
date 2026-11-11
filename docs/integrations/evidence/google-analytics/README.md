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

Every list was run again in full on 11 November 2026, after the last change
to the code it tests: the browser lists at commit `772e4fb` and later, the
three server lists that test the release service after its last change that
afternoon. The output of each run is in `mutation-results/`.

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
| `frontend-components.json` | `components/analytics/GoogleAnalytics.tsx`, `AnalyticsPreference.tsx` | 68 | 68 |
| `frontend-admin.json` | `components/admin/GoogleAnalyticsSettingsCard.tsx`, the dashboard page | 63 | 63 |
| `backend-consent-separation.json` | consent types, imports and database locks on the server | 16 | 16 |
| `backend-health-screening.json` | pharmacy / healthcare screening on the server, and its question to the database | 31 | 31 |
| `backend-claim-steps.json` | the three steps of a claim: one database connection at a time, the lock, the consent read again | 13 | 13 |
| `backend-legal-pages.json` | the generator of the assistant's snapshot of the legal pages | 11 | 11 |

756 changes in fourteen lists: 685 in the browser code, 71 on the server.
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

## The run against a real database

The tests replace the database with a stand-in. These scripts do not: they
drive the real API of this branch, started against a real PostgreSQL with the
full schema and its row-level security, and then read the database to see
what the server wrote. No browser. Described in the
[verification report](../../google-analytics-verification.md), sections 4
and 5.

| File | What it is |
|---|---|
| `scripts/e2e/verify-api.cjs` | 112 checks in 11 scenarios: off by default; who may configure it; the key, "Test connection" and the reports; pharmacy screening; consent first; refunds; withdrawal; another person; another Measurement ID; what ended up in the database; switched off. |
| `scripts/e2e/race.cjs` | The race check: 40 claims at the same instant, three rounds, one order paid before consent that must never be handed out, and a fourth burst during which another person's request is timed. |
| `scripts/e2e/google-api-stand-in.cjs` | **A stand-in for Google's reporting APIs.** It answers the five requests the reporting service makes and records what it was asked. It is not Google and proves nothing about Google. |
| `scripts/e2e/db.cjs`, `scripts/e2e/reset-db.cjs` | Connection to, and re-creation of, the verification database. |
| `scripts/e2e/migrate-fresh-db.mjs` | Builds the schema on a fresh database. Needed because the repository's own runner stops there, on `main` as well ([baseline failures](../../google-analytics-baseline-failures.md), section 8). |
| `real-database/results.json` | Every check of the run with its result and the data it was judged on. |
| `real-database/release-ledger.json` | The orders that were released and those that were withheld, with the reason; the server's release records as read from the database; the payment time of each released order beside the consent moment written in its record. |
| `real-database/race-results.json` | The race check. |

### The runs recorded here

All on 11 November 2026, 13:10 to 13:13 UTC, one after the other, each on a
fresh copy of the database and a freshly started API. PostgreSQL 17 (the
repository's embedded one), the API of this branch, Node 22.

| File | Server code | Result |
|---|---|---|
| `results.json` | as it is | 112 of 112 |
| `race-results.json` | as it is | 24 of 24 |
| `race-before-fix-results.json` | **as it was at commit `99890e1`**, before the claim was split into three steps | 19 of 24: 30 or 31 of every 40 claims answered with an error after five seconds, and so was the other person's request |
| `race-control-results.json` | **the per-user lock removed on purpose** | 15 of 24: purchases handed out two and four times over |
| `screening-control-not-asked-results.json` | **the pharmacy lookup's right to see other tenants' records removed, and its question to the database taken out** — the code as it was | 101 of 112: four pharmacy orders and refunds released, no error |
| `screening-control-results.json` | **that right removed** — the code as it is | 91 of 112: nothing released at all |

The four files in bold rows are control runs. **They are meant to show
failures.** Each has a `control` field saying what was broken. They show that
the checks notice the defect, and what the fix prevents. After each one the
server file was put back and its checksum compared with the one before.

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
2. Build the schema: `npm run db:local:migrate` in `backend`. On a fresh
   database it stops at one migration (see above); then, still in `backend`:
   `node --env-file=.env.local ../docs/integrations/evidence/google-analytics/scripts/e2e/migrate-fresh-db.mjs`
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
