# Automatic country detection & local currency display

Status: implemented. Owner surface: storefront + checkout. Server authority:
`backend/src/localization/`.

## What it does

A visitor is localized automatically — no sign-in, no manual setup:

| Visitor in | Detected | Currency | Symbol | Locale |
|---|---|---|---|---|
| Nigeria | `NG` | `NGN` | ₦ | `en-NG` |
| United Kingdom | `GB` | `GBP` | £ | `en-GB` |
| United States | `US` | `USD` | $ | `en-US` |
| Germany / France / Spain | `DE` / `FR` / `ES` | `EUR` | € | `de-DE` / `fr-FR` / `es-ES` |
| Ghana | `GH` | `GHS` | GH₵ | `en-GH` |
| South Africa | `ZA` | `ZAR` | R | `en-ZA` |
| Canada / Australia | `CA` / `AU` | `CAD` / `AUD` | C$ / A$ | `en-CA` / `en-AU` |
| Japan | `JP` | `JPY` | ¥ | `ja-JP` (0 decimals) |
| Kuwait | `KW` | `KWD` | د.ك | `ar-KW` (3 decimals) |

Coverage is worldwide: `backend/src/localization/countryCurrency.ts` maps all
assigned ISO 3166-1 alpha-2 codes to the currency that country transacts in.
Nothing assumes a Nigerian visitor.

## Detection order (server, per request)

1. **Manual choice** — `wmpc_display_country` / `wmpc_display_currency` cookies
   (or explicit `?country=` / `?currency=` on `/localization/context`) with
   `wmpc_display_source=manual`. Manual always wins until reset.
2. **Trusted CDN geo header** — `CF-IPCountry`, `X-Vercel-IP-Country`,
   `X-Geo-Country`.
3. **IP geolocation** — keyless providers tried in order (`ipwho.is` →
   `ipapi.co` → `ip-api.com`), per-request wall-clock budget, per-provider
   timeout, cache keyed by SHA-256 of the address, circuit breaker on repeated
   failures. Private/loopback addresses are never sent to a provider, and the
   raw IP is never logged or stored.
4. **`Accept-Language` region subtag** (`en-GB` → GB).
5. **`WMPC_DEFAULT_COUNTRY`** (default `NG`).

Currency resolution is independent of country detection: a manual currency
("shop from Germany, price in USD") is honoured on its own, otherwise the
market's currency from the `countries` table (operator override) or the static
registry decides.

## Prices

* **Display conversion is server-side and stateless per request.** The
  storefront asks `POST /api/v1/localization/prices` with `{ currency, items[] }`
  and receives converted decimal strings. Batched: one request per render
  batch, one rate snapshot per batch, so cards, cart and checkout agree to the
  last minor unit.
* **The browser never receives a rate it must apply.** The endpoint is
  `.strict()` and rejects a body containing `rate`, `rates` or `provider` with
  `CLIENT_RATES_REJECTED`. The old client-side paths are gone: `formatNaira()`
  now formats NGN and nothing else (it used to multiply by a hardcoded demo
  table), `initCurrencyRates()` is a documented no-op, and the DOM translator
  no longer rewrites `₦` text nodes when a currency is selected — it only
  translates copy.
* **Decimal arithmetic only.** Conversion uses `Prisma.Decimal`; the rate is
  never rounded, the converted amount is rounded once, HALF_UP, to the target
  currency's ISO 4217 minor units (JPY 0, NGN/USD/GBP 2, KWD/BHD 3).
* **The seller's listing is never rewritten.** Every response carries
  `originalAmount` + `originalCurrency` beside the converted figure.
* **No invented or stale rates.** A rate is usable only if it is in `fx_rates`
  and inside the pricing freshness window (`fx.policy.maxRateAgeMinutes`,
  default 24h). Otherwise the conversion is `UNAVAILABLE`, or — when
  `WMPC_FX_BUNDLED_FALLBACK` is enabled — an `ESTIMATED` figure from the
  bundled reference table, labelled as such in the API and the UI, carrying the
  table's publication date instead of a fake retrieval timestamp.

## Exchange-rate lifecycle

```
scheduled job (FX_SYNC_INTERVAL_MINUTES, default 240)
   └─ provider: WMPC_FX_DISPLAY_PROVIDER (open-er-api) → rest-api (if configured)
        └─ fx_rates rows: rate + provider + retrieved_at + source
             └─ fx_rate_syncs audit row: SUCCESS | PARTIAL | FAILED
                  └─ POST /localization/prices reads only these rows
```

Failed cycles are logged and audited; the storefront keeps showing listed
prices. `GET /localization/rates/health` exposes the current provider,
retrieval time, age and staleness for operators.

## Cart, checkout, ledgers

* Carts and checkout print the **actual charge amount and currency** and the
  converted figure next to it, marked "estimated / converted for display only"
  (`ChargeCurrencyNotice`, `LocalizedPrice variant="estimate"`).
* Orders, payments, refunds, invoices and ledger entries are unchanged: they
  keep the transaction currency and amount. No module outside the localization
  and display layer reads a converted amount.
* A payment provider that cannot settle the display currency is never asked to:
  the charge currency is the listing/order currency.

## Vendor dashboard

Vendors keep listing in their own currency. Their dashboards (product list,
editor, analytics, orders) show the original amount with `formatMoney`, which
never converts. A customer's display currency changes nothing in a vendor's
record or payout.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/v1/localization/context` | country, currency, symbol, locale, source, rate health |
| `GET` | `/api/v1/localization/countries` | worldwide country → currency list (cached 24h) |
| `GET` | `/api/v1/localization/display-currencies` | approved ISO 4217 display currencies |
| `POST` | `/api/v1/localization/prices` | batch conversion (server authority, rate-limited) |
| `GET` | `/api/v1/localization/rates/health` | provider, retrieval time, staleness |

`/context` and `/prices` are `private, no-store` and `Vary` on cookie +
`Accept-Language` + geo headers, so an edge cache can never serve one visitor's
country to another.

## Configuration

See the `Automatic country detection & local currency display` block in
`backend/.env.example`. All knobs have safe defaults; nothing must be set for
the feature to work.

## Tests

* `backend/tests/displayLocalization.test.ts` — ISO 4217 validation and minor
  units, worldwide country mapping, the full detection order, IP provider
  fallback/caching/circuit breaker, manual override precedence, freshness
  (fresh → live, stale → disclosed estimate, none → unavailable), decimal
  rounding at 0/2/3 decimals, batch consistency, and the FX schedule never
  using the bundled table as a provider.
* `frontend/tests/lib/displayCurrency.test.ts` — preference persistence and
  validation, one request per batch, no request for same-currency prices,
  back-off on failure, formatting.
* `frontend/tests/components/CountryCurrencySelector.test.tsx` — manual
  selection, independent currency choice, reset to automatic detection.
* `frontend/tests/lib/domPreferenceObserver.test.ts` — a translation pass never
  rewrites an amount, a symbol or a converted price.
