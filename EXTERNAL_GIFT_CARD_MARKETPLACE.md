# WMPC — External Gift Card Marketplace Integration

Session 36 addendum · 2026-08-15 · SEPARATE system from the WMPC Gift Card platform

> **Commercial readiness caveat:** This architecture note describes code capability, not provider acceptance. Nigerian-merchant eligibility, API rights, resale permission, prices, settlement, and licensing have not been confirmed for Reloadly or any other named supplier. See [Windels Global Gift Card Exchange readiness and provider due diligence](docs/windels-global-gift-card-exchange-readiness.md) for the unverified-provider register and release gates. Do not use production credentials or trade until written approvals are recorded and checked.

> This integration lets WMPC sell third-party digital gift cards sourced from
> external providers (Reloadly, Tillo, Giftbit, …) through their APIs. It is a
> second, independent system: separate tables, services, config, credentials,
> webhooks, order/transaction records and admin controls. The existing WMPC
> Gift Card platform (generation, wallet, merchant network, redemption) is
> completely untouched.

## 1. Architecture

```
WINDELS Marketplace Community (customer browse / orders / admin)
                          │
                          ▼
        External Gift Card Service (externalGiftCardMarketplace.service.ts)
                          │
                          ▼
        Provider Integration Layer (externalGiftCardMarketplace.adapter.ts)
                  ┌───────┼────────┐
                  ▼        ▼          ▼
             sandbox  reloadly  named REST modules
                                 (Tillo/Giftbit/
                                  Blackhawk/InComm/
                                  Tremendous/Eisy)
                          ▼
              Unified gift-card catalog (DB)
                          ▼
                   WMPC marketplace
```

- Provider-agnostic: new providers implement the `ExternalGiftCardProviderAdapter`
  interface and register in `resolveProviderAdapter` — no changes to the rest of
  the marketplace. Named adapter modules now exist for Tillo, Giftbit, Blackhawk
  Network, InComm, Tremendous and Eisy Global. They intentionally require a
  `REST_GIFT_CARD_V1` transport config derived from official documentation; they
  do not contain guessed endpoints or vendor-specific assertions and fail closed
  when that config is absent. This is not equivalent to six complete or sandbox-
  verified integrations.
- Sandbox provider ships first (deterministic catalog + orders, credential-free)
  so every flow is testable end-to-end. The Reloadly adapter follows the
  documented public API shape (OAuth2 client-credentials → `/products`, `/orders`)
  and activates only when `client_id`/`client_secret` credentials are stored;
  live verification needs staging credentials.
- No hard-coded brands: the catalog is always retrieved from the provider API
  during sync. The sandbox catalog is a small curated sample for testing only.

## 2. Data model (10 new tables — all tenant-isolated, FORCE RLS)

`external_gift_card_providers`, `external_gift_card_brands`,
`external_gift_card_products`, `external_gift_card_denominations`,
`external_gift_card_pricing_rules`, `external_gift_card_marketplace_orders`,
`external_gift_card_transactions`, `external_gift_card_deliveries`,
`external_gift_card_webhook_events`, `external_gift_card_catalog_syncs`.

None of the internal WMPC gift-card tables are reused or modified. Migration:
`prisma/migrations/20260815080000_external_gift_card_marketplace` (idempotent),
rollback `scripts/external-gift-card-marketplace-rollback.sql`, RLS backfill
audit `scripts/tenant-rls-external-gift-card-marketplace-backfill-audit.sql`.
RLS census: 681/681 tenant tables FORCE (was 671).

## 3. API surface (`/api/v1/external-gift-cards`)

| Method | Route | Auth | Purpose |
|---|---|---|---|
| GET | `/catalog`, `/brands`, `/facets`, `/products/:id`, `/products/:id/quote` | public | mall browse + price quotes |
| POST | `/orders` | customer | buy a gift card (idempotency key) |
| GET | `/orders/:orderRef`, `/my-gift-cards` | customer | order detail / my cards |
| POST | `/webhooks/:provider` | public raw body | provider events (signature-verified) |
| GET/POST | `/admin/providers`, `/admin/providers/:id/credentials`, `/test-connection`, `/sync` | ADMIN/SUPER_ADMIN | provider management + catalog sync |
| GET/POST | `/admin/pricing` | ADMIN/SUPER_ADMIN | markup/discount/platform-fee rules |
| GET | `/admin/orders`, `/admin/syncs`, `/admin/monitoring` | ADMIN/SUPER_ADMIN | order console + monitoring |

OpenAPI regenerated: 1,184 paths · 1,548 operations.

## 4. Key behaviours

- Catalog sync (`syncCatalog`) is automated and idempotent: brands/products/
  denominations are upserted from the provider payload; `external_gift_card_catalog_syncs`
  records SUCCESS/PARTIAL/FAILED with counts and per-product errors.
- Pricing engine (pure `computeCustomerPrice`): `customerPrice = providerCost +
  markup + platformFee − discount`; FIXED or PERCENT markup; promotional
  discount; lowest-priority matching rule wins; default 6.25% markup.
- Order lifecycle: create → adapter order (network I/O outside the tenant tx)
  → transaction PURCHASE → delivery row with AES-encrypted code/pin
  (`encryptSecret`; never plaintext at rest, never in logs). Idempotent by
  `idempotency_key` (unique).
- Webhooks: idempotent by `event_id` (unique — duplicate events return
  DUPLICATE and never double-deliver); HMAC-SHA256 signature verified when a
  `webhook_secret` is configured; events: ORDER_CONFIRMED, FULFILLMENT/DELIVERY,
  FAILURE, CANCELLATION, REFUND.
- Security: provider credentials stored in `secret_entries` (AES-256) under
  the `egc_provider_<code>_*` namespace; RBAC on all admin routes; no secrets in
  frontend; sensitive codes encrypted.

## 5. Frontend

- `/gift-cards/external` — browse + filter (search/brand/category/country/currency) + buy.
- `/account/external-gift-cards` — My External Gift Cards (metadata only, never codes).
- `/admin/external-gift-cards` — providers, sync, test-connection, orders, monitoring.

## 6. Tests (`tests/externalGiftCardMarketplace.test.ts` — 18 tests)

8 pure (pricing engine, adapter determinism, fail-closed unknown provider) +
10 DB-gated under full FORCE RLS: encrypted credential round-trip, idempotent
sync, mall browse/facets/quotes, pricing-rule override, order lifecycle with
encrypted delivery, idempotent replay, webhook fulfillment + duplicate-event
idempotency, failure/refund transitions, HMAC rejection, tenant isolation.

## 7. Honest status

Shipped: data layer + provider abstraction + sandbox provider + Reloadly
adapter (credential-gated) + catalog sync + pricing engine + order/delivery +
webhooks + admin console + customer browse/orders + 18 tests + HTTP smoke
(sync 8 brands/12 products/42 denominations → quote → order FULFILLED → webhook
PROCESSED → monitoring).

Next (module B, not yet built): wallet/gateway payment rail integration
(`wmpc_order_id` linkage + paid-gate), order refund admin action, scheduled
catalog re-sync job, provider failover routing (multi-provider), live Reloadly
verification with staging credentials.
