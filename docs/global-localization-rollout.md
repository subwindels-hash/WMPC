# Global market presentation — initial rollout

This is a foundation, **not a worldwide commerce or compliance launch**. The
frontend has one market-profile registry (`marketLocalization.ts`) for ten
initial markets (NG, GB, US, CA, DE, FR, AE, ZA, IN, AU), with a neutral
fallback for the other registration countries. A selected country does not
mean that WMPC or a seller can serve that country. Other countries have no
configured local currency or local commercial rules in this registry.

## Detection and preferences

The no-store `/api/localization/country` endpoint optionally reads a hosting
country header. Set `WMPC_GEO_COUNTRY_HEADER` to `cf-ipcountry` or
`x-vercel-ip-country` **only** when all requests pass through a trusted
Cloudflare or Vercel ingress that removes client-supplied versions of the
header and overwrites them. Block direct origin access. Otherwise leave it
unset: these headers are forgeable and are never authentication, tax, fraud,
shipping or payment inputs. Invalid/unknown country values fall back to browser
region/timezone, then NG. No IP address is stored or sent to a third party by
this feature. The endpoint is private/no-store and the service worker excludes
API responses from its cache. Page HTML is not varied by geo; preferences are
applied client-side, so initial server-rendered content is not localized.

Manual country selection and language/currency choices persist in localStorage;
a country switch changes presentation defaults but does not alter the cart or
an already-entered checkout destination. Language and currency may subsequently
be overridden independently. Existing translation coverage is incomplete.
Profiles describe presentation preferences, not supported payment/fulfilment
markets. No claims are made about a local legal entity, seller or shipping origin.

## Money and commerce safeguards

The existing `/currency/rates` service returns static REFERENCE rates and labels
its refresh time as a cache time, not a market quote. Shared listing display no
longer falls back to these rates; where an audited server-recorded conversion is
unavailable it shows the original amount instead. `formatMoney` likewise shows
the original NGN amount rather than using the reference table. This does not
fix all independent pricing paths across the large application; audit them
before claiming that no stale conversion is displayed. Checkout continues to
show and settle NGN, not the chosen display currency. The new country selector
is not an authoritative currency conversion or tax engine.

Checkout gets a presentation-based initial country and local region label, but
continues using server-returned delivery options and quotes. External card
options are withheld in this checkout UI because the existing gateway endpoint
only checks whether keys exist; it does not certify operational availability by
country. This is a UI restriction, not a server-side enforcement change. Wallet
and gift card flows are existing functionality, not certified worldwide. A
production launch still needs server-enforced country/payment eligibility,
provider readiness and monitoring, complete address/postcode support, item
availability, tax calculation, fulfillment coverage and verified local legal,
refund, customer support and consumer-protection policies.

## SEO and next steps

There are no distinct localized content URLs yet, so no speculative hreflang
links are emitted. Build real indexable localized routes and translated metadata,
canonical URLs, sitemaps and hreflang only when corresponding content exists.
Do not vary cached HTML by IP or cookie without an explicit cache partitioning
strategy. Existing site-wide content, invoice/payment flows and translations
need a comprehensive localization audit. Accurate rates need a licensed,
monitored source, freshness policy, decimal-safe authoritative snapshots and
clear checkout settlement. Product-specific tax, pricing, legal review and
integration contracts are prerequisites before describing a country as supported.
