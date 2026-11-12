# Google Analytics 4 — console set-up and test runbook

**Status: NOT YET RUN.** No step on this page has been carried out by anyone.
It needs a real Google Analytics property and Google's servers, which the
development environment cannot reach.

The automated tests, and the development run in a real browser, show what
WMPC hands to Google's tag and what it asks of Google's reporting API. They
used a stand-in for Google's tag and for Google's API. **A stand-in is not
evidence for anything on this page.** Only this runbook shows what Google's
real tag does and what Google records.

Do not enable Google Analytics in production until this has been run on
staging and the evidence at the end of this page has been filled in and
signed.

Time needed: about two hours, plus a look at Google's reports a day later
(Part 12). Two people are ideal — one in Google Analytics, one in the browser.

Google renames its menus from time to time. The names below were written from
Google's public documentation, without access to a console, and may differ in
yours: the setting matters, not its label. Where a step says "request to
Google", open the browser's developer tools → Network and filter on `google`.

The guide to the integration is [google-analytics.md](google-analytics.md).

## What you need

- A **test** GA4 property with one web data stream for the staging address.
  Not the production property: this run sends test purchases.
- Edit access to that property, and a Google Cloud project in which you may
  create a service account.
- Staging with this build, a SUPER_ADMIN account, two customer accounts, and a
  way to complete a test payment and a refund.
- One product that is a pharmacy product (it has a medicine record) and is
  also visible in the general catalogue, and one ordinary product.
- Two browser profiles (or one browser and one private window).
- Google's [Tag Assistant](https://tagassistant.google.com/) open on the
  staging address. It shows every command on the queue, the consent state at
  each moment, and every request ("hit") with its destination.
- If Google Ads is used on this platform: a test Google Ads account or Google
  tag, for Part 9.

## Part 1 — Set-up in Google

| # | Do this | Why | Done |
| --- | --- | --- | --- |
| 1.1 | Google Analytics → Admin → Data streams → the web stream. Note the **Measurement ID** (`G-…`). | It goes into the admin card. | |
| 1.2 | In the stream: **Enhanced measurement** → the gear → Page views → advanced settings → untick **"Page changes based on browser history events"**. Leave "Page loads" as it is. | While it is ticked, Google's tag records a page view of its own on every in-site navigation, with the browser's full address — order ids and tokens included. WMPC cannot clean or stop that from the site's code. | |
| 1.3 | Still under Enhanced measurement: switch off **Site search**, **Form interactions**, **Outbound clicks**, **File downloads**, **Video engagement** and **Scrolls**, or accept them knowingly. | These are events Google's tag sends on its own, from the page as the browser sees it. "Site search" reads the search text out of the address; "Form interactions" reports form ids and names. None passes through WMPC's rules. | |
| 1.4 | In the stream → Configure tag settings → Admin (Manage Google tag): make sure this tag is **not combined** with another Google tag, and note whether **"Ignore duplicate instances of on-page configuration"** is on. | A combined tag makes two destinations one, and the routing in Part 9 stops meaning anything. With "ignore duplicate instances" on, Google keeps the page it was given first; WMPC also gives the page with every event, which steps 5.2–5.4 check. | |
| 1.5 | Admin → Property details. Note the numeric **Property ID**. | For the dashboard and "Test connection". | |
| 1.6 | Admin → Data collection: **Google signals** off. **User-provided data collection** off. | WMPC switches Google signals off for this property from the page as well; this is the property's own switch. User-provided data: Google Ads can set hashed contact details on the shared tag under the advertising permission (Part 9); a property that collects user-provided data would take them. | |
| 1.7 | Admin → Data retention: choose the retention period the privacy notice allows. | The owner's decision; not in this repository. | |
| 1.8 | Admin → Product links: note what is linked (Google Ads, BigQuery, …). | A link shares this property's data with another product. The owner's decision. | |
| 1.9 | Google Cloud console: enable the **Google Analytics Data API** and the **Google Analytics Admin API** for a project; create a **service account**; create a **JSON key** for it. | The server reads the reports as this account. The Admin API is used only to check the stream and step 1.2. | |
| 1.10 | Google Analytics → Admin → Property access management: add the service account's e-mail address with the role **Viewer**. | Read-only. The integration asks for the scope `analytics.readonly` and nothing else. | |

## Part 2 — Before it is switched on

| # | Do this | Expected | Result |
| --- | --- | --- | --- |
| 2.1 | Open the staging home page in a fresh browser profile. | No analytics prompt. No request to `googletagmanager.com` or `google-analytics.com` on account of this integration (if Google Ads is on and advertising was allowed in this profile, its requests are its own). | |
| 2.2 | In the console: `Object.keys(window).filter(k => k.startsWith('ga-disable-'))` | An empty list: a site with Google Analytics off sets nothing. | |
| 2.3 | Sign in as a customer; open the Privacy page. | The "Google Analytics" section of the policy is there; no "Allow / Turn off" control is shown under it while Google Analytics is off. | |

## Part 3 — Switch it on

| # | Do this | Expected | Result |
| --- | --- | --- | --- |
| 3.1 | As SUPER_ADMIN: Dashboard → Admin → Settings → **Google Analytics 4**. Enter the Measurement ID and the Property ID. Leave the Tag Manager field empty. Switch on **Enable Google Analytics**. Save. | Status: "Switched on, not verified". | |
| 3.2 | Paste the JSON key into the key field and store it. | The card shows the service account's e-mail address and the last four characters of the key id. The key itself is not shown again, here or in any response (check the Network panel). | |
| 3.3 | Click **Test connection**. | Steps: key accepted; Data API answers for the property; the Measurement ID is a web stream of the property; page-change tracking is **off** (step 1.2). "Recent activity" is expected to say none yet. Status: "at the last test Google answered for this property, but showed no recent activity". | |
| 3.4 | Temporarily tick the option from 1.2 again in Google, run the test, untick it, run the test again. | The first run reports page-change tracking as ON, in red; the second as off. | |
| 3.5 | Enter another property's numeric ID, save, test; then restore the right one. | "Not passed": the Measurement ID is not a stream of that property (or permission denied). The status falls back to "not verified". | |
| 3.6 | As an ADMIN who is not SUPER_ADMIN, try to enter a Tag Manager container ID and save. | Refused: only a Super Admin can set the container. | |

## Part 4 — Consent comes first

| # | Do this | Expected | Result |
| --- | --- | --- | --- |
| 4.1 | In the first profile, not signed in, load the home page with Tag Assistant attached. | The prompt "Allow Google Analytics?" appears — after any Meta or TikTok question has been answered (one question at a time), and about three seconds after the page where Visitor Intelligence is recording (Part 9b). No request to Google for the `G-` ID. No `_ga` cookie. | |
| 4.2 | In the console: `window['ga-disable-G-…']` (your Measurement ID). | `true` — switched off for this property before anyone has answered. | |
| 4.3 | Browse three pages without answering, one of them `/pharmacy`. | Still no request for the `G-` ID. The prompt is not shown on `/pharmacy`. | |
| 4.4 | Click **No thanks**. Reload. | The prompt does not return. No request for the `G-` ID. No `_ga*` cookie. `ga-disable-G-…` is `true`. | |
| 4.5 | Privacy page → "Google Analytics" → **Allow**. | One request to `googletagmanager.com/gtag/js?id=G-…`. Tag Assistant, consent commands in this order: updates that deny all four types (Google Ads' code writes these on every page, even while Google Ads is switched off — they come first); one default with everything denied; then an update granting `analytics_storage` **only**. After them a `config` for the `G-` ID and one `page_view`. **Tag Assistant reports no consent error**, and the consent state on the `page_view` is analytics granted, the three advertising types denied. `_ga` and `_ga_<stream>` cookies now exist. `ga-disable-G-…` is `false`. | |
| 4.6 | Look at that `page_view` hit. | `page_location` is the staging origin + `/privacy`, no query string. `page_title` is "Privacy policy" — the name WMPC gives the page, not the browser tab's title. Consent state on the hit: analytics granted, advertising denied (Tag Assistant → Consent; in the request, `gcs=G101` as Google documented that parameter when this was written). No user id (`uid`) parameter. | |
| 4.7 | Repeat 4.1 on a phone, or in a phone-sized window with touch emulation (so that the site's bottom navigation bar shows). | The question stands **above** the navigation bar. Both buttons are on the screen and can be tapped. On a short screen the text of the notice scrolls inside the box; the buttons stay in view. | |

## Part 5 — Pages

Switch on DebugView for this browser first: sign in as an admin in this
profile, open Dashboard → Admin → Google Analytics → "Check that the tag
works", switch it on, and sign out again. The switch is kept in this browser
only and applies from the next page load. Google Analytics → Admin → DebugView
then shows this browser's events as they arrive.

| # | Do this | Expected | Result |
| --- | --- | --- | --- |
| 5.1 | Navigate through five ordinary pages by clicking links (no reloads). | **Exactly one** `page_view` per page, in DebugView and in the Network panel. A second one per navigation means step 1.2 was not done. | |
| 5.2 | Open an invoice in the dashboard (`/dashboard/invoices/<id>`). | `page_location` ends in `/dashboard/invoices/[id]` — the pattern, with the brackets — not the real id. | |
| 5.3 | Open a product page of the ordinary product. | `page_location` ends in `/products/<its id>` (a real address: public content). The `page_view` arrives a moment later than on other pages: the product is checked first. | |
| 5.4 | Open `/search?q=shoes&utm_source=test&token=abc123`. | `page_location` ends in `/search?utm_source=test`. `token` and its value appear nowhere. The search text appears in no address — only as the `search_term` of the `search` event (Part 6). | |
| 5.5 | Go to `/pharmacy`, then to a health page, then to `/track/<anything>`. | No request for the `G-` ID while on those pages — not a page view, not a "user engagement" ping when leaving. `ga-disable-G-…` is `true` there and `false` again on the next ordinary page. | |
| 5.6 | From an excluded page, go to an ordinary page. | One `page_view`; its `page_referrer` is the bare origin, not the excluded page's address. | |
| 5.7 | Load an excluded page directly (paste the address, reload). | No request to `googletagmanager.com/gtag/js?id=G-…` at all. | |
| 5.8 | Open an address that does not exist. | `page_location` ends in `/(not-found)`, title "Page not found". | |
| 5.9 | In DebugView, open any event → parameters. | No parameter holds a name, an e-mail address, a phone number, an order number or anything that was typed. | |

## Part 6 — Shopping events, and pharmacy products

| # | Do this | Expected | Result |
| --- | --- | --- | --- |
| 6.1 | Open the catalogue (`/products`). | `view_item_list` with up to 24 items. The pharmacy product is **not** among the items, even if it is on the page. | |
| 6.2 | Search for the ordinary product by name. | `search` with the term in lower case, and `view_item_list`. | |
| 6.3 | Search for the pharmacy product by name. | **No `search` event.** If other products are in the results, a `view_item_list` without the pharmacy product. | |
| 6.4 | Search for an e-mail address, then for a phone number. | No `search` event for either. | |
| 6.5 | Click the ordinary product from the list; let its page load. | `select_item`, then `page_view` and `view_item` with id, name, store name, category, price and currency. | |
| 6.6 | Open the pharmacy product's page from the general catalogue. | **Nothing at all** for the `G-` ID: no `select_item`, no `page_view`, no `view_item`. `ga-disable-G-…` is `true` on that page. | |
| 6.7 | Add both products to the cart. Remove one unit of the ordinary product. | `add_to_cart` once, for the ordinary product only; `remove_from_cart` once. Nothing names the pharmacy product. | |
| 6.8 | Open the cart, then the checkout. | `view_cart` and `begin_checkout`, each once, without the pharmacy product. If a `value` is present, a `currency` is too. | |
| 6.9 | Reload the cart page twice. | One `view_cart` per load; no `add_to_cart` for the restored cart. | |
| 6.10 | Sign out and sign in with a password. Then sign in with Google, if configured. | `login` with `method: password`; for Google, `login` with `method: oauth` on the first ordinary page after the return page — not on the return page itself. Nothing identifies the account. | |

## Part 7 — Purchases and refunds

The rule: a purchase is reported only if the server holds a verified payment
for it, only once, and only if it happened after this person allowed
analytics on this device and for this account.

| # | Do this | Expected | Result |
| --- | --- | --- | --- |
| 7.1 | In the second profile, register a new customer — **customer A** — and sign in. **Do not answer the prompt.** Buy the ordinary product and complete the test payment. Note the order number and time: the **before-consent order**. | No request for the `G-` ID. | |
| 7.2 | Click **Allow**. Wait one minute. Reload twice. | Google Analytics starts. **No `purchase`** for the before-consent order — not now, not later. | |
| 7.3 | Buy the ordinary product again and complete the payment. Return to the site. The **after-consent order**. | Within a few seconds of the next page load: `purchase`, once. | |
| 7.4 | Open that `purchase` in DebugView. | `transaction_id` starts with `wmpc.` and is not the order number. `value` and `currency` are the order's own stored amount and currency. Items: id, name, store name, category, price, quantity. `add_payment_info` was sent at checkout with the kind of payment only. | |
| 7.5 | Reload three times. Open a second tab. In the first profile, sign in as customer A and allow analytics there. | No second `purchase` for that order, anywhere. | |
| 7.6 | Start a checkout and abandon it at the payment step. Start another and let the payment fail. Wait a minute; reload. | No `purchase` for either. | |
| 7.7 | Buy the pharmacy product, alone, and pay. Then buy the pharmacy product together with the ordinary one, and pay. | No `purchase` for either order — the mixed order is left out whole. | |
| 7.8 | Have the after-consent order (7.3) refunded and the refund completed. As the customer, load a page. | `refund`, once, with the same `transaction_id` as 7.4 and the refunded amount. | |
| 7.9 | Have the before-consent order (7.1) refunded. | **No `refund`**: its purchase was never reported. | |
| 7.10 | Pay for an order while the customer's only open tab is on an excluded page; then move to an ordinary page. | The `purchase` arrives from the ordinary page, once. | |

## Part 8 — Another device, another person, and withdrawal

| # | Do this | Expected | Result |
| --- | --- | --- | --- |
| 8.1 | In the first profile, sign out and sign in as another existing customer — **customer B** — who has never been asked on this device. | The prompt appears for B, although this browser said yes earlier as somebody else. No request for the `G-` ID, and the `_ga*` cookies are gone, until B answers. Leave it unanswered. | |
| 8.2 | In the second profile, as customer A, open the Privacy page and click **Turn off**. | No further request for the `G-` ID. `_ga*` cookies removed. `ga-disable-G-…` is `true`. | |
| 8.3 | Open the Consent Center as customer A. | `google_analytics_measurement` is revoked. `marketing`, `advertising_measurement`, `tiktok_measurement` and the channel consents are exactly as they were. | |
| 8.4 | In the first profile, sign in as customer A again (A allowed analytics on that device in 7.5). | That device turns itself off for A: no request for the `G-` ID; its Privacy page shows "Turned off on this device". | |
| 8.5 | As customer A, make a paid order during the withdrawn period. Then click **Allow** again on the Privacy page, wait a minute, reload. | No `purchase` for that order, before or after allowing again. | |
| 8.6 | As customer A, make one more paid order. | `purchase` once, for this order only. | |

## Part 9 — Beside Google Ads

Skip this part only if Google Ads will never be switched on for this
platform. Google Ads uses the same Google tag on the page, under the
advertising permission. This part checks that each integration reaches only
its own destination and that each permission governs only its own data. It is
the part of the design that rests most on how Google's tag behaves, and it has
never been run. (In development the same combinations were run in a real
browser on a stand-in for Google's tag. That shows what WMPC's code hands
over; it does not show what Google's tag does with it, and it is not evidence
for any row below.)

**On a phone, as `main` stands, the advertising question cannot be answered:**
it sits at the very bottom of the screen, under the site's navigation bar
(seen in the development run). While the Meta Pixel is switched on, the Google
Analytics question waits for that one — so on a phone it is then never asked.
Do this part on a desktop browser, and note for the owner whether a phone
behaves as described.

Set-up: Google Ads switched on in Dashboard → Admin → Marketing → Google Ads
with its **own** Google tag ID (`AW-…` or `GT-…`). **Never enter the Google
Analytics `G-` ID there.** As `main` stands, the advertising question is shown
only while the Meta Pixel is switched on, so switch the Meta Pixel on as well,
with a test Pixel; otherwise advertising cannot be allowed at all. In Tag
Assistant, two destinations should be visible once both are allowed: the `G-`
ID and Google Ads'.

| # | Do this | Expected | Result |
| --- | --- | --- | --- |
| 9.1 | Fresh profile. Allow **analytics**, refuse **advertising**. Browse five ordinary pages by clicking links. | Every `page_view` reaches the `G-` destination, with analytics consent granted on the hit (`gcs=G101`) and with the `_ga` client id — on the **second and later pages too**. Google Ads' destination is not configured at all and receives nothing. | |
| 9.2 | Same profile: Tag Assistant → Consent, across one navigation. | Google Ads' update denying all four types, immediately followed by an update granting `analytics_storage` again, before the `G-` `config` and `page_view`. | |
| 9.3 | Fresh profile. Refuse **analytics**, allow **advertising**. Browse, view a product, add it to the cart. | **Nothing** reaches the `G-` destination — no page view, no event, no cookieless ping. `ga-disable-G-…` is `true` throughout. No `_ga_<stream>` cookie for the Google Analytics stream. Google Ads' own events reach Google Ads' destination. | |
| 9.4 | Same profile: Tag Assistant → Consent. | `analytics_storage` is **granted** — by Google Ads, from the advertising choice, if its "analytics_storage" box is ticked. This is the open owner decision in the guide ("Decisions that need an owner", 3). Record what you see. | |
| 9.5 | Fresh profile. Allow both. View the ordinary product, add it to the cart. | The `G-` destination receives `view_item` and `add_to_cart` **once each**, with Google Analytics' parameters (store name as brand, no vendor id). Google Ads' events of the same name reach Google Ads' destination only. No event is recorded twice in DebugView. | |
| 9.6 | Same profile: open the pharmacy product's page and add it to the cart. | Nothing for the `G-` destination. (Google Ads does report it to its own destination: it has no pharmacy screening. Record what you see; it is decision 4 in the guide.) | |
| 9.7 | Same profile: go to `/pharmacy`, a health page and an invoice link. | Nothing for the `G-` destination; `ga-disable-G-…` is `true` there. | |
| 9.8 | Same profile: in DebugView, open several Google Analytics events → user properties and parameters. | No e-mail address, phone number or hashed value. Then register a new account with advertising allowed and enhanced conversions on in Google Ads, and look again: still none on the `G-` hits (step 1.6). | |
| 9.9 | Same profile: Network panel, any `G-` hit after a navigation. | `page_location` is Google Analytics' sanitised address — not the address Google Ads' `page_view` carried. | |
| 9.10 | Refuse both. Browse. | No request to `googletagmanager.com` at all on account of either integration. | |
| 9.11 | Allow Google Analytics, refuse advertising; leave a page open for a minute and click around quickly through ten pages. | No runaway: a handful of consent updates per navigation, not a stream of them. | |

If 9.1 fails — page views after the first arrive without the client id or
with analytics denied — Google's tag reads consent at a moment this design
did not expect. Stop, keep the Tag Assistant recording, and do not enable
both integrations together.

If 9.5 shows events twice, Google's tag does not route by `groups` and
`send_to` as documented, or the two tags are combined in Google's settings
(step 1.4).

## Part 9b — Beside Visitor Intelligence

Visitor Intelligence is the site's own visitor statistics (Super Admin →
Analytics Configuration). It is on by default and by default asks nobody. It
has nothing to do with Google, but it calls itself analytics and can ask a
question of its own, so the two must not be taken for each other on the
screen. Do this part with Google Analytics switched on and a fresh browser
profile for each row.

| # | Do this | Expected | Result |
| --- | --- | --- | --- |
| 9b.1 | Visitor Intelligence as delivered (tracking on, consent not required). Load the home page. | The prompt "Allow Google Analytics?" appears about three seconds after the page. No bar across the bottom. | |
| 9b.2 | In Analytics Configuration, switch "consent required" on. Fresh profile, load the home page, wait ten seconds. | A bar across the bottom with the button "Allow analytics". **No** Google Analytics prompt while it is there. | |
| 9b.3 | Click **Decline** on the bar. | The bar goes; the prompt "Allow Google Analytics?" appears within a second. No request for the `G-` ID: the answer to the bar was not an answer to the prompt. | |
| 9b.4 | Fresh profile; this time click **Allow analytics** on the bar. | Again the prompt appears, unanswered, and no request for the `G-` ID has been made. | |
| 9b.5 | Answer the prompt with **No thanks**. Look at the network log for `/visitor-intelligence/track`. | Requests to it continue or not exactly as the bar's answer decided; they are not affected by the prompt's answer. | |
| 9b.6 | Read the prompt and the bar side by side (a screenshot of each). | The prompt names Google Analytics in its heading and in every sentence. A person can tell which question is which. | |
| 9b.7 | On a phone (or phone-sized window with touch emulation), repeat 9b.2. | **Read this row before relying on phones.** Visitor Intelligence's bar sits at the very bottom of the screen, where the site's navigation bar is. In the development run its two buttons could not be tapped there, so the bar could not be answered — and the Google Analytics question, which waits for it, was never asked. Note what you see: if the bar cannot be answered on a phone, Google Analytics measures nobody on a phone while "consent required" is on. That is for the owner of Visitor Intelligence to fix. | |
| 9b.7a | Same window, a throttled connection ("Slow 3G"). | If both are ever on the screen together, the Google Analytics question lies above the bar and both of its buttons can be tapped; it does not disappear by itself. | |
| 9b.8 | Switch Visitor Intelligence's tracking off. Fresh profile. | The prompt appears as soon as Visitor Intelligence's server has said that it is off — within about a second of the page, not after three. | |

## Part 10 — Tag Manager (only if a container will be used)

A container replaces gtag.js; WMPC then hands the container data-layer
objects and the container holds the Google Analytics tag. The container must:

- contain one Google tag for the `G-` ID, with **"Send a page view event when
  this configuration loads" off**, firing only on WMPC's own events;
- take `page_location`, `page_referrer` and `page_title` from the data-layer
  variables of the same names, never from the built-in Page URL / Page Title
  variables;
- have **consent checks** on every tag (`analytics_storage` required);
- contain nothing else that reads the page, the address or forms. Anything
  published to the container runs on every page it loads on, outside WMPC's
  rules. Restrict who may publish.

| # | Do this | Expected | Result |
| --- | --- | --- | --- |
| 10.1 | As SUPER_ADMIN, enter the container ID and save. Allow Google Analytics in a fresh profile. | One request to `googletagmanager.com/gtm.js?id=GTM-…`; **no** request to `gtag/js`. | |
| 10.2 | Repeat 5.1–5.8 and 6.6. | The same results. In particular: one `page_view` per navigation, sanitised addresses, nothing in excluded areas or on a pharmacy product's page. | |
| 10.3 | Repeat 4.4 and 8.2. | The container's tags stop: nothing is sent after "No thanks" or "Turn off". | |

## Part 11 — Switch it off

| # | Do this | Expected | Result |
| --- | --- | --- | --- |
| 11.1 | As admin, switch **Enable Google Analytics** off and save. | Status: "Switched off — nothing is loaded for anyone". | |
| 11.2 | In a browser that had allowed, reload (allow up to 30 seconds for the cached configuration). | No request for the `G-` ID. No prompt. The `_ga*` cookies are removed. | |
| 11.3 | Check the audit log. | One `google_analytics_settings_update` entry per save, with the previous and new values; one `google_analytics_connection_test` per test; one `google_analytics_credentials_update` for the key; one `google_analytics_event_released` per purchase and refund in Parts 7 and 8 — and none for the orders that were not reported. | |

## Part 12 — What Google shows afterwards

Google's standard reports take a day or two. Come back to them.

| # | Check | Expected | Result |
| --- | --- | --- | --- |
| 12.1 | Reports → Engagement → Pages and screens, by page path. | Only pattern paths (`/dashboard/invoices/[id]`), the ten kinds of real path, and `/(not-found)`. No path under `/pharmacy`, `/health`, `/admin`, `/dashboard/admin`, `/invoice`, `/track`, `/auth`, `/reset-password`. No query strings other than campaign parameters. | |
| 12.2 | Reports → Monetisation → E-commerce purchases. | One purchase for each of the orders in 7.3, 7.10 and 8.6; one refund (7.8). Nothing for 7.1, 7.6, 7.7 and 8.5. Revenue equals the stored order amounts, in the stored currency. | |
| 12.3 | Events report. | Only the eighteen event names in the guide, plus whatever Enhanced measurement was knowingly left on in 1.3 and Google's own `session_start`, `first_visit`, `user_engagement`. | |
| 12.4 | The WMPC dashboard (Dashboard → Admin → Google Analytics), 7 days. | The same figures as Google's own reports for the period, without the "stand-in" notice. | |
| 12.5 | Admin → Data streams → the stream → consent settings. | Google reports that it receives consent signals for the stream. | |

## Evidence to keep

Screenshots or exports, with the date and the build's commit. Put them under
`docs/integrations/evidence/google-analytics/` in a folder of their own, and
record the result in the [verification report](google-analytics-verification.md).

| # | Evidence | From step |
| --- | --- | --- |
| E1 | Enhanced measurement settings, showing page-change tracking off | 1.2 |
| E2 | Data collection settings: Google signals off, user-provided data off | 1.6 |
| E3 | "Test connection" result, all steps | 3.3 |
| E4 | Network panel with the prompt visible and no request for the `G-` ID | 4.1 |
| E5 | Tag Assistant: consent default, the `analytics_storage` grant, the first hit | 4.5, 4.6 |
| E6 | One `page_view` per navigation; a pattern path; a stripped query string | 5.1, 5.2, 5.4 |
| E7 | Nothing sent in an excluded area and on a pharmacy product's page | 5.5, 6.6 |
| E8 | The `purchase` event's parameters; no purchase for the before-consent order | 7.2, 7.4 |
| E9 | Withdrawal on one device stopping another | 8.4 |
| E10 | Tag Assistant recordings for the four consent combinations with Google Ads | 9.1, 9.3, 9.5, 9.10 |
| E11 | Pages and screens report | 12.1 |
| E12 | E-commerce purchases report | 12.2 |

## Sign-off

| Role | Name | Date | Result (pass / fail, with step numbers) |
| --- | --- | --- | --- |
| Ran the browser steps | | | |
| Ran the Google Analytics steps | | | |
| Privacy / legal: consent wording and the settings in 1.6–1.8 | | | |
| Owner | | | |
