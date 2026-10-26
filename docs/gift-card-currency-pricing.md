# WMPC Gift Cards — currency conversion & pricing model

Status: implemented 2026-10-26 · Owner: platform payments · Audience: engineering, finance, support

## 1. The rule this document exists to protect

A gift card has **one value**, in **one currency** — the currency it is issued in.
Everything else a buyer sees is either that value restated at an audited exchange
rate (information), or the price of buying it (a charge). Those three numbers are
kept in separate fields, in separate columns and in separate API payloads, and no
code path is allowed to substitute one for another.

The defect that motivated this work: the NGN denomination ladder was a hardcoded
copy of the USD ladder multiplied by 1000, so a **$5 card was presented as
"₦5,000"** — a currency-symbol substitution dressed up as a conversion. At any
real rate (≈1550 NGN per USD at the time) the same card is **₦7,750**. No ladder
is hardcoded any more: every non-base ladder is derived from the canonical USD
ladder at a rate that carries a provider and a timestamp.

```
face value   $5.00 USD          what the card IS
display      ₦7,750.00 NGN      what that is worth where the buyer is (reference only)
price        $5.00 USD + fees   what the buyer PAYS, in the charge currency
```

## 2. Money representation

* All arithmetic runs in **integer minor units** (`bigint`) — see
  `backend/src/services/giftCardMoney.ts`. Floating point is never used for a
  financial calculation; where a legacy API boundary demands a `number` (the tax
  engine, `createOrder`), the value is composed exactly first and converted once
  at the boundary, then re-quantised to minor units on the way back in.
* Minor-unit exponents follow ISO-4217 (`NGN`/`USD`/`GBP` = 2, `JPY`/`XOF`/`UGX`
  = 0, `KWD`/`BHD` = 3). Rounding is **HALF_UP**, applied exactly once, at the
  target currency's minor unit.
* Exchange rates are fixed-point at 8 decimal places (`fx_rates.rate` is
  `DECIMAL(18,8)`), so an inverse or a triangulated rate is computed with integer
  division rather than a double.
* Every API payload carries both forms: `amount` (canonical decimal string),
  `minor_units` (exact integer as a string) and `formatted` (storefront label).

## 3. Where rates come from

Rates are **never** read live during a conversion and **never** hardcoded. The
only source of truth is the `fx_rates` table, written by the platform rate sync
(`backend/src/services/fxRateSync.service.ts`) and stamped with `provider`,
`source` and `retrieved_at`.

Provider adapters:

| code | what it is | credentials |
| --- | --- | --- |
| `open-er-api` | keyless public rate API (`https://open.er-api.com/v6/latest/{base}`); the provider's own `time_last_update_unix` is stored as the retrieval stamp | none |
| `rest-api` | any open-exchange-rates style endpoint (`FX_PROVIDER_BASE_URL`, `?base=&symbols=&access_key=`) | optional key in `secret_entries` (`fx_provider_api_key`) |
| `wmpc-reference` | the built-in reference table (`currencyRates.service.ts`), explicitly labelled `display-only` — a development fallback, **not** a market feed and never selected implicitly | none |

The default provider is **`open-er-api`** (`resolveGiftCardFxProvider`): a fresh
deployment derives its ladders from published market rates without any
credentials. Precedence is the administrator's gift-card setting →
`GIFT_CARD_FX_PROVIDER` → the platform listing-pricing provider, but only when
that provider is a real feed; `wmpc-reference` is skipped rather than inherited,
so the store can never quietly start quoting from a static table.

Resolution order in `backend/src/services/giftCardFx.service.ts`:

1. the exact stored pair (`USD → NGN`);
2. the inverse pair, inverted in fixed point;
3. triangulation through a pivot currency — `rate(A→B) = rate(P→B) ÷ rate(P→A)`,
   where each leg may itself be an inverse; the quote reports `via: "P"`;
4. identity for `A === B`.

A candidate is used only if it is **fresh** (`retrieved_at` within
`maxRateAgeMinutes`) and **positive**. Otherwise:

* one bounded provider refresh is attempted (`autoRefresh`, single-flight, and
  the sync writes an `fx_rate_syncs` audit row either way);
* if that still yields nothing, the conversion **fails closed**:
  * display paths return `status: "UNAVAILABLE"` with a reason — the storefront
    shows "no current rate" rather than a number;
  * charge paths throw `FX_RATE_UNAVAILABLE` / `FX_RATE_STALE`;
  * a currency whose ladder cannot be derived is **not published** at all, and is
    listed in the catalogue's `fx.unavailable_currencies`.

Resolved quotes are cached in-process for `cacheTtlMinutes` (default 15) and the
cache is cleared whenever the FX configuration changes.

## 4. Denomination ladders

* The canonical ladder lives in one place: `DEFAULT_USD_DENOMINATIONS` =
  `[5, 10, 20, 50, 100, 500, 1000]` USD. It is the only value list in source.
* For every other currency the ladder is `deriveDenominationLadder()`:
  `base value × audited rate`, HALF_UP to that currency's minor unit. At
  1 USD = 1550 NGN the NGN ladder is
  `7750 · 15500 · 31000 · 77500 · 155000 · 775000 · 1550000`.
* The design tier (the seven premium finishes) is the **index in the ladder**, so
  the tier→finish mapping is identical in every currency and a $5 card is always
  the first finish.
* Optional retail rounding (`ladderRetailStep`, per currency, off by default)
  rounds to a whole step, HALF_UP, and is recorded on the derived row.

Each `gift_card_denominations` row records how its value came to exist:

| `derivation` | meaning |
| --- | --- |
| `FX_DERIVED` | base value × the rate in `fx_rate`, from `fx_provider` at `fx_retrieved_at` |
| `ADMIN_FIXED` | pinned by an administrator; never re-derived automatically |
| `LEGACY_SEED` | seeded before provenance was recorded; still sellable, re-derived on the next refresh |

Seeding (`seedGiftCardCatalogue`) only derives and inserts a ladder when a
currency has no active derived rows — an existing catalogue is never churned, and
a rate outage can never empty the store.

Re-pricing is a separate, threshold-gated operation
(`refreshGiftCardDenominationLadders`): a ladder is refreshed only when the
largest per-tier deviation exceeds `ladderRefreshThresholdBps` (default 200 bps).
A refresh **inserts** the new denominations and marks the old ones
`superseded_by_id` / `superseded_at` + inactive. It never edits a `face_value`
(a card already sold must keep its value) and never touches `ADMIN_FIXED` rows.
It runs hourly from `backend/src/jobs/sweeps.job.ts` together with the rate
refresh, and on demand from the admin console (dry run first).

## 5. What the buyer pays

```
total = face value + platform fee + tax + disclosed conversion charge
```

* `platform fee` — `platformFeeBps` on the face value (default 0).
* `tax` — the platform tax engine (`resolveCheckoutTax`), the same engine
  `createOrder` runs, so the quoted total and the charged total use one formula.
  A quote marks tax `RESOLVED` when the engine answered and
  `RESOLVED_AT_CHECKOUT` when it did not (then the storefront says so).
* `conversion charge` — 0 unless an administrator enabled charging in a converted
  currency for that pair (`allow_purchase`, **off by default**). Cards are bought
  in their issuing currency.
* The checkout product's price is set to `face value + platform fee`, and
  `createOrder` re-reads that price from the database — the client never supplies
  a price.

The charge currency is the card's issuing currency. A wallet in another currency
is refused with `GIFT_CARD_WALLET_CURRENCY_MISMATCH` rather than silently
converted.

### Quote → purchase revalidation

`POST /api/v1/gift-cards/store/quote` recomputes the charge server-side and
returns `value`, `display`, `price`, the `fx` provenance and a **signed quote
token** (HMAC-SHA256 over denomination, currency, exact total, exact face value,
rate and expiry; 30-minute TTL). `POST …/purchase` then:

1. recomputes the charge from the denomination row and current fee policy;
2. verifies the token — `QUOTE_EXPIRED` (409) if it is stale or altered,
   `QUOTE_MISMATCH` (409) if it belongs to another card or currency,
   `PRICE_CHANGED` (409) if the total moved;
3. checks `expectedChargeAmount` (the figure the UI showed) against the recomputed
   total — `PRICE_CHANGED` (409) on any difference;
4. creates the order, and **refuses** to continue if the order engine's total is
   *higher* than the quote (`PRICE_CHANGED`, nothing charged); a *lower* total (a
   discount) is accepted and paid as recorded;
5. re-reads the order total immediately before payment and pays exactly that.

Both guards are pure functions (`verifyQuotedCharge`,
`assertOrderTotalWithinQuote`) so they are unit-tested independently of the flow.

## 6. What is stored

`gift_card_purchases` carries the whole decision:

| group | columns |
| --- | --- |
| value | `currency`, `face_value`, `face_value_minor_units` |
| charge | `charge_currency`, `charge_amount`, `charge_minor_units`, `charge_minor_digits` |
| decomposition | `platform_fee_amount`, `platform_fee_bps`, `tax_amount`, `conversion_charge_amount`, `conversion_markup_bps` |
| display | `display_currency`, `display_amount` |
| rate provenance | `fx_rate`, `fx_market_rate`, `fx_rate_provider`, `fx_rate_source`, `fx_rate_retrieved_at`, `fx_converted_at` |
| quote binding | `quote_token` (unique), `quote_expires_at`, `quote_expected_charge` |

`purchasePricingPayload()` renders one row into the shape used by the receipt, the
order history, the buyer's confirmation and the admin console, so the same numbers
appear everywhere and always reconcile:
`value + platform fee + tax + conversion charge = charge`.

## 7. Redemption and refunds

* Redeeming into a wallet **of the same currency** credits the identical amount,
  computed in minor units from `card.amount − Σ completed/partial redemptions`.
  A requested amount above the remaining balance is a hard error, never clamped.
* Redeeming across currencies requires an enabled `gift_card_fx_policies` row
  (`is_enabled`); otherwise the request is refused with
  `GIFT_CARD_CURRENCY_MISMATCH`. The credited amount is the card amount converted
  at the audited rate plus the policy's disclosed markup, and the redemption row,
  the wallet credit metadata and the lifecycle event all record the rate, its
  provider/source, its retrieval timestamp, both currencies and both minor-unit
  amounts. The card's stored value is never modified by a conversion.
* A refund returns **what was charged**, not the face value. The
  `refund.completed` webhook suspends the card and writes an audit row carrying
  `charged_amount`, the fee/tax/conversion decomposition, the rate provenance and
  how much of the card has already been redeemed (a partially redeemed card cannot
  be refunded in full).

`gift_card_fx_policies` has two independent permissions per pair:

| column | default | meaning |
| --- | --- | --- |
| `allow_display` | `true` | may this pair be used to *show* a converted value |
| `allow_purchase` | `false` | may this pair be used to *charge* a converted amount |

With no policy row at all, display conversion is still permitted whenever a fresh
provenanced rate exists (otherwise a new deployment could show nothing); charging
in a converted currency always requires an explicit row.

## 8. Configuration

Platform setting `giftcard.fx` (Super Admin → Gift Card store → Currency policy):

| key | default | purpose |
| --- | --- | --- |
| `baseCurrency` | `USD` | the currency the canonical ladder is written in |
| `provider` | `GIFT_CARD_FX_PROVIDER` env, else the listing-pricing provider if it is a real feed, else `open-er-api` | which adapter publishes rates |
| `cacheTtlMinutes` | 15 | how long a resolved quote is reused |
| `maxRateAgeMinutes` | 1440 | freshness limit before a rate is refused |
| `autoRefresh` | `true` | attempt one bounded provider refresh on a miss/stale rate |
| `conversionMarkupBps` | 0 | disclosed uplift applied to a converted **charge** |
| `platformFeeBps` | 0 | platform fee on the face value |
| `ladderRetailStep` | `{}` | optional per-currency retail rounding step |
| `ladderRefreshThresholdBps` | 200 | drift that triggers a ladder re-derivation |

Environment: `GIFT_CARD_FX_PROVIDER`, `FX_PROVIDER_BASE_URL`,
`OPEN_ER_API_BASE_URL` (see `.env.example`).

Admin endpoints (all audited; writes require `SUPER_ADMIN`):

```
GET  /api/v1/gift-cards/store/admin/fx                      config, live rates, cache, ladder comparison
PUT  /api/v1/gift-cards/store/admin/fx                      update the configuration above
POST /api/v1/gift-cards/store/admin/fx/refresh              force a provider rate sync now
POST /api/v1/gift-cards/store/admin/denominations/refresh   re-derive ladders ({ dryRun, currencies })
POST /api/v1/gift-cards/store/admin/fx-policies             per-pair policy (markup, max age, allow_display, allow_purchase)
GET  /api/v1/gift-cards/store/admin/design                  premium-finish availability (see §10)
PUT  /api/v1/gift-cards/store/admin/design                  withdraw/restore finishes, allow/deny customer choice
```

Buyer endpoints accept `displayCurrency` on the catalogue and the quote, and
`displayCurrency` + `quoteToken` + `expectedChargeAmount` on the purchase. The
display currency is presentation only: it never changes the issuing currency or
the amount charged.

## 9. Testing

* `backend/tests/giftCardMoney.test.ts` — the money engine: minor-unit
  conversion, HALF_UP rounding per currency exponent, basis points, fixed-point
  rate inversion/multiplication, price decomposition.
* `backend/tests/giftCardCurrencyConversion.test.ts` — ladder derivation for
  every enabled currency (including the $5 → ₦7,750 case and the JPY
  zero-decimal case), rate resolution/provenance/freshness/triangulation,
  fail-closed behaviour, caching, display vs price separation, quote-token
  binding, and platform-wide contract checks.
* `backend/tests/giftCardPurchaseFlow.test.ts` — one amount followed through
  ladder → charge → quote token → order total → purchase record → redemption for
  **all seven denominations in eleven currencies**, asserting digit-for-digit
  equality at every hop and that the guards refuse any total above the quote.
* `backend/tests/giftCardStoreAcceptance.test.ts` — catalogue/design invariants,
  including that no per-currency ladder remains in source.
* `backend/tests/giftCardFinishSelection.test.ts` — the premium-finish rules:
  the denomination→finish ladder, finish approval and refusal codes, and (with a
  database) that an administrator's change reaches the catalogue, the quote and
  the resolved purchase without a deployment.
* `frontend/tests/components/GiftCardStoreFinishes.test.tsx` — the buyer page:
  a session opens on the configured defaults, choosing a denomination or a
  finish updates the preview instantly with no catalogue refetch, and the
  chosen finish is what the quote, the checkout request and the confirmation
  all carry.

## 10. Premium finishes

Every denomination is issued in exactly one **configured** finish. The mapping
has a single source of truth and is never random, never price-inferred:

| tier | face value (USD ladder) | finish |
| --- | --- | --- |
| 0 | $5 | Premium Black |
| 1 | $10 | Real Silver |
| 2 | $20 | Real Gold |
| 3 | $50 | Black & Gold |
| 4 | $100 | Platinum Silver |
| 5 | $500 | Signature Gold |
| 6 | $1,000 | Black Gold VIP |

Derived ladders inherit the same tier order, so ₦7,750 (the $5 tier at 1550) is
Premium Black and ₦1,550,000 is Black Gold VIP.

**Where it lives.** `gift_card_denominations.theme_key` is the denomination's
default finish (seeded from `DEFAULT_TIER_THEMES` by ladder position) and
`alternate_theme_keys` are the administrator-approved alternatives. Platform
setting `giftcard.design` holds store-wide availability:

| key | default | purpose |
| --- | --- | --- |
| `unavailableThemes` | `[]` | finishes withdrawn from the customer page |
| `customerFinishChoice` | `true` | whether a buyer may pick an approved alternative |

**Resolution.** `approvedFinishes()` reduces a denomination's configuration to
what may actually be sold: the default (falling back along the tier ladder if it
has been withdrawn or is corrupt), plus the approved alternatives that are still
available. `assertApprovedFinish()` is the single gate used by the artwork
preview, the quote and the purchase, so all three — and the card that is issued —
answer identically. It refuses, never substitutes:

| code | when |
| --- | --- |
| `INVALID_THEME` | the key is not a WMPC finish |
| `THEME_UNAVAILABLE` | an administrator withdrew that finish |
| `THEME_CHOICE_DISABLED` | approved, but customer choice is switched off |
| `THEME_NOT_APPROVED` | a real finish that this denomination was not given |

**Buyer surface.** `GET /catalogue` publishes `themes` (available finishes only),
`design.customer_finish_choice`, and per denomination `theme`,
`default_theme_key`, `alternate_themes` and `finish_choice`. The quote and the
purchase accept `themeKey`; the quote answers with
`denomination.theme_is_default`, the approved set, and a `preview_url` that
renders the chosen finish (`…/front.png?theme=REAL_GOLD` — the default keeps the
clean, long-cached URL). Artwork previews accept the same `?theme=` parameter and
are validated by the same gate.

Selecting a denomination on the page resets the finish to that denomination's
own default, and a new page session always starts from the current configured
defaults — a stale choice is never carried onto a card that was not offered in
it. The finish does not change the money: face value, fees, tax and the charge
are identical whichever approved finish is on screen.

**Issued card.** `gift_card_purchases.theme_key` records the choice and the card
is stamped with it, so the receipt, the order history and the secure card view
show the finish the buyer was previewing. `GET /admin/design` and the
denomination editor (`PATCH /admin/denominations/:id` with `themeKey` /
`alternateThemeKeys`) are the administrator surface; writes require
`SUPER_ADMIN` and are audited as `gift_card.design_config_updated`.
