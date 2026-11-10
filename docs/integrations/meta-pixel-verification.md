# Meta Pixel — verification report

What was checked for PR #186, how, and with what result. Read with the
[integration guide](meta-pixel.md), the
[security and privacy review](meta-pixel-security-privacy-review.md) and the
[baseline failures](meta-pixel-baseline-failures.md).

## Result

| Check | Result |
| --- | --- |
| Meta Pixel tests, backend | 213 of 213 pass |
| Meta Pixel tests, website | 270 of 270 pass |
| Mutation testing, backend | 23 of 23 deliberate faults caught |
| Mutation testing, website | 45 of 47 caught; the other 2 change nothing a user or Meta could observe (explained below) |
| Real browser, real API, real database | 149 of 149 checks pass |
| Race check: 40 claims at the same instant, real API and database | 17 of 17 checks pass; each conversion handed out once |
| Whole backend test suite | 4,965 pass, 36 fail. The same 36 tests fail on `main`. No new failure |
| Whole website test suite | 1,914 pass, 18 fail. The same 18 tests fail on `main`. No new failure |
| Website type check, lint, production build | Pass |
| Backend lint | Pass |
| Backend type check of the changed files and what they import | Pass. The repository's whole-backend check stops at one error that is already on `main`, in a file this PR does not touch |
| Repository drift checks | 11 pass, 12 fail. The same 12 fail on `main` |
| GitHub Actions | No signal: every job stops within seconds because of an account billing problem, before any code runs |
| Meta Events Manager, real Pixel | **Not done.** Cannot be done from the development sandbox. Release condition |

Not done here: the Events Manager test, and the sign-offs listed in the security
and privacy review. Until the Events Manager test has been run, nothing in this
report says how Meta's own library behaves.

## 1. Meta Pixel tests

| File | Tests | What it covers |
| --- | --- | --- |
| `backend/tests/metaPixel.service.test.ts` | 158 | Settings validation; what the public configuration exposes; consent checks in order; which orders, requests, bookings and sign-ups qualify; activation time and the 72-hour limit; release exactly once; what a release record contains; source scans (no token, no server call to Meta) |
| `backend/tests/metaPixel.http.test.ts` | 55 | The four endpoints over HTTP: sign-in and role checks, strict request bodies, status codes |
| `frontend/tests/lib/metaPixel.test.ts` | 180 | Consent per person and per device; the account check before loading; the order of consent writes and reads; the loader; the dispatcher; duplicates; cookies; source scans |
| `frontend/tests/lib/metaPixelConsentVersion.test.ts` | 10 | A changed consent notice invalidates earlier answers, in the browser and on the server |
| `frontend/tests/components/MetaPixel.test.tsx` | 47 | The prompt, the Privacy page control, and when the script is loaded |
| `frontend/tests/components/MetaPixelSettingsCard.test.tsx` | 33 | The admin card |

Run them:

```bash
cd backend && npx vitest run tests/metaPixel.service.test.ts tests/metaPixel.http.test.ts
cd frontend && npx vitest run tests/lib/metaPixel.test.ts tests/lib/metaPixelConsentVersion.test.ts tests/components/MetaPixel.test.tsx tests/components/MetaPixelSettingsCard.test.tsx
```

## 2. Mutation testing

A test suite that passes proves little if it would also pass with the
protection removed. So each protection was removed or weakened in turn, one at
a time, and the Meta Pixel tests were run again. A fault is "caught" when at
least one test fails. Every fault was then reverted, and the tests pass on the
restored code.

### Backend: 23 of 23 caught

| # | Fault put in | Caught |
| --- | --- | --- |
| B1 | Device opt-in no longer required by the claim | Yes |
| B2 | Device opt-in of another account accepted | Yes |
| B3 | Device opt-in under an older notice accepted | Yes |
| B3b | Device opt-in may state notice version 0 | Yes |
| B4 | Device opt-in dated in the future accepted | Yes |
| B5 | Account consent under an older notice accepted | Yes |
| B6 | Consent type switched back to the shared `marketing` consent | Yes |
| B7 | Query no longer excludes cancelled orders | Yes |
| B8 | Query no longer excludes refunded orders | Yes |
| B9 | Final check ignores a cancellation time | Yes |
| B10 | Final check ignores refunds | Yes |
| B11 | A pending refund treated as harmless | Yes |
| B12 | REFUNDED counted as paid | Yes |
| B13 | Public configuration no longer states the notice version | Yes |
| B14 | Look-back widened from 72 to 96 hours | Yes |
| B15 | Notice version raised on the server only | Yes |
| B16 | Device opt-in made optional in the request | Yes |
| B17 | Claim request accepts unknown fields | Yes |
| B18 | Settings accept unknown fields, for example an access token | Yes |
| B19 | Release record no longer says which consent it relied on | Yes |
| B20 | CANCELLED counted as paid | Yes |
| B21 | PENDING counted as paid | Yes |
| B22 | Device notice version compared with a fixed number, not the required one | Yes |

### Website: 45 of 47 caught

| # | Fault put in | Caught |
| --- | --- | --- |
| F1 | An account takes over a visitor's "yes" | Yes |
| F2 | A "no" is no longer the default for the device | Yes |
| F3 | A "yes" also becomes the default for the device | Yes |
| F4 | Notice version ignored when reading a stored answer | Yes |
| F5 | Consent assumed while it is not yet known who is signed in | Yes |
| F6 | A session being restored treated as "nobody signed in" | Yes |
| F7 | The moment before the session starts treated as "nobody signed in" | Yes |
| F8 | On a tie, a "yes" in memory beats a stored "no" | Yes |
| F9 | Memory always beats storage (a withdrawal in another tab is ignored) | Yes |
| F10 | Notice-version check against the server removed | Yes |
| F11 | Configuration accepted without a notice version | Yes |
| F12 | Claim sent without the account's own device opt-in | Yes |
| F13 | Device opt-in built from someone else's answer | Yes |
| F14 | Check for an account change after the claim removed | Yes |
| F15 | A withdrawal on the account no longer turns the device off | Yes |
| F16 | Claim cycle runs without device-level consent | **No** — see below |
| F17 | Meta's library is never told to revoke | Yes |
| F18 | Dispatcher ignores the "revoked" flag | Yes |
| F19 | Dispatcher ignores consent | Yes |
| F20 | Loader ignores consent | Yes |
| F21 | Cookies not removed on an explicit "no" | Yes |
| F22 | Prompt shown while it is not yet known who is signed in | Yes |
| F23 | The component never tells the library to stop | Yes |
| F24 | The component loads the script without consent | **No** — see below |
| F25 | The person is not passed to the consent store | Yes |
| F26 | A withdrawal on the account no longer blocks the script | Yes |
| F26b | A withdrawal blocks the script but does not turn the device off | Yes |
| F27 | Script loads when the account's consent could not be read | Yes |
| F28 | Reading the account's consent does not wait for consent writes in progress | Yes |
| F29 | A consent write does not discard the remembered answer | Yes |
| F30 | Consent writes are not sent one at a time | Yes |
| F31 | An account change during the read is ignored | Yes |
| F32 | The account check is skipped before loading | Yes |
| F33 | Any consent type counts as this consent | Yes |
| F34 | Expiry of the account consent ignored | Yes |
| F34b | An unreadable expiry treated as valid | Yes |
| F35 | Version of the account consent ignored | Yes |
| F36 | A failed account check is remembered for the rest of the page | Yes |
| F37 | The claim cycle loads the script without the account check | Yes |
| F38 | The claim cycle ignores an account change during loading | Yes |
| F39 | A status other than GRANTED treated as granted | Yes |
| F40 | The oldest record wins among duplicates | Yes |
| F41 | The account's consent is read again on every call | Yes |
| F42 | A remembered answer reused for another account | Yes |
| F43 | Cookies left for the next person | Yes |
| F44 | Cookies removed while the session is still being restored | Yes |
| F45 | Cookies removed even for a person who allowed | Yes |

**The two that were not caught.** Both remove the first of two checks that
enforce the same rule.

- F16 removes the consent check at the start of the claim cycle. The cycle then
  goes on to build the device opt-in for the request, finds none, and stops
  there. Nothing is loaded and nothing is sent.
- F24 removes the consent check in the page component. The loader it calls has
  its own check (F20, caught) and loads nothing.

In both cases the behaviour seen by a user, by the server and by Meta is the
same with and without the fault, so no test can tell the difference. The
doubled checks were kept on purpose: either one alone is enough.

## 3. Real browser, real API, real database

**149 of 149 checks pass.** Evidence — results, network log, screenshots and
the scripts — is in [`evidence/meta-pixel-pr186`](evidence/meta-pixel-pr186/README.md).

| | |
| --- | --- |
| Browser | Chromium 153.0.8010.0, driven by Playwright 1.63.0, headless |
| Website | Production build of this branch |
| API | This branch, running normally |
| Database | PostgreSQL; a copy of the clean demo database |
| Meta | **A stand-in.** Meta's hosts cannot be reached from the sandbox. Requests to Meta's script address are answered with a small stand-in that records every command and makes the same kind of event request as the real library. Requests to Meta's event address are recorded and answered with an empty reply |
| Pixel ID | A placeholder, `123456789012345` |

The run proves when requests to Meta are made and what WMPC puts in them. It
does not prove what Meta's real library does.

| # | Scenario | Checks | What it showed |
| --- | --- | --- | --- |
| C0 | Control | 4 | The detectors do fire: a Meta script, a Meta event, a Meta cookie and a request to an unrelated third party, all injected on purpose, were each detected |
| S0 | Pixel off (the default) | 6 | No request to Meta, no script tag, no cookie, no prompt. The configuration says "disabled" and nothing else |
| S1 | Admin switches it on | 8 | The admin screen saves it. An added `accessToken` field is rejected (400). A customer cannot change it (403) |
| S2 | Visitor, not signed in | 9 | Asked first; nothing before the answer; "No thanks" is kept across pages and reloads |
| S3 | Visitor allows, then an account signs in | 10 | The visitor's "yes" loads the script only. The account is asked again, and the visitor's Meta cookie is removed |
| S4 | Customer A on a laptop | 22 | Nothing before consent. After "Allow": only paid, live, admin-enabled conversions made after activation. Not reported: an order paid before activation, pending, cancelled, refunded, demo, under a refund request, or with a cancellation time |
| S5 | Customer A on a phone | 13 | The account's consent does not authorise the phone. The phone is asked. After "Allow" there is nothing left to report: no duplicates. Hand-made claims are refused |
| S6 | Admin switches "Lead" on later | 4 | A sourcing request made earlier is not reported. A new one is |
| S7 | Withdrawal on the Privacy page | 14 | Account consent revoked; Meta cookie removed; the phone, which had allowed, stops without loading Meta's script |
| S8 | Shared browser, a visitor had allowed | 17 | Customer A, then customer B: each is asked for themselves. Customer B says no, and B's paid order is never reported |
| S8b | Shared browser, nobody had answered | 12 | Customer A allows, then signs out: cookie removed; the next person is asked |
| S9 | Meta's script blocked | 8 | The site works. No conversion is used up; it is reported once the block is lifted |
| S12 | Three-day limit | 3 | A payment 60 hours old is reported; one 80 hours old never is |
| S10 | New account | 5 | Sign-up and booking are each reported once |
| S11 | Admin switches it off | 6 | Nothing loads and nothing is released, even for a customer who had allowed |
| — | Whole run | 8 | 26 requests to Meta in all (outside the control): 15 for the script, 11 events. 11 release records in the database. Each event matches one release record; no event ID twice; no request to any other third party |

The 11 events were 8 purchases, 1 lead, 1 sign-up and 1 booking.

In scenario S4 the order of events on the "Allow" click was: consent stored on
the account, then the account's consent read back, then Meta's script
requested, then the claim, then the first event. No request to Meta came before
the consent was stored.

### What the browser run does not show

1. **Meta's real library.** See above. This is what the
   [Events Manager runbook](meta-pixel-events-manager-runbook.md) is for.
2. **A real payment.** Test orders were inserted into the database in the
   states to be tested (paid, pending, cancelled, and so on). The refund request
   in S4 was made through the real refunds API. No payment gateway was used.
3. **Waiting three days.** For S12 the Pixel's activation time was moved back by
   a database edit, and restored afterwards, so that the 72-hour limit — not the
   activation time — was the limit being tested.
4. **Other browsers.** Chromium only. Safari and Firefox treat third-party
   scripts and cookies differently. The runbook asks for one pass in each.
5. **Load.** One browser at a time. Simultaneous requests are covered by the
   race check in section 4, not by this run.

## 4. Race check

The server must hand each conversion out once, even when two tabs or two
devices ask at the same instant. It does this with a per-user database lock.
The unit tests can only check that the lock is asked for, so this was also
tried for real: real API, real PostgreSQL, no browser.

| | |
| --- | --- |
| Set-up | 12 paid orders waiting for one consenting customer |
| Attack | 40 claims sent together, from two sessions of that customer |
| Rounds | 3, with 12 new orders each time |
| Result | **17 of 17 checks pass.** Every round: 12 conversions handed out, no event ID twice, one release record per order. All 40 requests answered normally. A later claim gets nothing |
| Control | The same run with the lock taken out of the server code handed conversions out two and four times over (24, then 48, instead of 12) and failed 7 of 17 checks |

The control shows two things: the check would notice a double release, and the
lock is what prevents it. The lock was put back afterwards and the file was
compared with its checksum from before. Results of both runs are in the
[evidence folder](evidence/meta-pixel-pr186/README.md).

Not covered: several API servers at once. The lock is held in the database, not
in the server process, so it does not depend on the number of servers; but only
one server was run here.

## 5. Whole test suites, compared with `main`

Both suites were run in full on this branch and on `main` (commit `60964a5`),
on the same machine, against the same local database and queue server.

| Suite | Branch | Tests | Pass | Fail | Skipped |
| --- | --- | --- | --- | --- | --- |
| Backend | `main` | 6,149 | 4,752 | 36 | 1,361 |
| Backend | this PR | 6,362 | 4,965 | 36 | 1,361 |
| Website | `main` | 1,662 | 1,644 | 18 | 0 |
| Website | this PR | 1,932 | 1,914 | 18 | 0 |

- The failing tests are the same tests, by name, on both sides. This PR adds no
  failure and fixes none.
- The extra tests on this PR's side are exactly the Meta Pixel tests in
  section 1.
- "Skipped" are tests the backend suite itself leaves out of a default run
  (they need a switch or a service to be set up). They are the same tests on
  both sides, and none of them is a Meta Pixel test.
- One of the backend failures is the audit-writer count. It fails on `main` as
  "expected 68 to be 66" and here as "expected 69 to be 67". Why it was left
  red is explained in [baseline failures](meta-pixel-baseline-failures.md).

Every failing test is listed in [baseline failures](meta-pixel-baseline-failures.md).

## 6. Static checks

| Check | Command | Result |
| --- | --- | --- |
| Website type check | `npm run typecheck` in `frontend/` | Pass |
| Website lint | `npm run lint` in `frontend/` | Pass |
| Website production build | `npm run build` in `frontend/` | Pass |
| Backend lint | `npm run lint` in `backend/` | Pass |
| Backend type check | The compiler run over the changed backend files and everything they import | Pass |
| Backend type check, whole project | `npm run typecheck` in `backend/` | Fails on `main` and here with the same single error, in a file this PR does not touch; see [baseline failures](meta-pixel-baseline-failures.md) |
| Drift checks | 23 checks (schema, OpenAPI, GraphQL, SDK, documentation, inventory, privacy, security and others) | 11 pass, 12 fail; the same 12 fail on `main` |
| Generated files | Each generator run on `main` and on this branch | The remaining difference is the same on both: this PR adds no drift |

The whole-project backend check stops at its first error, so on `main` it never
reaches most of the code. That is why the compiler was run directly over the
changed files and their imports.

## 7. Things noticed along the way

None of these is a defect in this change. They are recorded so that nobody is
surprised by them.

1. After someone signs in or out without a page reload, Meta's library is still
   in the page's memory. It has been told to stop, WMPC sends nothing through
   it, and Meta's cookies are removed. It goes away at the next page load.
2. When "Allow" is given by a visitor who is not signed in, Meta's script also
   loads on the sign-in page. No event is sent there.
3. A consent that was withdrawn and given again shows the new grant time and
   still carries the earlier withdrawal time. The Consent Center has always
   kept one row per person and type.
4. The prompt covers the language selector at the bottom of the page until it
   is answered.
5. One website test was reversed on purpose. It used to assert that Meta's
   cookies are kept while it is not yet known who is signed in *and nobody has
   answered*. They are still left alone while the session is being restored,
   but once it is known that the person has not allowed, they are removed.

## 8. How to repeat this

- Meta Pixel tests: the two commands in section 1.
- Whole suites: `npm test` in `backend/` and in `frontend/`. The backend suite
  needs the local database (`npm run db:local` in `backend/`) and a Redis
  server; `node scripts/miniredis.mjs` in `backend/` provides one for local
  use.
- Browser run and race check: see the [evidence folder](evidence/meta-pixel-pr186/README.md).
- Real Pixel: the [Events Manager runbook](meta-pixel-events-manager-runbook.md).
