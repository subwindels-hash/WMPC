# WMPC Advanced Capabilities — Database & API Blueprint

**Proposal for review only. No migration, endpoint or production change is authorized.** This blueprint deliberately proposes no schema additions or API routes until reuse and policy decisions are approved.

## 1. Existing data ownership map

Prisma source is split into `backend/prisma/domains/*.prisma`; migrations are under `backend/prisma/migrations/`. The following are the current candidate sources of truth, identified by schema/service names. This is not a claim of complete relationship/migration verification.

| Data concern | Existing owner(s) | Existing evidence |
|---|---|---|
| Seller and product identity | `VendorProfile`, `DigitalProduct`, product catalog models | `backend/prisma/domains/01_identity_orders_escrow_wallet.prisma`; `04_nigerian_services_store_builder_creator.prisma`; `06_unified_product_catalog_merchandising.prisma` |
| Orders, purchased item snapshots | `Order`, `OrderItem`, order status history | domain 01; `backend/src/services/order.service.ts` |
| License rights and release binding | Managed licensing uses `LicenseAgreement`, `LicenseLine`, `LicenseRight`, `LicenseChange`, `LicenseActivation`, `ProductVersion`, license notices/activity. Legacy non-managed digital access instead uses `DigitalAccess` and `DigitalProduct.file_url`. | domain 04; `backend/src/services/licensing.service.ts`, `licenseActivation.service.ts`, `productVersion.service.ts`, `digitalProduct.service.ts` |
| Financial accounting | `Wallet`, `WalletLedger`, `EscrowLedger`, `EscrowEvent`, `CommissionRule`, `CommissionRecord`, `Refund`, `Dispute` | domains 01, 02, 03, 04; `wallet.service.ts`, `escrow.service.ts`, `refund.service.ts`, `dispute.service.ts`, `commission.service.ts` |
| Seller identity/verification | identity/security verification records/services | `identityVerification.service.ts`, `digitalIdentity.service.ts`; domain 05/15 models; verify the exact provider-specific table relations before use |
| Support/security incidents | `SupportTicket`; `SecurityReport`, `IncidentCase`, security audit records | domains 05, 08, 10, 15; support/security routes and services |
| Product ingest/quality | `ProductImportJob`, `ProductImportError`, `DigitalProduct`, `ProductVersion`; asset/storage/scanner services | domains 04/06; `vendorProductImport.service.ts`, `malwareScanner.service.ts`, upload middleware |
| API credentials and events | `ApiKey`, `WebhookEndpoint`, `WebhookDelivery`, gateway/lifecycle/usage records | domain 07 and relevant API domain models; `apiKey.service.ts`, `apiGateway.service.ts`, `apiLifecycle.service.ts`. `apiKey.routes.ts` is admin-role-gated and `apiKey.controller.ts` allow-lists response fields. However `apiKeyExposureD25.test.ts` explicitly leaves cross-tenant metadata visibility uncovered because service reads use a SUPER_ADMIN platform context; owner decision / isolation review required. |
| Audit and notifications | `AuditLog`, `SecurityAuditEvent`, notification history/delivery | domains 01/08/15; `auditLog.service.ts`, `adminAudit.service.ts`, notification queues/services |
| Analytics | license observations/reporting and commerce/commission/refund events | domain 04/07; `analytics.service.ts`, `productAnalytics.service.ts`, `licenseReport.service.ts` |

Before detailed design, inspect each model's complete relations, unique keys, indexes, tenant field/RLS coverage, migration history and data-retention behavior; this initial map is a search-based index, not schema certification.

## 2. Reuse-first disposition by area

| Capability | Existing tables/services to evaluate first | Candidate API surface to reuse | New schema/API? |
|---|---|---|---|
| Seller exit | Vendor profile/lifecycle, licenses, orders, support tickets, notifications, audit | vendor lifecycle, licensing vendor/admin, support and notification routes | None proposed; workflow requirements and status/ownership model unresolved. |
| IP ownership | existing KYC/verification, moderation/security cases, product review | identity verification, moderation, vendor product publish, security reports | Do not add until complaint evidence/appeal and retention requirements defined. |
| Product recovery escrow | product versions/private storage + recovery controls; distinguish `EscrowLedger` | escrow and backup/recovery routes, product release routes | No schema proposed; financial escrow is not artifact/IP escrow. Policy decision blocks design. |
| Vulnerability cases | `SecurityReport`, `IncidentCase`, support, notification, product version | security reporting and incident routes, release and notice routes | Prefer case extension; exact existing field fit must be inspected before considering schema. |
| Supply chain | version/artifact metadata, scan status, storage, signed manifest | upload, publish, package download routes | No duplicate artifact store/scanner. Any provenance schema justified only after pipeline gap verified. |
| QA results | import errors, product publish checks, release compatibility metadata | product publish-check, release upload/publish, job/queue seams | Optional test-run results may need persistence only if no existing job/result model fits; blocked on threat model. |
| Purchase protection | `Order`, `OrderItem`, `Refund`, `Dispute`, license, download grant, existing wallet/escrow ledgers | checkout/order, refund/dispute, download/license routes | No payment/refund/entitlement engine. Add no table until requirement-to-model mapping proves absence. |
| Licensing BI | order, commission, refund, license and observation models | existing analytics/reporting routes | Start with read-only governed queries/views; no duplicate facts. Materialization requires data-quality/refresh policy. |
| API partners | `ApiKey`, webhook endpoint/delivery, API usage/lifecycle models | API gateway/key/marketplace/lifecycle/usage routes | Existing capabilities likely cover much; verify scopes and lifecycle before extension. |
| Governance | existing RBAC, audit, incident, retention, backup models | admin, audit/security, release-control routes | No generic governance engine; policy documentation and permission mapping first. |

No new table or endpoint is recommended at this stage. This is intentional and satisfies the no-speculative-migration gate.

## 3. Permission, tenant and API contract review checklist

Relevant existing route evidence includes `backend/src/routes/licensing.routes.ts` (authentication, `requireRoles`, `requirePermission`), `vendorProduct.routes.ts` (product permission checks), `escrow.routes.ts`, `refund.routes.ts`, `dispute.routes.ts`, `apiKey.routes.ts`, `apiGateway.routes.ts`, `security.routes.ts`, and `auditLog.routes.ts`. Inspect exact middleware composition and controller-to-service ownership for every endpoint before relying on a permission boundary.

For every future API proposal, provide a contract table with:

- HTTP method/path and backward compatibility.
- Authentication mode, tenant context and owner binding.
- Required role plus fine-grained permission/action; separation of seller, support, reviewer and platform admin.
- Request/response schemas, validation and idempotency semantics.
- Rate limits, abuse controls and sensitive-field redaction.
- Error semantics, retry behavior and whether failures are fail-closed.
- Audit event (actor, purpose/reason, resource, old/new state, correlation/idempotency id) and immutable retention.
- Event/webhook publication and signature/replay controls, when applicable.
- Data ownership, transaction boundaries and relation/index impact.

No candidate endpoint is specified as an approved API. An API returning HTTP 200 or a UI control is not acceptance evidence.

## 4. Migration review requirements if a later proposal proves a schema gap

A future migration proposal must show: (1) why current models cannot hold the requirement; (2) why a safe extension is insufficient; (3) ownership/tenant/RLS policy; (4) FK, deletion and retention behavior; (5) indexes and uniqueness/idempotency constraints; (6) migration ordering and exact backfill; (7) rollback or forward-fix strategy; (8) compatibility with existing clients and immutable historical snapshots; (9) test evidence on disposable PostgreSQL using repository migration tooling; and (10) confirmation no production database is touched.

Never rewrite historical purchases, license snapshots, wallet/escrow ledger entries, refunds, commissions or settlement records to fit the new feature. Use explicit new audited transitions or read models only after approval.

## 5. High-risk relationship questions to resolve

- Whether seller state is referenced by license evaluation, and which legally valid customer rights survive closure/suspension.
- Whether an order item pins exact `ProductVersion` or only a version string/entitlement snapshot; test existing purchased-version policy before changing.
- Whether artifact storage is private and whether download grants prevent direct URL bypass.
- Whether financial escrow records are strictly tied to order settlement and must never be reused for source-code custody.
- Whether security/IP case evidence has access-control, integrity and retention guarantees appropriate to legal dispute handling.
- Which API key model is authoritative across platform, tenant, developer and partner consumers; whether scopes are enforced on each request and webhook delivery.
- Which analytical amounts are gross, commissions, refunds, tax, net settlement and outstanding liability, with FX and reconciliation policy.

**Gate:** no DDL/API implementation until this mapping and policies are reviewed and approved.
