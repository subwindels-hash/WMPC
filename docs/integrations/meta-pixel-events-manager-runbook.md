# Meta Pixel — Events Manager test runbook

**Status: NOT YET RUN.** No step on this page has been carried out by anyone.
It needs a real Pixel in a real Meta Business account, and Meta's servers,
which the development environment cannot reach.

The automated tests and the [real-browser verification](meta-pixel-verification.md)
show what WMPC asks Meta's library to do. They used a stand-in for Meta's
library and answered Meta's addresses locally. **The stand-in is not evidence
for anything on this page.** Only this runbook shows what Meta's real library
does and what Meta records.

Do not enable the Pixel in production until this has been run on staging and
the evidence at the end of this page has been filled in and signed.

Time needed: about an hour. Two people are ideal — one in Events Manager, one
in the browser.

## The rule being tested

Consent is prospective only. A conversion is reported only if it happened
after the person allowed marketing measurement. Nothing from before that is
reported — not at the moment of "Allow" and not later. Several steps below
make a conversion **before** "Allow" on purpose and expect Meta to receive
nothing for it.

One consequence to know before starting: **Sign Up (`CompleteRegistration`) is
expected not to arrive at all.** An account is created before it can consent.
Step 4.2 records this. Whether that is acceptable is an open owner decision;
see the [security and privacy review](meta-pixel-security-privacy-review.md).

## What you need

- A Meta Business account with a **test Pixel** (dataset). Do not use the
  production Pixel for this run.
- Access to Meta Events Manager → the test Pixel → **Test Events**.
- A staging site running this change, reachable over HTTPS, with a payment
  method that works in test mode.
- An admin account on staging, and two customer accounts that have never
  answered the consent prompt (new accounts are simplest).
- Two browsers or browser profiles (for example Chrome and a Chrome incognito
  window) with **no content blocker**, and the browser's developer tools.
- Safari and Firefox, for one extra pass through Parts 3 and 4 in each. The
  automated verification used Chromium only, and these two handle third-party
  scripts and cookies differently. Write down what differs.
- Optional: the Meta Pixel Helper extension.

If staging has ever run an earlier build of this change with the Pixel switched
on, delete its `advertising_measurement` consent records first, or use accounts
created after this build was deployed.

Throughout: in developer tools, open **Network**, tick "Preserve log", and
filter on `facebook`. That shows every request to Meta. Requests to
`connect.facebook.net` are the script; requests to `www.facebook.com/tr` are
events.

## Part 1 — Before the Pixel is on

| # | Do this | Expected | Result |
| --- | --- | --- | --- |
| 1.1 | Open the staging home page in a fresh browser profile. | No consent prompt. No request to any `facebook` host. | |
| 1.2 | Sign in as a customer and open the dashboard. | Same: no prompt, no request to Meta. | |

## Part 2 — Switch it on

| # | Do this | Expected | Result |
| --- | --- | --- | --- |
| 2.1 | As admin: Dashboard → Admin → Settings → Meta Pixel. Enter the **test** Pixel ID, switch on Enable Meta Pixel, Sign Up, Purchase and Booking. Leave Lead off. Save. | Status shows "Active". Under Sign Up the screen says "Currently never sent." Below the switches it says nothing from before either moment is ever sent. | |
| 2.2 | In Events Manager → Test Events, enter the staging address under "Test browser events" and click Open website. Use the window Meta opens for the customer steps below. | Test Events shows "Waiting for activity". | |

## Part 3 — Consent comes first

| # | Do this | Expected | Result |
| --- | --- | --- | --- |
| 3.1 | In the test window, not signed in, load the home page. | The prompt "Allow marketing measurement?" appears. It says "Only what you do after you choose Allow is shared; nothing you did before is." **No** request to Meta. Test Events shows nothing. | |
| 3.2 | Browse two or three pages without answering. | Still no request to Meta. | |
| 3.3 | Click **No thanks**. Reload. | Prompt does not return. No request to Meta. No `_fbp` cookie (Application → Cookies). | |
| 3.4 | Open the Privacy page, find "Marketing measurement (Meta Pixel)", click **Allow**. | One request to `connect.facebook.net`. **No** event in Test Events (no PageView is sent — this is intended). An `_fbp` cookie now exists. | |

## Part 4 — Before and after "Allow"

| # | Do this | Expected | Result |
| --- | --- | --- | --- |
| 4.1 | Register a new customer account in the test window and sign in. **Do not answer the prompt yet.** | The prompt appears again (the account is asked for itself). No request to `www.facebook.com/tr`. | |
| 4.2 | Still without answering: buy something and complete the test payment. Note the order number and the time. This is the **before-consent order**. | No request to Meta. Nothing in Test Events. | |
| 4.3 | Click **Allow**. Wait one minute. Reload twice. | One request to `connect.facebook.net`. **No CompleteRegistration and no Purchase** in Test Events: the account and the order both date from before consent. | |
| 4.4 | Buy something else and complete the test payment. Return to the site. This is the **after-consent order**. | Within a few seconds of the next page load, Test Events shows **Purchase**, once, with the value and currency of the after-consent order. | |
| 4.5 | In Test Events, open the Purchase event. | Parameters are `value` and `currency` only. Under "Advanced matching parameters" there is **nothing** — no email, phone or name. | |
| 4.6 | Reload the page three times. Open a second tab on the dashboard. | No second Purchase. Still nothing for the before-consent order. | |
| 4.7 | Send a sourcing request (RFQ). | **No** Lead event (Lead is off). | |
| 4.8 | Start a checkout and abandon it before paying. Wait a minute, reload. | No Purchase for the abandoned order. | |
| 4.9 | Book an appointment and have it confirmed. | Test Events shows **Schedule**, once. | |
| 4.10 | As admin, switch Lead on and save. Wait one minute. As the customer, send a second sourcing request, then load a page. | Test Events shows **Lead**, once, for the second request. Nothing for the request made in 4.7. | |
| 4.11 | In Test Events, check the list of event names received. | Only Purchase, Schedule and Lead. No CompleteRegistration, no PageView, no ViewContent, no AddToCart, no automatically detected events (for example "SubscribedButtonClick"). | |

If 4.11 shows automatically detected events, stop: Meta's "automatic events"
setting on the Pixel is overriding the site. Switch it off in Events Manager →
the Pixel → Settings → "Automatic events", and note it in the evidence.

## Part 5 — Another device, another person

Use the second browser profile for this part. Nobody has answered the prompt in
it yet.

| # | Do this | Expected | Result |
| --- | --- | --- | --- |
| 5.1 | In the second profile, sign in as the same customer. | The prompt appears again. No request to Meta before answering. | |
| 5.2 | Make another paid order from the first browser. Do not answer the prompt in the second profile; reload it once. | The Purchase appears in Test Events once, sent by the first browser. The second profile makes no request to Meta. | |
| 5.3 | In the second profile, click **Allow**. | One request to `connect.facebook.net`. An `_fbp` cookie now exists. No new event. | |
| 5.4 | In the second profile, sign out. | Application → Cookies: `_fbp` is gone. The prompt is shown to the signed-out visitor. No request to `www.facebook.com/tr`. | |
| 5.5 | Sign in there as the second customer account. | The prompt appears for that account. No request to `www.facebook.com/tr`, and no `_fbp` cookie, until it answers. Leave it unanswered. | |

## Part 6 — Withdrawal, and allowing again

| # | Do this | Expected | Result |
| --- | --- | --- | --- |
| 6.1 | In the first browser, still signed in as the first customer, open the Privacy page and click **Turn off**. | `_fbp` cookie removed. No further request to `www.facebook.com/tr`. | |
| 6.2 | Make another paid order. Note its number. Reload several pages. This is the **withdrawn-period order**. | No Purchase in Test Events. No request to `connect.facebook.net` after a reload. | |
| 6.3 | In the second profile, sign out and sign in as the first customer again (that profile had allowed in 5.3). | No request to Meta. Its Privacy page shows "Turned off on this device." | |
| 6.4 | Open the Consent Center as the first customer. | `advertising_measurement` is shown as revoked. The `marketing`, `email`, `sms`, `push` and `whatsapp` entries are unchanged by anything in this run. | |
| 6.5 | In the first browser, on the Privacy page, click **Allow** again. Wait one minute. Reload twice. | One request to `connect.facebook.net`. **No Purchase** for the withdrawn-period order. | |
| 6.6 | Make one more paid order and return to the site. | Purchase appears once, for this order only. Still nothing for the before-consent order (4.2) or the withdrawn-period order (6.2). | |

## Part 7 — Switch it off

| # | Do this | Expected | Result |
| --- | --- | --- | --- |
| 7.1 | As admin, switch Enable Meta Pixel off and save. | Status shows "Not active". | |
| 7.2 | In a browser that had allowed, reload. | No request to Meta. No prompt. | |

## Part 8 — What Meta shows afterwards

Wait 30 minutes, then in Events Manager → the test Pixel → Overview and
Diagnostics:

| # | Check | Expected | Result |
| --- | --- | --- | --- |
| 8.1 | Event counts for the test period | Purchase: one for each of the orders in 4.4, 5.2 and 6.6 — three. Schedule: one. Lead: one. CompleteRegistration: none. | |
| 8.2 | Diagnostics | A "no PageView" notice is expected and acceptable. Any other diagnostic (duplicate events, missing currency, invalid value) is a finding. | |
| 8.3 | Event deduplication | No "duplicate" warnings. | |

## Evidence to keep

Nine items. Each needs a screenshot or export from the real run, with the time
visible. Nothing produced by the automated verification can stand in for any
of them.

**Owner check required:** the owner's exact nine evidence items could not be
recovered. E1–E9 below are a reconstruction from the available notes, not a
verified copy of the owner's list. Please have the owner review and correct
them before the real run. This reconstruction has no Sign Up evidence item;
under the current prospective-only rule, Sign Up is never sent (see below).

| # | Evidence | From step |
| --- | --- | --- |
| E1 | Network panel with the prompt visible and no request to Meta | 3.1 |
| E2 | Test Events after "Allow" with the before-consent order already paid: no Purchase, no CompleteRegistration | 4.3 |
| E3 | Test Events showing Purchase once, and the event detail: `value`, `currency`, empty advanced matching | 4.4, 4.5 |
| E4 | Test Events showing Schedule once | 4.9 |
| E5 | Test Events showing Lead once, for the second request only | 4.10 |
| E6 | Full list of event names received | 4.11 |
| E7 | Cookies panel after sign-out: no `_fbp` | 5.4 |
| E8 | Test Events after withdrawal and after allowing again: nothing for the withdrawn-period order, one Purchase for the later order | 6.2, 6.5, 6.6 |
| E9 | Overview counts and the Diagnostics tab, 30 minutes later | 8.1, 8.2 |

Sign Up has no evidence item of its own, because under the current rule there
is nothing to show: E2 and E6 record that it did not arrive. If the owner
decides Sign Up must be reported, this runbook needs a new step and a tenth
item once that is built.

Copy this block into the release ticket, fill it in, and attach the files.

```
Meta Pixel — Events Manager test evidence

Date and time (with time zone):
Staging address:
Commit tested (git SHA):
Test Pixel ID (last 4 digits only):
Tester (browser):
Tester (Events Manager):
Browsers and versions used:

Order numbers and payment times:
  before-consent order (4.2):
  time "Allow" was clicked (4.3):
  after-consent order (4.4):
  second-device order (5.2):
  withdrawn-period order (6.2):
  time "Allow" was clicked again (6.5):
  order after allowing again (6.6):

Result of each step (PASS / FAIL / NOT RUN, one line each for 1.1 to 8.3):

Evidence attached (file names):
  [ ] E1
  [ ] E2
  [ ] E3
  [ ] E4
  [ ] E5
  [ ] E6
  [ ] E7
  [ ] E8
  [ ] E9

Anything unexpected:

Automatic events setting on the Pixel (on / off, and whether it was changed):

Decision:  [ ] Safe to enable in production   [ ] Not safe — reasons above
Signed (name, role, date):
```

## If something fails

- **An event appears before consent, or after withdrawal:** stop, switch the
  Pixel off in the admin screen, and raise it as a blocking defect with the
  Network panel export (right-click → "Save all as HAR").
- **An event appears for the before-consent order or the withdrawn-period
  order:** the same. This is the rule the feature exists to keep.
- **CompleteRegistration appears:** stop and report it. It is not expected
  under the current rule, so something is not as documented.
- **A Purchase appears twice:** note both event IDs from Test Events. They
  should be identical (`wmpc.purchase.<hash>`); if they are, Meta has
  deduplicated them and the count is still one. If they differ, it is a defect.
- **Nothing appears at all:** check the site's Content-Security-Policy allows
  `https://connect.facebook.net` and `https://www.facebook.com`, and that no
  content blocker is active in the test browser.
