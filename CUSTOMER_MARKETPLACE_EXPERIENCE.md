# WMPC — Customer Marketplace Experience & Mobile App update

**Date:** 2026-10-04 · **Branch:** `arena/01a108c1-wmpc`
**Method:** AUDIT → MAP → VERIFY → EXTEND (spec §44)

This is an **update to the existing WINDELS Marketplace Community**, not a new
marketplace. Every item below was first audited against the real repository
(schema, services, routes, screens) before anything was written. Where the
functionality already existed it was reused; only genuine gaps were built.

---

## 1. Audit result — what already existed

The platform already implemented the large majority of the specification. The
following were verified present and were **not** rebuilt:

| Spec item | Where it already lives |
|---|---|
| §1 Registration, §3 Customer login, §4 Forgot password | `auth.service.ts`, `/customer/login`, `/customer/register`, `/forgot-password`, `/reset-password` |
| §2 Social signup | existing auth architecture |
| §5 Homepage | `HomepageRenderer` multi-template homepage system |
| §7 Global search (incl. AI/image/voice) | `search.service.ts`, `imageSearch.service.ts`, `voiceSearch.service.ts` |
| §10 Vendor store page | `/stores/[vendorId]`, `vendorStore.service.ts` |
| §11–§13 Categories, listing, product details | `product.service.ts`, `unifiedProduct`, `productTypeEngine`, 360°/3D viewers |
| §14–§15 Cart and multi-vendor cart | `cartStorage.ts`, `order.service.ts` (per-vendor orders, earnings, settlement) |
| §16 Addresses, §17 Promo codes | existing address + `coupon.service.ts` / `promotion.service.ts` |
| §18 Gift cards, §19 Wallet, §21 Loyalty | `giftCardCheckout.service.ts`, `wallet.service.ts`, `loyalty.service.ts` |
| §22–§26 Payments, checkout, orders | `paymentGateway.service.ts` (multi-provider), `order.service.ts`, `/orders` |
| §27 Notifications | `notification.service.ts` + WhatsApp/Telegram/SMS/email providers |
| §28 Wishlist, §29 Filter & sort | `wishlist.service.ts`, `search.service.ts` |
| §30 Profile, §32 Wallet history | `/profile`, `/wallet`, `GET /wallet/transactions` |
| §37 WhatsApp & Telegram | `whatsapp/`, `telegram/`, `/checkout/wa`, `/checkout/tg` |
| §38 AI discovery | `aiRecommendation.service.ts`, `productDiscovery.service.ts` |
| §41 Super Admin control | `platformFeatureControl` registry (167 → **168** capabilities) |
| §42 Security | RLS on 701 tenant-bound tables, RBAC, rate limiting, upload scanning |

## 2. Verified gaps — what this update built

| # | Gap found | What was added |
|---|---|---|
| §6 | `BannerAd` had no description, entity destination, priority, audience or geo targeting, and **no update endpoint** | Schema columns + pure `bannerMatchesViewer` / `rankBanners` / `resolveBannerDestination`, `listCustomerBanners`, `updateBanner`, `PUT /monetization/admin/banners/:id` |
| §8/§9 | **No public vendor directory API at all** — vendors could only be opened by id | `vendorDiscovery.service.ts` + `GET /vendors`, with vendor cards, ratings, promoted status and location-scope filtering |
| §18/§20/§22 | No single authority for the gift-card → wallet → provider split; no wallet auto-deduct anywhere | `checkoutPaymentPlan.service.ts` (`planCheckoutPayment`, `availablePaymentMethods`) + `POST /checkout/quote` |
| §20/§35 | No customer preferences: no currency, language or auto-deduct setting | `CustomerPreference` model, `customerPreference.service.ts`, `GET/PUT /customer/preferences` |
| §22/§41 | Cash on Delivery was not a Super Admin switch | `payments.methods.cash_on_delivery` added to the feature catalog |
| §31 | No payment-history page (the API existed, nothing consumed it) | `/account/payments`, kept distinct from the wallet ledger at `/wallet` |
| §33 | No About WMPC page | `/about` (server-rendered, indexable) |
| §34 | No share affordance | `ShareWmpc` — native share sheet, clipboard fallback, no hard-coded store URLs; wired into product pages, vendor stores and About |
| §6 | Banners could only be created and deleted — no edit, no reversible pause | Edit form + Pause/Resume on `/dashboard/admin/monetization` over `PUT /monetization/admin/banners/:id` |
| §18/§20 | Web checkout collected a gift card code but never showed the split | `/checkout` now previews gift card → wallet → remaining via `POST /checkout/quote`, matching mobile |
| §18/§42 | **Introduced by this update.** `POST /checkout/quote` accepts a gift card code and reports the balance it would cover, but shipped with no gift-card rate limit. Being read-only it has none of a real checkout's friction, making it a *cheaper* brute-force oracle for codes and PINs than redemption | `giftCardRedemptionLimiter` applied (30/min/IP). 5 tests, one of which fails any future route that accepts a gift card code without a limiter |
| §42 | **Security — introduced by this update, found by auditing my own code.** The new admin contact queue ran in a platform-wide context that bypasses RLS, but `GET /contact/admin` and `PUT /contact/admin/:id/status` allow `ADMIN` as well as `SUPER_ADMIN`. A tenant admin could therefore read and re-status every other tenant's contact messages, including reporter name, email, phone and order number | Scoped to the caller's tenant unless they are a platform SUPER_ADMIN; cross-tenant update returns 404 (not 403) so ids cannot be probed; the update runs under the ambient context so RLS remains the enforcement point. 7 tests |
| §37/§42 | **Security.** Both channel webhooks authenticated **fail-open**. Telegram's `verifyWebhookSecret` returned `true` when no secret token was configured ("allow in sandbox" — but nothing distinguished sandbox from production), and WhatsApp treated a missing `rawBody` as a valid Meta signature. Both payloads carry the sender's identity, so an accepted forgery lets an attacker impersonate a customer and drive the shopping assistant — cart, checkout, address — on their behalf | Both fail closed. 7 tests, including a positive control proving correctly-signed traffic still processes |
| §42 | **Security.** The WINDELS outbound webhook gateway generated its HMAC-SHA256 signing secret with `Math.random()` + `Date.now()` — not a CSPRNG, and a guessable tail. An attacker able to predict it could forge a validly-signed WINDELS event | `randomBytes(32)`. 5 tests, including one asserting the weak generator is absent from the source |
| §38 (and the no-fabrication rule generally) | The mobile service substituted a bundled `DEMO_*` catalogue — invented products, prices, `stock: 20`, `4.8` ratings, invented vendors — whenever an endpoint failed **or returned an empty list**, across feed, categories, search, image search, voice search and product-by-id. A customer could search, see "In stock (20)" and add a product that does not exist to their cart | All substitutions gated behind `DEMO_MODE`, a default-off flag. Normal builds return the honest empty result; `getProduct` returns `null` rather than a fabricated product. 8 tests pin this |
| §13 | The product page clamped the quantity stepper to `product.stock \|\| 99`, so unknown stock allowed 99 units | `maxOrderableQty()` — real stock, 0 when out of stock, 1 when unknown |
| §12 | The vendor product form pre-filled `stock` with `10` | Defaults to `0`; availability is never invented on the vendor's behalf |
| §8/§39 | The mobile home screen derived its vendor list from the product feed, inferring each vendor's rating from one product and **defaulting it to 4.5** — review scores that did not exist | `fetchVendors()` calls the same `GET /vendors` the web uses; an unreviewed vendor now shows "No reviews yet", not a number |
| §31 | Mobile had a wallet ledger but no payment history | Wallet screen gained a Wallet ledger / Payments toggle — two lists, never merged |
| §34 | Share existed on web only | `shareWmpc()` using the OS share sheet, URL built from the configured `WEB_BASE_URL` |
| §36 | No contact form; support tickets required an account | `ContactMessage` model, `contact.service.ts`, `POST /contact` (guest-capable, rate-limited), reference numbers, admin + customer notifications |
| §40 | Mobile Wishlist and Settings were placeholder shells | Real `WishlistScreen` and `SettingsScreen` against the existing APIs |

## 3. Design decisions worth knowing

**The payment plan does not move money.** `planCheckoutPayment` is pure and
read-only. Redemption and debiting stay inside `order.service`'s atomic
checkout transaction, so calling `/checkout/quote` repeatedly can never
double-redeem a gift card or double-charge a wallet. The instrument order is
fixed — gift card, then wallet, then provider — and each instrument is capped
at the remaining balance due, which is what makes the parts always re-sum to
exactly the order total.

**Expired banners cannot be served.** The live-window filter is applied in SQL
*and* re-asserted in `listCustomerBanners`, and a geo-restricted banner is
never shown to a viewer whose location is unknown (fail closed, not open).

**No second settings system.** `CustomerPreference` holds only per-customer
choices. Platform-wide switches remain in the Super Admin feature registry and
notification channel opt-ins remain in `NotificationPreference`.

**Location privacy (§9/§16).** Vendor discovery matches against the vendor's
own declared display scope using country/state/city **ids**. No coordinates are
read and none are returned.

**Customer isolation (§42).** Every new authenticated endpoint derives the
user id from the session, never the request body. `POST /contact` ignores a
body-supplied `userId`, so nobody can file a message as another customer.

## 4. Test results

Run: `npm --prefix backend test`, `npm --prefix frontend run typecheck/lint`,
`npm --prefix mobile run typecheck/lint/test`.

| Area | Result |
|---|---|
| Backend suite | **2534 passed**, 0 failed, 203 skipped (265 files) |
| New backend tests | 72 added across 8 files (payment plan, banner targeting, vendor discovery, settings/contact, webhook signing secret, channel webhook fail-closed, contact tenant isolation, gift card code exposure) |
| Backend lint + typecheck | clean |
| Frontend tests | **132 passed** (7 ShareWmpc, 5 stock limits) |
| Every endpoint added by this update | has at least one web or mobile consumer (re-checked by grep) |
| Frontend typecheck + lint | clean (0 errors) |
| Frontend build | green · 102 kB shared First Load JS (budget 250) |
| Mobile typecheck + test | clean, **27 passed** (15 new: vendor discovery, share URL, demo-data gating) |
| Mobile lint | 0 errors, 3 warnings (all pre-existing, unchanged) |

New customer routes, all building as static pages: `/about`, `/contact`,
`/settings`, `/stores`, `/account/payments`. All are reachable — the customer
sidebar gained Vendors, Payments, Contact WMPC and Settings, and the public
navbar gained Vendors, About and Contact. Admin sidebars gained a Contact
queue at `/dashboard/admin/contact` (§36 triage for guest messages, which
cannot open a user-scoped support ticket).

### Census/artifact guards re-pinned (with reasons)

Adding two tables and one feature key moves numbers the repo deliberately
pins. Each was re-pinned only after checking the number was right:

- RLS tenant-bound tables 699 → **701** (`customer_preferences`, `contact_messages`)
- FORCE-RLS candidates 670 → **672**; cutover SQL regenerated
- Feature catalog 167 → **168**, financial tier 38 → **39** (COD)
- `auditLog.create` sites 39 → **40** (`updateBanner`)
- `withTenantContext` spans 1032 → **1037**, files 232 → **234**
- Personal-data registry: both new tables classified (ERASE, exportable)
- Derived artifacts regenerated: OpenAPI, GraphQL, diagrams, docs portal, SDK, baseline migration

## 5. Honest status — NOT claimed as passing

Per spec §45, the following are **not** claimed as verified:

- **External integrations (§37 WhatsApp/Telegram checkout, §22 live Paystack/
  Flutterwave/Stripe charges)** — the code paths exist and are unit-tested, but
  no live provider credentials are configured in this environment, so no
  end-to-end payment or messaging journey has actually been executed. Marking
  these PASS would be false.
- **§43 end-to-end journey** — exercised at the unit/contract level only. A real
  run needs a seeded database, Redis, and provider sandboxes.
- **§38 AI discovery** — depends on `ai_platform` being enabled with a
  configured model provider.
- **§2 social login** — requires Google/Facebook OAuth credentials.

## 6. Migration

```bash
npx prisma migrate deploy   # 20261004120000_customer_marketplace_experience
```

Rollback: `backend/scripts/customer-marketplace-experience-rollback.sql`.


## Behaviour change operators must know about

Telegram webhook processing now **rejects** updates when no
`X-Telegram-Bot-Api-Secret-Token` secret is configured, where it previously
accepted them. Any deployment running the Telegram channel without a
configured secret will stop processing updates until one is set. That is the
intended outcome — such a deployment was accepting forged updates from
anyone — but it is a live behaviour change, not a silent internal fix.

## Required operator action (not something code can do safely)

The WINDELS webhook signing secret is only generated on **create**. A gateway
already registered before this fix keeps its weak `Math.random()` secret in
`webhook_gateways.secret`. Rotating it automatically would silently break
signature verification for the configured peer, so it is deliberately left
alone. An operator should rotate that row and re-share the secret with the
WINDELS AI OS endpoint during a maintenance window.
