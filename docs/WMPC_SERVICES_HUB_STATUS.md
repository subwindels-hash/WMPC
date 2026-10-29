# WMPC Services Hub: audit and delivery status

Audit date: 2026-10-29. This is a discovery and history foundation, **not a production marketplace launch**. No service in the new hub is enabled for purchase. No supplier credentials, contracts, commercial quotes or end-to-end provider tests were available for this work. The discovery list is not a live catalogue and cannot be used to establish supplier coverage or pricing.

## Existing architecture examined

- `frontend/src/app/dashboard/page.tsx` uses `WorkspaceHome`; the customer sidebar is `frontend/src/components/layout/Sidebar.tsx`. The pre-existing public `/services` page is separate from the new dashboard hub.
- `backend/src/routes/nigerianService.routes.ts` exposes catalog, quote, purchase, gateway, order, webhook and admin endpoints under `/ng`. The existing `nigerianService.service.ts` has catalog, user-scoped order retrieval (up to 100), wallet payment via `wallet.service.ts`, idempotency keys, reconciliation and admin reporting. These are existing implementations, not proof that any specific provider workflow is production-ready.
- `backend/src/services/nigeria-providers/` defines a provider interface and adapters for VTPass, Twilio, Vonage, Airalo, Truphone and Reloadly, as well as a sandbox adapter. Capability declarations are code-level routing, not proof of commercial rights or actual service availability.
- **Launch brake:** outside `NODE_ENV=test`, the legacy public `/ng/services` catalogue is empty; quote, new wallet and gateway purchases, number/eSIM discovery, virtual-number renewal, and simulated flight search/booking/payment/ticketing fail closed. Gateway-funded orders already credited to the wallet cannot automatically resume unverified fulfilment. Existing orders remain visible and must be reconciled by support. Sandbox orders are labelled simulated; incomplete sandbox order results cannot be applied through the common reconciliation path. The Reloadly status poll no longer assumes delivery, and its admin configuration check no longer submits a top-up. This is a temporary blanket brake, not an approval mechanism. Never deploy a customer-facing environment with `NODE_ENV=test` or production credentials in tests. Previously issued gateway URLs may still be usable externally; coordinate with payment providers to cancel or expire them and reconcile any incoming payments.
- **Secret handling requires review:** Reloadly configuration is stored via the generic platform settings path; encryption at rest and rotation for that path were not established in this audit. Do not enter production credentials until secret storage is verified and hardened.
- **Residual risk:** this brake does not cover other independent service systems such as bulk SMS, voice, SMM, third-party provider webhooks, or every action on historical orders. Audit and gate those entry points separately. Existing provider status and refund logic also needs verification before being trusted; do not rely on the dashboard labels as a security control.
- Existing customer history is fetched from `/ng/orders`, whose backend filters by authenticated user. The hub displays up to the 100 records returned, including legacy statuses; it does not calculate full usage, receipts, spending, exports, or platform margins.

## Provider access and commercial due diligence

No provider was contacted and no access request was submitted. External provider sites were not accessible in this execution environment; current API documentation, pricing, availability, licensing and contract terms have not been verified. No provider is a confirmed WMPC partner. Commercial outreach requires a WMPC-authorized representative and appropriate business information.

| Candidate / service | Required before selection |
| --- | --- |
| NPay Africa or RizPay; existing VTPass | API and sandbox access, current pricing/coverage, settlement and reseller rights, reconciliation and refunds for each biller. |
| IATA.co or approved flight consolidator | Verify actual consolidator/API, agency accreditation, ticketing, fare repricing, cancellation/refund and commercial agreement. IATA itself must not be assumed to be a booking API. |
| Twenty5 | Confirm API, channels, permitted resale, sender registration, coverage, rates, delivery reports and refund terms. |
| Fleexa | Confirm actual number/email OTP product, APIs, rental terms, permitted countries and resale rights. |
| Resend or equivalent | Verify API, domain ownership, delivery events, suppression, rates and reseller terms. |
| SMM Panel Nigeria or vetted alternative | Verify legal identity, permitted services/platform policies, actual catalog, fulfilment, refund terms and support; do not offer fake engagement or verification. |
| Water, gas, broadband, education, eSIM, VoIP, identity, CAC, trademark | Identify and contract appropriate billers or authorized suppliers independently; verify geography, authorization, consent, licensing and terms. |

## Required launch work

1. Replace the temporary test-only launch brake only with an audited, service-specific approval and recovery process. Establish a durable server-side product catalog with supplier cost freshness, currency, coverage, pricing overrides, maintenance, refund rules and a fail-closed, independently verified per-provider/per-service readiness gate shared by **all** entry points. Add audited admin authorization and secret rotation. Replace static discovery-only status with authoritative server availability only after that gate exists.
2. Audit existing wallet and gateway transaction boundaries under concurrency; verify idempotency, exact amount/currency/reference, unknown outcomes, safe retries, verified webhooks, refunds and reconciliation with provider-specific integration tests. Resolve legacy sandbox exposure before handling real funds.
3. Implement and test each actual provider-specific journey (including meter/smartcard verification, flights repricing/ticketing, messaging consent and delivery reports, identity consent and data minimization, and application tracking). Complete sandbox certification and a controlled production end-to-end test under signed commercial agreements before enabling each service.
4. Deliver paginated customer history, receipts, customer-only aggregates, reports, limits and alerts, plus admin-only cost and margin reporting; validate isolation and financial calculations against actual ledger and confirmed supplier costs.
5. Add monitoring, fraud controls, operation runbooks, verified billing/refund policy, support escalation and periodic supplier reconciliation. Document per-service approval evidence.

## Verification performed

- Frontend `npm run typecheck`: passed.
- `npx vitest run tests/digital-services-catalog.test.ts`: 2 passed (catalog discovery only).
- `npx eslint src/app/dashboard/digital-services src/components/digital-services tests/digital-services-catalog.test.ts`: passed.
- Backend targeted tests: `npx vitest run tests/servicesLaunchGate.test.ts tests/reloadlyProvider.test.ts tests/nigerianService.test.ts` — 26 passed. These mock or exercise code paths without a live supplier or real payment. Frontend targeted lint and discovery tests passed. Full frontend and backend typechecks on this continuation exceeded the 180-second limit; no result was obtained.
- No real integration, sandbox-provider, wallet, webhook, browser end-to-end or production transaction tests were run. No service meets the requested acceptance criteria yet.
