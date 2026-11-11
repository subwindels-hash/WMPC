# Google Analytics 4 — evidence

What was run to check the Google Analytics integration, and what came out.
Everything here can be run again from a checkout; nothing needs a Google
account.

| Folder | What it holds |
|---|---|
| `scripts/mutate.mjs` | The deliberate-break tool (below). |
| `scripts/mutations/*.json` | The lists of deliberate breaks, one file per area. |
| `mutation-results/*.txt` | The output of the last full run of each list. |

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

The tool refuses to count two kinds of entry as caught: one whose text is not
found exactly once in the file (`SKIP`), and one that leaves the file
unparseable (`INVALID`) — a file that cannot be parsed fails every test, which
proves nothing. It exits 0 only when every change was caught.

### What the lists are, and are not

The changes were written by hand, by the author of the code, one for each rule
the code is meant to enforce. That makes the check as good as the list: a rule
nobody thought to break is not covered by it. It is a check of the tests
against known rules, not a proof that no defect exists.

### Result of the last full run

| List | Source under test | Changes | Caught |
|---|---|---:|---:|
| `frontend-tag.json` | `lib/analytics/gtag.ts` | 52 | 52 |
| `frontend-routes.json` | `lib/analytics/routes.ts` | 70 | 70 |
| `frontend-events.json` | `lib/analytics/events.ts` | 41 | 41 |
| `frontend-screen.json` | `lib/analytics/screen.ts` | 20 | 20 |
| `frontend-observers.json` | `lib/analytics/observers.ts`, `cartObserver.ts` | 57 | 57 |
| `frontend-tracker.json` | `lib/analytics/tracker.ts` | 93 | 93 |
| `frontend-sync.json` | `lib/analytics/sync.ts` | 94 | 94 |
| `frontend-consent.json` | `lib/analytics/consent.ts`, `config.ts` | 71 | 71 |
| `frontend-components.json` | `components/analytics/GoogleAnalytics.tsx`, `AnalyticsPreference.tsx` | 56 | 56 |
| `frontend-admin.json` | `components/admin/GoogleAnalyticsSettingsCard.tsx`, the dashboard page | 63 | 63 |
| `backend-consent-separation.json` | consent types on the server | 11 | 11 |
| `backend-health-screening.json` | pharmacy / healthcare screening on the server | 23 | 23 |

Each frontend row is the last run of that list (`mutation-results/`): 617
changes in ten lists. Every change was caught by a failing test; none was
counted because a test file could not load.

The backend service and reporting code were checked the same way while they
were written (138 changes in four rounds, five of them missed at first and
caught after tests were added). Those lists were not kept; only the two above
were. That earlier figure therefore cannot be reproduced from this folder.

### What the first runs found

The numbers above are the end state. The first run of each frontend list was
not clean, and that is the useful part: of the 610 changes first tried, 72
went unnoticed.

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
