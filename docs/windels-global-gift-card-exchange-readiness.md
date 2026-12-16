# Windels Global Gift Card Exchange — readiness and provider due diligence

**Status:** design/readiness work; not a representation that Windels has been accepted by any provider, obtained a license, or is cleared for live trading. **Production trading remains blocked until documented approvals are entered and verified.**

## 1. Provider eligibility research register

No provider-specific merchant eligibility, commercial API rights, pricing, settlement terms, or Nigerian CAC acceptance has been confirmed in this repository. A provider's consumer coverage or ability to deliver to Nigerian recipients is not proof that it will onboard a Nigerian-registered marketplace. Accordingly, all entries below are **UNVERIFIED / CONTACT PROVIDER**; none should be described as accepting Windels.

| Provider | Nigerian-registered merchant eligibility | Gift card API / marketplace resale | CAC and other onboarding documents | Countries / brands | Pricing and settlement currencies | Written evidence / next action |
|---|---|---|---|---|---|---|
| Reloadly | Unverified | Existing code contains a credential-gated adapter shape; live merchant eligibility and third-party resale permission unverified | Unverified | Must be obtained from the account-specific merchant catalog | Unverified | Request written confirmation from Reloadly covering the questions in §2 before credentials or production use |
| Blackhawk Network | Unverified | Partnership and API availability for this model unverified | Unverified | Unverified | Unverified | Contact its commercial/partnership team; obtain terms and written eligibility decision |
| InComm Payments | Unverified | Partnership and API availability for this model unverified | Unverified | Unverified | Unverified | Contact its commercial/partnership team; obtain terms and written eligibility decision |
| Tremendous | Unverified | Corporate rewards API may be investigated as a distinct rewards use case; suitability for resale/trading is unverified | Unverified | Recipient support and business onboarding must be confirmed independently | Unverified | Ask whether the exact intended use is allowed; do not infer marketplace resale from rewards or payout features |
| Eisy Global | Unverified | Buying/selling API and trading-marketplace rights unverified | Unverified | Unverified | Unverified | Request official API/onboarding documents, full fee schedule, settlement options, and written resale authorization |

Reference websites supplied for outreach: [Reloadly](https://www.reloadly.com/), [Blackhawk Network](https://blackhawknetwork.com/), [InComm Payments](https://www.incomm.com/), [Tremendous](https://www.tremendous.com/), and [Eisy Global](https://eisyglobal.com/). This document does not claim to have verified the contents of those sites or received a reply from any company. Record the date, contact, original email/contract, case ID, and explicit permission for each activity before changing a provider to approved.

## 2. Required written confirmation checklist

For each provider, obtain provider-authored written answers for the following, specifically naming **Windels' Nigerian-incorporated entity** and its proposed marketplace model:

1. Does it onboard a company incorporated in Nigeria as a merchant/API customer (not just serve Nigerian end customers)?
2. Which CAC documents, beneficial-owner information, tax records, bank evidence, business address, and director/UBO KYC are required?
3. Is commercial API access available to that Nigerian entity, and what account tier, production review, volume minimums, or reserves apply?
4. Is buying/distribution of cards supported? Is resale to the public, including through a third-party multi-provider marketplace, expressly permitted?
5. Is selling customer-submitted cards, card verification, redemption, exchange, or bulk resale permitted? Treat each as a separate activity and obtain a distinct answer.
6. Are US-issued cards and customers in the US, UK, Canada, Australia, and Nigeria permitted for this account? Identify brand- and country-level restrictions.
7. What are the issuance, delivery, refund, cancellation, chargeback, fraud, and customer-support rules?
8. What fees, discount schedules, FX methodology, funding requirements, reserves, minimums, and settlement/payout currencies apply? Can a Nigerian entity settle to a Nigerian bank account in NGN or receive USD/GBP?
9. Are there geographic, sanctions, licensing, tax, or other restrictions, and what contract/order-form clauses govern Windels' intended use?
10. Are webhooks, idempotency, catalog/availability feeds, order status, reconciliation reports, and test credentials available? Link the official documentation and identify version and access date.

A generic sales response, public API page, successful authentication, or recipient-country list does not satisfy this checklist. Store evidence in the approved business document system; the application stores evidence references only, not a substitute for the source documents.

## 3. What exists in this repository

The external digital gift-card marketplace already has a provider adapter abstraction, a deterministic sandbox adapter, a Reloadly adapter shape, catalog/order/webhook services, encrypted provider secrets, admin provider endpoints, pricing rules, and monitoring. This is the **buy/digital fulfillment** side. It does not establish provider acceptance, contract permission, account-specific catalog access, live credentials, payment approval, or legal clearance. The other gift-card trading module is separate and must not be assumed to share supplier permissions or to authorize customer payouts.

Production controls now cover both sides of the existing marketplace modules. The external digital-card provider system blocks production connection tests, catalog synchronization, and customer purchase until the record contains affirmative Nigerian merchant, API, marketplace resale, legal-review, and payment-processing approvals; evidence references; permitted activity; and approved card country. The customer sell-to-Windels trading flow applies the same shared commercial-eligibility policy at provider enablement, health checks, catalog sync, quote creation, redemption submission, and customer catalog listing. The provider's approved-country list is checked against each listed/quoted/submitted card's country. Existing environment-level gift-card trading and payout release switches remain an additional independent kill switch. Approval/credential/config changes are admin-audited. Sandbox flows remain available. These are operational guardrails, not automatic verification of evidence or a legal opinion.

The sell-to-Windels commercial approval record is managed from **Super Admin → Gift Card Trading Management** alongside provider configuration. The same review fields are stored under the provider's commercial-approval record; production onboarding must document merchant/API eligibility, buyback/marketplace permission, legal review, payment/settlement approval, applicable card countries, settlement currencies, and review dates before the provider can be enabled. The external digital-card buying system retains its separate External Gift Cards admin approval form because its provider and catalog lifecycle are independently stored.

### Admin approval API

`PUT /api/v1/external-gift-cards/admin/providers/{id}/commercial-approval` (ADMIN/SUPER_ADMIN) accepts:

```json
{
  "nigerianMerchantAccepted": true,
  "apiAccessApproved": true,
  "marketplaceResaleApproved": true,
  "legalReviewApproved": true,
  "paymentProcessingApproved": true,
  "permittedActivities": ["BUY"],
  "approvedCountries": ["US", "GB"],
  "settlementCurrencies": ["USD", "GBP", "NGN"],
  "providerConfirmationReference": "secure-document-reference-or-case-id",
  "legalReviewReference": "secure-document-reference",
  "paymentApprovalReference": "secure-document-reference",
  "providerConfirmationDate": "2026-12-01T12:00:00.000Z",
  "reviewExpiresAt": "2027-12-01T12:00:00.000Z"
}
```

Only enter `true` when a reviewer has checked source evidence. Do not put private documents, tokens, or API secrets in references. Expiry is optional in the API but recommended; when entered, an expired approval fails closed. Country/activity authorization is checked again at transaction time. The approval record supports an operations workflow; someone must still independently confirm the underlying documents.

## 4. Technical integration proposal

- Maintain a provider-neutral domain contract for catalog, quote/availability, order, order status, webhook verification, refunds (where supported), settlement reports, and reconciliation.
- Keep one adapter/module per provider; isolate credentials in the encrypted secret vault, never frontend or logs. The internal buyback REST adapter supports bearer/API-key-header/basic/OAuth2 client-credentials auth, safe path overrides, request/response field mappings, and configurable HMAC webhook verification. The separate customer marketplace now also has a configurable REST adapter for bearer/API-key-header/basic/OAuth2 client-credentials auth, safe paths, mapped brand/product/order fields, idempotency headers, and configurable timestamped/raw-body HMAC-SHA256 webhooks (hex/base64). Its super-admin form captures non-secret transport configuration; provider-specific request/response semantics that do not fit still require a separate tested module against official documentation.
- Use an explicit provider registry and capability declarations. Route only to a provider approved for the relevant activity, destination, brand, currency, and amount. Fail closed when no approved route exists; do not silently route around provider restrictions.
- Normalize catalog and transaction data while preserving original provider identifiers and responses needed for reconciliation. Sync catalogs idempotently and mark unavailable products inactive rather than inventing supply.
- Require idempotency on orders, signed/replay-safe webhooks, encrypted codes at rest, immutable transaction/audit records, status polling for missed webhooks, and daily settlement reconciliation.
- Keep customer payments, supplier funding, refunds, and supplier settlement as separately approved rails. A captured customer payment is not proof that a supplier order is fulfilled or that Windels is settled.
- Apply a market policy gate before quote/order/payout: allowed customer country, card country/issuer, activity, provider, payment rail, currency, amount limits, and current review approval. Deny when any factor is unknown.
- Never activate production keys, orders, selling, exchange, bulk distribution, or customer payouts merely because sandbox tests pass.

The provider admin payload accepts a non-secret `transportConfig` object. Configure it only from the provider's official API documentation and sandbox results; store API keys/secrets separately in the encrypted credential fields:

```json
{
  "authMode": "OAUTH2_CLIENT_CREDENTIALS",
  "oauthTokenUrl": "https://provider.example/oauth/token",
  "oauthAudience": "documented-audience",
  "paths": { "products": "/v2/cards", "quotes": "/v2/quotes", "redemptions": "/v2/redemptions", "redemptionStatus": "/v2/redemptions/:providerReference" },
  "requestFields": { "quote": { "externalProductCode": "sku", "cardAmount": "face_value" } },
  "responseFields": {
    "catalogItemsPath": "data.items",
    "catalog": { "externalProductCode": "sku", "brand": "brand", "country": "countryCode", "currency": "currency", "cardType": "cardType", "minValue": "limits.minimum", "maxValue": "limits.maximum" },
    "quote": { "exchangeRate": "data.rate", "providerQuoteRef": "data.quoteId" },
    "redemption": { "providerReference": "data.reference", "providerStatus": "data.status", "settlementReference": "data.settlement.reference", "settlementAmountNgn": "data.settlement.amountNgn" },
    "webhook": { "eventId": "id", "eventType": "type", "dataPath": "data", "providerReference": "reference", "providerStatus": "status", "settlementReference": "settlement.reference", "settlementAmountNgn": "settlement.amountNgn" }
  },
  "webhook": { "signatureHeader": "x-provider-signature", "timestampHeader": "x-provider-timestamp", "signedMessage": "TIMESTAMP_DOT_BODY", "signatureEncoding": "HEX" }
}
```

This is an internal trading adapter configuration example, **not** a claim about any listed provider's API. The adapter expects documented normalized lifecycle semantics and rejects records without required identifiers, catalog data, or settlement evidence. If a provider uses a flow/body/signature not represented here, it needs a provider-specific module and tests; do not set capabilities to simulate support.

The separate **customer external marketplace** now registers named adapter modules for Tillo, Giftbit, Blackhawk Network, InComm, Tremendous, and Eisy Global. They deliberately use the documented-and-configured `REST_GIFT_CARD_V1` transport rather than guessed vendor endpoints; without a provider-specific transport config, resolution fails closed. Configure `config: { "adapter": "REST_GIFT_CARD_V1", "transport": { ... } }` on provider registration/update in Admin → External Gift Cards from that supplier's official docs. It maps brands/products/order endpoints (`paths.brands/products/orders/orderStatus`), response paths (`responseFields.brandsPath/productsPath/brand/product/order`), request aliases, and webhook envelope/event/order/code/pin fields (`responseFields.webhook`). Credentials remain separate in the encrypted provider credential vault. Its normalized webhook event types are `ORDER_CONFIRMED`, `FULFILLMENT`/`DELIVERY`, `FAILURE`, `CANCELLATION`, and `REFUND`; a provider lifecycle vocabulary or protocol that cannot be represented safely requires a genuinely provider-specific implementation. This is named adapter scaffolding, **not six completed or sandbox-verified vendor integrations**. No approval or provider eligibility is inferred. The marketplace adapter does not implement quotes or supplier settlement/reconciliation.

## 5. Legal and compliance workstream — counsel required

This is a diligence checklist, **not legal advice or a determination of applicable law**. Engage Nigerian and relevant destination-market counsel and qualified payment/compliance advisers to establish the legal entity's permissible activity, applicable CBN/payment-system requirements, AML/KYC and sanctions scope, cross-border payment/funding constraints, consumer disclosures/refunds, data protection obligations, tax treatment, gift-card issuer terms, and any US state-specific money transmission, stored-value, or unclaimed-property issues. Determine the scope per activity: buying supplier-issued digital cards is not necessarily regulated the same way as accepting customer cards for resale, exchanging value, holding balances, or paying out customers.

Before customer launch, produce a signed country/activity matrix with counsel's evidence, required licenses/registrations, local restrictions, transaction limits, and owner/review date. The system's country filters are technical controls and do not establish regulatory permission.

## 6. Release gates / outstanding deliverables

- [ ] Written Nigerian-merchant decision for each shortlisted provider.
- [ ] Official onboarding and CAC/UBO document checklist for each provider.
- [ ] Official API docs and account-specific sandbox/production access.
- [ ] Provider price, fee, discount, FX, reserve, refund and settlement schedule.
- [ ] Brand/country/activity permissions and marketplace-resale clause.
- [ ] Separate written payment processor approval for Windels' exact business model and settlement routes.
- [ ] Counsel-approved Nigerian and destination-market licensing/compliance matrix.
- [ ] Verify provider webhooks, idempotency, reconciliation reports, failure modes and order/refund behavior against official sandbox credentials.
- [ ] Complete counsel/provider review for the existing sell-to-Windels and payout flow before enabling it; implement and separately approve exchange and bulk-trading workflows before offering them.
- [ ] Run financial, security, privacy, fraud, incident-response, and reconciliation acceptance tests; record an accountable launch approval.

Until the boxes applicable to the specific provider/activity/market are complete, treat production integration and all customer trading/payouts as **not approved**.
