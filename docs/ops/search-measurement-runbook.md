# Search measurement runbook

## Purpose

The search-quality dashboard at `/dashboard/admin/search-quality` measures the customer text-search path from observed server requests and attributed result clicks. It answers:

- How many searches occurred?
- Which queries repeatedly returned no products?
- What percentage of searches produced a result click?
- How long did the server search path take?
- Which query language has the greatest demand?

## Data path

1. `GET /api/v1/search?q=...` executes the authoritative search and records query, normalized query, result count, zero-result state, selected non-sensitive filters, duration, and authenticated user ID when available.
2. The response metadata includes an HMAC-signed tracking token binding the measurement to the returned product IDs; no unsigned identifier can mutate attribution.
3. Clicking a product sends token, product ID, and one-based result position to `POST /api/v1/search/click`.
4. The server validates the signature, confirms the product belonged to that result set and remains active, then records only the first click for that search.
5. `GET /api/v1/search/measurement?days=30` returns an admin-only aggregate over up to 10,000 recent searches.

Measurement failures never break customer search or navigation. They are therefore observable product analytics, not a checkout dependency.

## Metric definitions

- **Zero-result rate**: measured searches with `results_count = 0` divided by measured searches.
- **Click-through rate**: searches with at least one attributed product click divided by measured searches. It is search-level CTR, not click/impression CTR.
- **Average duration**: arithmetic mean of recorded server durations. It does not include browser rendering or product-detail loading.
- **Top queries**: normalized query groups ordered by search count.
- **Zero-result opportunities**: normalized query groups ordered by zero-result count.

When the 10,000-row analysis cap is reached, the API returns `sampleCapped: true`; use warehouse reporting before making long-period claims.

## Operating guidance

- Review repeated zero-result queries weekly. Verify genuine customer intent before adding catalog items, synonyms, or merchandising rules.
- Investigate low CTR only after checking sample size, result availability, and click-attribution coverage.
- Compare latency changes with the operations dashboard and search-backend availability.
- Do not treat a click as a conversion. Purchase conversion requires an order/payment attribution path and is not claimed here.
- Never copy raw user identifiers or query logs into public tickets. Search language may contain personal information and must follow retention/privacy policy.

## Evidence boundary

The dashboard measures the first-party text-search route. Voice, image, assistant, external search, and product-list browsing are not included unless they explicitly enter this route. The frontend now uses the measurable route for text search regardless of whether location filtering is active; the generic product endpoint is only a resilience fallback.
