# Meta Pixel — security and privacy review

Review of the Meta Pixel integration in PR #186, as it stands after the owner
decisions of 10 November 2026. Read with the [integration guide](meta-pixel.md)
and the [verification report](meta-pixel-verification.md).

## Summary

- The Pixel is off by default. With it off, no page makes any request to Meta.
- With it on, nothing is requested from Meta and nothing is reported until the
  person using the browser has said yes — on that device, for themselves.
- Consent is prospective only. Only what a person does after saying yes is
  reported. Nothing from before is, and there is no backfill to switch on.
- Allowing advertising measurement is not permission to send marketing
  messages, and permission for messages is not consent to measurement. Each is
  its own consent, and tests hold them apart in both directions.
- Sign Up is never reported under this rule, because an account exists before
  it can consent. This needs an owner decision (below).
- Only four events can be reported, and only from records the server has
  stored. A browser cannot make up a conversion, a value or a currency.
- No name, email address, phone number, address or payment detail is sent to
  Meta by WMPC. The server never calls Meta.
- Four defects were found and fixed in the final review round. All four were in
  this PR's own first version; none reached `main`. The most serious would
  have changed customers' marketing-message preferences. They are listed under
  "Defects found and fixed" below.
- Not yet done, and required before production: the test against a real Pixel
  in Meta Events Manager, and sign-off on the consent wording. See "Decisions
  that need an owner".

## What goes where

| From | To | What | When |
| --- | --- | --- | --- |
| Any browser | WMPC API | Request for the public Pixel configuration | Every page load |
| WMPC API | Any browser | Whether the Pixel is on; if on, the Pixel ID, which events are on, the consent notice version | Same. Nothing else: no activation times, no admin identity |
| Browser (signed in, after "Allow") | WMPC API | The consent choice, for the Consent Center | On "Allow" and on "Turn off" |
| Browser (signed in, consenting) | WMPC API | The Pixel ID it loaded and this device's opt-in (account id, time, notice version) | At most once every 15 seconds per page |
| WMPC API | That browser | The account's unreported conversions: event name, event ID, and for a purchase the value and currency | In answer to the request above |
| Browser (consenting) | Meta | Request for Meta's script | After consent, on each page load |
| Browser (consenting) | Meta | One event per released conversion: event name, event ID, and for a purchase the value and currency | Once per conversion |
| Meta's script | Meta | What any third-party script on a page can read: page address, referrer, its own cookies, IP address, browser details | While it is loaded |
| WMPC server | Meta | **Nothing.** | Never |

The event ID is `wmpc.<event>.<hash>`. The hash is the first 32 hexadecimal
characters of a SHA-256 over the event name and the record's internal number.
It is there so that Meta can discard a repeat. Internal numbers are small
integers, so the hash should be treated as an opaque label, not as a secret:
someone who already knows an order's internal number could work out its event
ID. Meta is not given internal numbers.

## What WMPC stores

| Where | What | Why |
| --- | --- | --- |
| Platform setting `meta_pixel` | On/off, Pixel ID, event switches, when each event was switched on | Configuration. No credential of any kind is stored: the Pixel ID is public by nature |
| Audit log, `meta_pixel_settings_update` | Who changed the settings, old and new values | Accountability |
| Audit log, `meta_pixel_conversion_released` | Account, tenant, record, event, Pixel ID, value and currency for a purchase, and the consent relied on (account consent record id, version and time; device opt-in time and notice version; the moment consent took effect) | Proof of what was disclosed, on what basis, and that it happened after consent; also what prevents a second release |
| Consent Center, type `advertising_measurement` | Granted or revoked, notice version, times | The account-wide consent |
| The browser's local storage | Per person: allowed or declined, time, notice version. The list of event IDs already sent | The device-level consent; duplicate prevention |

## Abuse cases

Each row is covered by automated tests; the last column says where. "Browser
run" means the [real-browser verification](evidence/meta-pixel-pr186/README.md),
with its scenario number. The race check is in the same folder.

| Attempt | Outcome | Covered by |
| --- | --- | --- |
| A browser claims a purchase that was never paid, or names its own value | The claim request carries no event data; any extra field is rejected with 400. Value and currency are read from the stored order | Backend tests; browser run S5 |
| An order is paid, then cancelled or refunded before it is reported | Not released: cancellation time, CANCELLED or REFUNDED status, or any refund that is not rejected, each block it | Backend tests; browser run S4 |
| Someone calls the claim endpoint without a session | 401 | Backend tests; browser run S5 |
| A signed-in customer asks for another customer's conversions | Not possible: the account comes from the session, not from the request | Backend tests |
| A browser presents a device opt-in that belongs to another account, is dated in the future, or was given under an older notice | Nothing released (`device_required`) | Backend tests; browser run S5 |
| The account consented on one device; a second device, which was never asked, tries to report | Nothing released, and the second device does not even ask until its own prompt is answered | Frontend and backend tests; browser run S5 |
| A visitor's "yes" on a shared browser is reused for an account that signs in later, or one account's "yes" for the next account | Not reused. Each person is asked for themselves | Frontend tests; browser run S3, S8, S8b |
| The account withdraws on device A; device B, which had allowed, keeps reporting | Device B checks the account's consent before loading Meta's script, finds it withdrawn, turns itself off and removes Meta's cookies. The server refuses the claim in any case | Frontend and backend tests; browser run S7 |
| The same conversion is reported twice (refresh, second tab, second device, replayed request, many requests at once) | Released once, under a per-user lock, and recorded in the same transaction. The browser also refuses an event ID it has already sent | Backend and frontend tests; browser run S4, S5, totals; race check (40 simultaneous claims, with a control) |
| An admin switches the Pixel on to harvest history | Only activity after the event was switched on is eligible, and only from the moment each person consents | Backend tests; browser run S4, S6, S12 |
| A person allows measurement, and what they did earlier is then reported | Not released. A record must be dated at or after the consent moment: the later of the account's recorded consent and the device's opt-in. An order paid before "Allow" is never reported, then or later | Backend tests; browser run S4, S5, S8, S8b, S10, S12, totals; race check |
| A person withdraws, and later allows again; what they did while withdrawn is then reported | Not released. The new consent has a new time, and nothing before it counts | Backend tests; browser run S8 |
| A browser states an early opt-in time to reach back | No effect. The later of the two times is used, so the browser's time can only delay | Backend tests; browser run S4 |
| A request, or an admin, asks for a backfill | Rejected with 400. The settings and the claim accept no such field, and the code has no such option | Backend tests; browser run S1, S4 |
| The advertising-measurement consent is used to send marketing messages | Not possible: the campaign engine and the assistant read `marketing` and the channel's own consent, never `advertising_measurement`. Checked against the real campaign code for email, SMS, push, WhatsApp and in-app | Backend tests (`backend/tests/metaPixelConsentSeparation.test.ts`) |
| A marketing-messages consent is used as consent to measurement | Nothing released (`none`) | Backend tests |
| A non-admin changes the Pixel settings | 403. The generic settings endpoint refuses the `meta_pixel` key, so the validation cannot be bypassed | Backend tests; browser run S1 |
| An admin, or a compromised admin session, stores a credential or a script in the settings | The settings accept only on/off, a 10–20 digit ID and four switches; anything else is rejected with 400 | Backend tests; browser run S1 |
| The Pixel ID is changed while browsers still hold the old one | The claim is refused (`pixel_mismatch`) until the page reloads with the new ID | Backend tests |
| A tracking failure breaks sign-up, checkout or booking | Tracking has its own network calls, swallows its errors and is not imported by those flows. A blocked Meta script uses up no conversion | Frontend tests; browser run S9 |

Both Pixel endpoints sit behind the platform's general rate limiter, like any
other API call; the configuration request made on each page load counts
against the visitor's budget. The claim endpoint has no limiter of its own:
each claim is one short transaction under a per-user lock, and the browser asks
at most once every 15 seconds per page.

## Defects found and fixed in the final review round

All four were in the first version of this PR. None reached `main` or
production.

1. **Allowing the Pixel opted customers into marketing messages.** "Allow"
   recorded the shared `marketing` consent. The campaign engine reads that consent as permission to send
   marketing email, SMS, push and WhatsApp messages, and the AI agent runtime
   reads it too. So "Allow" on the Pixel prompt opted the customer into
   messages, and "Turn off" opted them out. Fixed: the Pixel now has its own
   consent type, `advertising_measurement`, which nothing else reads.
2. **A withdrawal on one device still let Meta's script load once on another.**
   A second device that had allowed would load the script on its next page
   load, and only then learn that the account had withdrawn. No conversion was
   released — the server refused — but the script request itself reaches Meta.
   Fixed: a signed-in browser now checks the account's consent first.
3. **A quick "Allow" after a withdrawal could be undone.** If a request for
   conversions was already on its way when the person chose "Allow", its answer
   ("withdrawn") could arrive afterwards and switch the device off again.
   Fixed: consent changes are sent one at a time, in the order they were made,
   and every read waits for them.
4. **Meta's cookie was left in the browser for the next person.** After a
   sign-out, or when another account signed in, the `_fbp` cookie set for the
   previous person stayed until someone said "No". Fixed: the cookies are
   removed as soon as the browser is used by someone who has not allowed
   measurement.

Earlier in the same round, before the browser run: a "yes" is no longer passed
from a visitor to an account or between accounts; the claim must carry the
device's own opt-in; cancelled and refunded orders are excluded; the claim and
settings bodies are strict; and each release records the consent it relied on.

## Changed by owner decision, 10 November 2026

Until this decision, consent released eligible conversions from the previous
72 hours, including ones from before the consent, and the prompt said so
("This includes any of these you did in the last 3 days"). The owner decided
that consent must be prospective only. What changed:

- A record is reported only if it is dated at or after the consent moment.
  The 72-hour figure remains only as an upper limit on how late a conversion
  may be reported. It can no longer bring anything in.
- The prompt, the Privacy Policy and the preference card now say that only
  what happens after "Allow" is shared. The sentence about the last 3 days is
  gone.
- The admin screen says the same, and marks Sign Up "Currently never sent".
- Each release record now also holds the moment consent took effect.
- The earlier behaviour was never deployed. No customer consented under the
  earlier wording, so the notice version stays at 1.

## Limits that remain

These are properties of the design, not defects. Each should be known to
whoever approves the feature.

1. **The device opt-in is stated by the browser.** The server checks that it is
   for the signed-in account, not dated in the future, and given under the
   current notice. It cannot prove which device sent it. A person who is signed
   in and deliberately sends a claim by hand can report their own conversions
   from a device that never showed the prompt — but only if their account
   already holds a valid consent, and only their own conversions. The same
   applies to the time the browser states for its opt-in: the server cannot
   check it. That is why the later of the two times is used. Nothing dated
   before the account's recorded consent, which the server's own clock sets, is
   ever reported. Between that time and a second device's true opt-in time, the
   server relies on what the second device states.
2. **Visitors who are not signed in have only the device record.** There is no
   server-side record of an anonymous "Allow". For them the only effect of
   "Allow" is that Meta's script loads; no event is sent.
3. **Sign Up is never reported, and the notices still mention it.** An account
   can only consent after it exists, so its creation always predates its
   consent. The switch, the prompt and the Privacy Policy still name sign-up.
   Telling people about a disclosure that does not happen is not a privacy
   breach, but it is not accurate either. See the decision below.
   A second consequence of the same rule: fewer conversions are reported than
   happen, because everything a person did before allowing is left out for
   good.
4. **A reported purchase cannot be recalled.** If an order is refunded after it
   was reported, the browser Pixel offers no way to retract the event.
5. **Open pages on other devices.** A page already open on another device
   learns of a withdrawal at its next page load, or the next time it asks the
   server for conversions. Until then Meta's script stays loaded on that page.
   The server releases nothing in the meantime.
6. **After an account change without a page reload,** Meta's library stays in
   the page's memory. It is told to stop (`fbq('consent', 'revoke')`), WMPC's
   dispatcher refuses to send, and Meta's cookies are removed. Whether Meta's
   real library makes any request in that state is not something the stand-in
   can show; it is step 5.4 of the Events Manager runbook.
7. **If the account's consent cannot be read,** nothing loads for a signed-in
   person. This under-reports rather than risk loading without consent.
8. **Switching the Pixel off** does not remove Meta cookies already set in
   browsers. They are inert while nothing loads.
9. **One Pixel for the whole platform.** The setting is platform-wide, not per
   tenant. Every tenant's consenting customers report to the same Pixel.
10. **Release is at most once.** If the answer to a claim is lost after the
    release is recorded, that conversion is never reported.
11. **A dependency on refunds being stored in the order's tenant.** The check
    "this order has no open refund" runs under the customer's tenant. Refunds
    created through the refunds API are stored in that tenant (confirmed in the
    browser run, scenario S4). If some future code stored a refund under a
    different tenant, the check would not see it.
12. **A re-granted consent keeps its old withdrawal time.** The Consent Center
    updates one row per person and type. After withdraw-then-allow, the row is
    GRANTED with a new grant time and still carries the earlier withdrawal
    time. This is how the Consent Center already worked; the release records
    hold the grant time that applied.
13. **The consent moment depends on the Consent Center keeping the latest
    grant time.** Today it does: every new grant is stamped by the server, and
    a grant on top of a grant is refused. A test fixes this in place. If the
    Consent Center were changed to keep the first grant time instead, activity
    from a withdrawn period would become reportable.
14. **An environment that ran an earlier build with the Pixel on.** Consents
    recorded there were given under the earlier wording, at notice version 1,
    and this build would accept them. No such environment is known. If one
    exists, clear its `advertising_measurement` records or raise the notice
    version before using this build there.

## Other places the code talks to Meta

- **WhatsApp gateway** — `backend/src/services/whatsapp/whatsApp.gateway.service.ts`.
  An older, separate feature that calls Meta's Graph API to send WhatsApp
  messages, with its own credentials and its own consent (`whatsapp`). It is
  the only backend file that names the Graph API host. It shares no code,
  setting or data with the Pixel.
- **Share links** — `frontend/src/components/blog/ArticleShare.tsx` has a
  "share on Facebook" link. It is a plain link that does nothing until clicked.

Tests assert this: no backend source file names Meta's script host or event
endpoint; the WhatsApp gateway is the only backend file that names the Graph
API host; and in the website's source the only Meta tracking address is the
address of Meta's script, in one place. No source file names a Meta access
token or the Conversions API.

## Decisions that need an owner

None of these can be settled in code review.

| Decision | Why it matters | Owner | Status |
| --- | --- | --- | --- |
| Approve the wording of the prompt and of the Privacy page section | It is the basis of the consent. The wording changed on 10 November 2026: it now says only what happens after "Allow" is shared | Privacy / legal | Open |
| Decide what to do about Sign Up (options below) | It is one of the four requested events and it is never reported under the prospective-only rule (limit 3 above) | Product owner + privacy / legal | Open |
| Confirm the lawful basis and update the record of processing; decide whether a data protection impact assessment is needed | A new disclosure of customer activity to a third party, under the Nigeria Data Protection Act and, where it applies, GDPR | Privacy / legal | Open |
| Accept Meta's Business Tools terms for the Pixel and confirm the transfer arrangements | Data goes to Meta, outside Nigeria | Privacy / legal | Open |
| Run the [Events Manager runbook](meta-pixel-events-manager-runbook.md) on staging and sign the evidence | The only proof of what Meta's real library does and records | Engineering + marketing | Open |
| Feature-freeze exception | The change was made during a freeze; see `docs/ops/owner-tickets/FF-2026-11-09-meta-pixel.md` | Freeze owner | Open |
| Decide how long release records are kept | They are audit-log rows and follow the audit log's retention today | Privacy / legal | Open |
| Review the two logistics audit writers, then re-pin the audit-writer census | Decided 10 November 2026: PR #186 does not pin 69. The two writers are recorded in `docs/ops/owner-tickets/AUDIT-2026-11-10-logistics-audit-writers.md`. The census test stays red until their owner acts | Owner of the logistics change | Open |

### Sign Up: the options

Sign Up cannot be reported while both of these hold: consent is prospective
only, and a person can consent only after their account exists. Nothing was
built to get around that. The options, for the owner:

| Option | What it means | What it needs |
| --- | --- | --- |
| A. Ask on the registration form | An unticked choice on the form. If ticked, consent is recorded at the moment the account is created, and the sign-up is reported | New consent wording on the form, approved by privacy / legal. A change to registration |
| B. A narrow exception | Report the sign-up if the person allows within the same session in which they registered | An explicit decision that this one event may predate consent, and wording that says so. It is an exception to the rule decided on 10 November |
| C. Leave it unreported | Remove sign-up from the prompt, the Privacy Policy and the admin switch, so that what is said matches what is done | A wording change and a notice-version decision. Three events instead of four |
| D. Carry forward a visitor's consent | If a visitor allowed on this device before registering, treat that as consent for the sign-up that follows | A decision that a signed-out visitor's "Allow" may cover an account created afterwards. Today a "yes" is never passed from a visitor to an account, by design |

Until one is chosen, the build does C in effect but not in wording: nothing is
sent, and the notices still mention sign-up.
