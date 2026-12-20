# WMPC commerce capability expansion — initial inventory

Audit baseline: `145699e86034d37b013fc0e1bc42c508f9d35b2c`. This is a **preliminary, code-path-based inventory**, not a full repository audit, security review, gap certification or implementation. Existing code and test files have not been proven to deliver the requested outcomes. The UI was not changed.

## Governance and current checks

- `npm run freeze:check` failed before changes: 906 Prisma models vs frozen ceiling 904; 544 backend services vs ceiling 539. Investigate pre-existing drift and obtain the governance disposition required by `docs/ops/production-stabilization-backlog.md`; do not rebaseline to conceal the failure.
- `npm run capability:check` failed before changes: generated `docs/CAPABILITY_MATRIX.md` is stale. Investigate the source drift before regeneration; the generated inventory is not a certification.
- `npm run docs:check` initially failed on an absent generated Prisma client. After backend dependency installation and `npm run db:generate:offline`, it passed.
- Local history was deepened to trace the two models and five services. See [freeze drift investigation](freeze-drift-investigation.md); owner disposition remains pending.
- `docs/ROADMAP.md` says new major modules wait for hosted certification and subsequent refinement; `docs/ops/production-status.json` says NOT_PRODUCTION_CERTIFIED. The user authorizes the expansion but also explicitly requires the existing freeze. No exception has been recorded or assumed.
- No financial activation, production deployment or provider calls were performed. Existing migrations were applied only to a disposable local test database. A narrow mobile checkout privacy stabilization fix is in the working tree; no capability is complete. The independent documentation audit proceeds; expansion code should not bypass the failing gate or the roadmap governance.

## Sequence and initial matrix

All statuses below mean **existing related code discovered; requested outcome unverified, gap analysis incomplete, not certified**. Express Checkout also has a partial mobile privacy fix in the working tree. “Required / investigate” describes work to verify, not proof that every item is absent. Each link is the separate completion record.

| Order | Capability | Existing related code | Required / investigate |
|---:|---|---|---|
| 01 | [Express Checkout](express-checkout.md) | Web checkout lists, selects and optionally saves delivery addresses; uses vendor-group checkout idempotency keys and server delivery quotes. Mobile has an existing checkout and address storage. | Determine actual accelerated checkout requirements and provider-supported, consent-based payment-token lifecycle; verify default address behavior and web/mobile parity without storing card data. Validate order idempotency, ownership and delivery-quote revalidation. |
| 02 | [Payments](payments.md) | Gateway adapters and payment-intent/execution services already exist. | Map supported providers, orchestration, reconciliation and webhook behavior to actual contracts; require sandbox certification and explicit separate approval before activation or financial transactions. |
| 03 | [Shipping](shipping.md) | Delivery services include quote, tracking, lifecycle, webhook and adapter modules; adapters include manual, sandbox and generic HTTP. | Inventory real carrier contracts and demonstrate live sandbox rates, label creation, tracking and webhook verification; do not treat sandbox/manual adapters as certified carriers. |
| 04 | [Fulfillment Network](fulfillment.md) | Warehouse, delivery fulfilment and retail inventory services exist. | Verify multi-warehouse allocation, reservation, third-party provider contracts, inventory consistency and tenant access end to end. |
| 05 | [Tax Compliance](tax.md) | Tax intelligence service, routes, UI and tax engine tests exist. | Assess checkout integration, jurisdiction/rate coverage, evidence, reporting and professional review; no tax-compliance certification follows from code presence. |
| 06 | [Global Markets](global-markets.md) | Localization, currency and global delivery modules exist; checkout distinguishes display currency from charging. | Verify cross-border pricing, supported currencies, customs/duties, disclosure, tax and real carrier workflows for each target jurisdiction. |
| 07 | [Buyer Protection](buyer-protection.md) | Fraud and dispute services and routes exist; delivery confirmation exists. | Assess abuse resistance, dispute evidence and appeal lifecycle, actual guarantee terms, funding and operational/legal ownership. |
| 08 | [Shopping App](shopping-app.md) | Mobile screens for discovery, checkout, orders and tracking exist. | Verify real-device end-to-end purchase and tracking, security, app distribution, accessibility and current API parity. |
| 09 | [Sales Channels](sales-channels.md) | Omnichannel and Telegram/WhatsApp modules exist. | Inventory actual provider APIs and permissions; verify real sandbox listing, inventory and order synchronization and webhook replay handling. |
| 10 | [POS Hardware](pos-hardware.md) | POS routes, retail service and existing UI exist. | Identify actual hardware and payment-provider certifications, device integration and operational requirements; no compatibility claimed without physical testing. |
| 11 | [Supplier Network](supplier-network.md) | Retail supplier and marketplace RFQ services exist. | Assess supplier discovery, verification, sourcing and third-party fulfillment against real provider and authorization requirements. |
| 12 | [Creator Network](creator-network.md) | Creator onboarding/analytics and affiliate modules exist. | Assess discovery, campaign lifecycle and commission accounting, permissions and settlement; do not activate payouts. |
| 13 | [App & Theme Ecosystem](app-theme-ecosystem.md) | App store, theme studio and partner ecosystem modules exist. | Verify app isolation, review/distribution, permission grants, theme compatibility and partner onboarding without changing existing themes. |
| 14 | [Financial Services](financial-services.md) | Funding and payout-related modules exist. | Determine legal, licensing, underwriting and provider requirements; lending, credit and payouts remain unauthorized and must not be activated. |
| 15 | [Enterprise Operations](enterprise-operations.md) | Infrastructure, queue/worker and operational readiness artifacts exist. | Hosted staging, disaster recovery, observability and independent reviews require current evidence and owner sign-off. |

## Next audit steps

1. Resolve the identified freeze drift through the established governance process, without rewriting the baseline as a shortcut.
2. Complete a systematic repository-wide inventory of schema, routes, feature flags, UI, tests, provider contracts, and status for each capability. Trace actual execution and record evidence and precise gaps.
3. Start Express Checkout only after scope and governance are resolved: trace existing cart/order and address flows, define secure payment preference/token boundaries with providers, and agree acceptance criteria. Reuse existing controls; do not store raw card details.
4. Record actual migration/rollback, permission checks, executed test outputs, blockers and implementation commit per record. Move to the next dependent capability only when the prior one meets its acceptance criteria, except for independent authorized work.

## Verification performed

- Read the checkout page, delivery route and address service for the first capability and surveyed relevant paths across backend, frontend, mobile, Prisma, docs, infra and tests. This does not constitute inspection of every file or execution path.
- Governance checks: freeze and generated capability matrix checks failed; documentation references passed after offline Prisma generation. Focused frontend and backend tests passed, and 35 checkout/delivery tests passed against fresh local PostgreSQL, with Redis errors. Two targeted defect reproductions failed as documented in [local checkout evidence](local-checkout-evidence.md); the fresh database also exposed incomplete FORCE RLS on core tables. No production/provider certification or migration rollback test was performed.
