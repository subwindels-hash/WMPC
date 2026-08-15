# Parts XVI & XXI — Proper Implementation Coverage (Session 42, 2026-08-15)

The placeholder batch that previously claimed Steps 191–200 / 271–280 was
reverted (session 37) because it shipped **models without migrations, routes
without controllers, and code that did not compile**. This document is the
proper implementation: every step is **AUDITED → MAPPED → REUSED → EXTENDED**
per the platform doctrine. Where an existing module already implements the
step's requirements, the mapping is recorded with evidence. Where a genuine
gap existed, it was implemented end-to-end (schema → migration → RLS →
service → routes → tests) in migration
`20260815100000_parts_xvi_xxi_commerce`.

## Genuinely implemented this session

| Step | Capability | Implementation |
|---|---|---|
| **191** | AI Commerce Assistant — grounded conversational commerce assistant | `commerceAssistant.service.ts` + `commerceAssistant.controller.ts` + `commerceAssistant.routes.ts` (`/api/v1/ai-commerce-assistant/*`). Models `CommerceAssistantSession` + `CommerceAssistantMessage` (tenant-bound, RLS). Intent classification (order status / tracking / product search / product question / cart / refund policy / recommend / compare / loyalty / greeting / fallback); every reply composed **only from verified data** resolved through existing services (search/product/order/loyalty) — never invents prices, availability, or order status; explicit not-found answers; escalation to human with full context; per-message feedback (1–5 + comment); conversation persistence for audit. |
| **192** | Advanced Product Discovery — similar products + frequently-purchased-with | `productDiscovery.service.ts` + `productDiscovery.controller.ts` + `productDiscovery.routes.ts` (`GET /api/v1/products/:id/similar`, `GET /api/v1/products/:id/frequently-bought-with`, `POST /api/v1/discovery/recompute` — ADMIN). Models `SimilarProduct` + `FrequentlyPurchasedWith` (tenant-bound, RLS). Deterministic on-the-fly ranking (same-category boost + Jaccard tag overlap) and live order-item co-occurrence when the persisted tables are empty; `recomputeDiscovery()` rebuilds both tables from REAL order history with per-product tenant attribution. |

Both services follow the tenant-context doctrine (module 8/12): writes run
inside `withTenantContext(getServiceContext(...))` GUC-scoped transactions,
reads under explicit platform/user contexts; adoption census re-pinned
(942 → 946 spans, 224 → 225 files). New tables are in the FORCE-RLS cutover
(685 tenant-bound tables, 656 flip candidates) and covered by
`tenant-rls-parts-xvi-xxi-backfill-audit.sql`.

## Steps already implemented by existing modules (MAP → REUSE)

| Step | Spec headline | Existing implementation (evidence) |
|---|---|---|
| 192 (rest) | text/natural-language/image/voice/semantic/location search, filtering, recommendations, recently viewed | `search.service.ts` (text/NL/image/voice/semantic via Meilisearch adapter + PG fallback, location rules), `aiRecommendation.service.ts`, `productAnalytics.service.ts`, modules 14/45, search-relevance backend (2026-08-13) |
| 193 | Dynamic pricing & promotions (coupons, discounts, flash sales, scheduled campaigns, abuse detection, stacking rules) | `promotion.service.ts` (validateAndApply, detectAbuse, campaigns, stacking), `coupon.service.ts`, `flashSale.service.ts`, `PromotionRule`/`PromotionUsage` models |
| 194 | Loyalty & rewards engine (points, tiers, expiry, redemption, analytics) | `loyalty.service.ts` (LoyaltyAccount/LoyaltyTransaction, pointsForSpend, tierForLifetime, redeem, listTransactions) + bundle service |
| 195 | Affiliate & referral commerce (programs, links, conversions, commissions, payouts, approval, fraud) | `affiliate.service.ts` (programs, generateLink, attributeReferral, requestPayout, admin approve/reject, fraud-flagged referrals) + `CommissionRule`/`CommissionRecord` |
| 196 | Vendor growth & intelligence | `vendorDashboard`/`vendorProductPerformance` (module 17), `analytics.service.ts`, `adminReporting.service.ts`, `productAnalytics.service.ts` |
| 197 | Commerce automation engine (WHEN/IF/THEN rules, versions, rollback, audit) | `workflow.service.ts` (createWorkflow, triggerWorkflow, listRuns, createVersion, rollbackRun, auditLogs) + `Workflow`/`WorkflowRun`/`WorkflowVersion`/`WorkflowAuditLog` |
| 198 | Subscription & recurring commerce (plans, trials, renewals, upgrade/downgrade, pause/resume, failed-payment recovery, invoices) | `subscription.service.ts` + `subscriptionCommerce.service.ts` (SubscriptionPlan/UserSubscription/SubscriptionInvoice; renewal job; FORCE-RLS adopted phases 2/3) |
| 199 | Gift card & digital goods expansion (provider-agnostic, multi-brand) | Native `giftCardPlatform.service.ts` + **external** `externalGiftCardMarketplace.service.ts` + `externalGiftCardMarketplace.adapter.ts` (Reloadly + sandbox; catalog sync, pricing rules, webhooks) — built 2026-08-15 as a SEPARATE provider-agnostic system |
| 200 | Omnichannel commerce (web/mobile/API/WhatsApp on one centralized commerce backend) | `omnichannel.service.ts` + `omnichannelExtended` channels, `whatsAppCommerceBridge.service.ts`, `telegramCommerceBridge.service.ts`, `edgeOffline` POS, `mobile/` app, single cart/order/payment core + WINDELS M2M gateway |
| 271 | Public API platform (API keys, OAuth, scopes, rate limiting, versioning, usage, quotas, audit) | `apiKey.service.ts`, `apiGateway.service.ts`, `apiLifecycle.service.ts`, `apiMarketplace.service.ts`, `apiMonetization.service.ts`, `ApiKey`/`DeveloperAccount`/`DeveloperOrganization`/`DeveloperSdk` models |
| 272 | Developer portal & app marketplace (accounts, apps, credentials, scopes, docs, webhooks, rotate/revoke) | `appStore.service.ts` + `appStoreApp.service.ts` + `appStoreVersion.service.ts`, `apiKey.service.ts` (rotate/revoke), `app-store` + `developer-portal` frontend surfaces, OpenAPI/GraphQL/SDK docs |
| 273 | Webhooks & event platform (standardized events, delivery, retries, signatures, idempotency) | `webhook_inbound_events`, `windels.events.service.ts` (HMAC-signed outbound), `financialEvents.service.ts` event bus, `asyncapi.yaml` + `event-catalog.md` (22 events), delivery/retry/DLQ semantics documented |
| 274 | Third-party integration hub (common connector framework, provider config, credentials) | `integrationGateway.service.ts`, `integrationMarketplace.service.ts`, `IntegrationConnector` model, `externalGiftCardMarketplace.adapter.ts` (provider-agnostic adapter pattern), `erpIntegration.service.ts`, payment-provider adapters (Paystack/Flutterwave/Stripe) |
| 275 | Multi-tenant enterprise commerce (organizations, teams, RLS isolation) | The platform-wide tenant system: `tenant_id` on 685 tables, `tenant_isolation` RLS (FORCE), `b2b` accounts/teams/POs/quotes (module 43), organization-level reporting via `adminReporting` |
| 276 | AI commerce agent ecosystem (controlled tools, permissions, audited actions) | `aiAgentOs.service.ts` (departments/memories/tools/sessions/prompts/permissions/metrics), `commerceOS` agents/tasks, `revenueGuardian.service.ts` (AI_MUST_NOT + permissionGuard), `aiAgentMarketplace.service.ts` |
| 277 | Global commerce & multi-currency (countries, conversion, regional pricing, tax, localization) | `currencyRates.service.ts` (rates + convert), `location.service.ts` (region pricing/display rules), `taxIntelligence.service.ts` (checkout tax), `globalReadiness.service.ts`, NGN-first + config-driven country enablement |
| 278 | Advanced fraud, risk & trust engine (payment/gift-card/account/coupon/affiliate/refund fraud, risk scoring, configurable rules) | `fraud.service.ts` (calculateFraudScore, alerts, stats, at-risk users), `fraudScan.job.ts`, `amlTransactionMonitoring.service.ts`, `giftCardPlatform` security checks (velocity/geofence/device binding), `promotion.detectAbuse`, affiliate fraud flags |
| 279 | Commerce data & business intelligence (admin + vendor dashboards: GMV, revenue, orders, customers, fraud, health) | `adminReporting.service.ts`, `biReporting.service.ts`, `analytics.service.ts`, `productAnalytics.service.ts`, `creatorAnalytics.service.ts`, `enterprise_reports`, `api_analytics`, `data_lineages` writers (2026-08-12), `/observability/metrics` Prometheus seam |
| 280 | Platform certification & disaster recovery (pass/fail criteria, documented results, go-live sign-off) | `certificationFramework.service.ts` (PlatformCertification model, statuses/score), `maturityModel.service.ts`, `BusinessContinuityPlan`, DR restore drills + transcripts (2026-08-13/14), `PRODUCTION_READINESS.md` sign-off matrix (PENDING items honest) |

## Verification

- Backend: typecheck 0 · lint 0 · full offline suite green (2,111 tests incl.
  23 new Part XVI/XXI tests).
- Censuses re-pinned: tenant-bound tables **681 → 685** (migration
  integrity + FORCE cutover + backfill-audit coverage), adoption census
  **942 → 946 spans / 224 → 225 files**.
- Derived artifacts regenerated: OpenAPI (1,192 paths / 1,557 operations),
  SDKs (1,557 ops × 5 languages), GraphQL (704 models · 678 Query · 876
  Mutation), diagrams (704 models), docs portal.
- RLS: new tables ENABLE + `tenant_isolation` policy (standard), included in
  `force-rls-cutover.sql` (656 candidates) — FORCE flips remain staging-gated
  operational evidence.

## Spec-gap registry update

`GAP_ANALYSIS.md` §7a previously recorded Parts XVI (191–200) and XXI
(271–280) as "⬛ Never provided". The spec text was provided on 2026-08-15
(`docs/part-xvi/`, `docs/part-xxi/`); this session implements it. The rows
flip from ⬛ N/A to ✅ implemented.
