# WINDELS MarketPlace Community (WMPC)

> The Enterprise Commerce Operating System — marketplace, fintech, AI, cybersecurity, governance, and everything in between.

> Production status (2026-09-27): NOT PRODUCTION CERTIFIED. The sequential completion directive is currently at Phase 2 — real staging infrastructure. CI and deployable staging automation are complete, but approved AWS/DNS/environment configuration and hosted evidence are still required. See [`docs/ops/production-readiness-status-2026-09-27.md`](docs/ops/production-readiness-status-2026-09-27.md) and its machine-readable [`production-status.json`](docs/ops/production-status.json).
> The current plan is [`docs/ROADMAP.md`](docs/ROADMAP.md) and the code-generated status surface is
> [`docs/CAPABILITY_MATRIX.md`](docs/CAPABILITY_MATRIX.md) (`npm run capability:matrix`). Both are enforced by
> CI — see [`docs/ops/documentation-governance-runbook.md`](docs/ops/documentation-governance-runbook.md).

## Quick Start

```bash
# 1. Start Postgres + Redis
docker compose up -d

# 2. Backend setup
cd backend
npm install
cp .env.example .env    # Edit with real values
npx prisma migrate dev
npm run db:seed
npm run dev             # → http://localhost:5000

# 3. Frontend setup (in a new terminal)
cd frontend
npm install
cp .env.example .env.local
npm run dev             # → http://localhost:3000
```

### Running without Docker (sandbox / CI / air-gapped)

Where Docker and apt egress are unavailable, the repo ships in-process
substitutes for both backing services. This path is verified end to end —
API, workers and storefront all run against it.

```bash
cd backend && npm install

# 1. Real PostgreSQL 17 from the embedded-postgres binaries.
#    Creates roles wmpc / wmpc_runtime and database wmpc. Leave it running.
node scripts/pg-evidence/start-embedded-pg.mjs        # 127.0.0.1:5432

# 2. Redis-compatible dev server (RESP2 + Lua/cjson/cmsgpack) for BullMQ.
#    In-memory and non-persistent — development only. Leave it running.
node scripts/miniredis.mjs                            # 0.0.0.0:6379

# 3. Schema + demo data. Prisma's native engines cannot be downloaded here,
#    so generate the client offline and apply migrations with the faithful
#    `migrate deploy` equivalent (it writes _prisma_migrations the same way).
export DATABASE_URL='postgresql://wmpc:wmpc_dev@127.0.0.1:5432/wmpc'
node scripts/generate-client.mjs
node scripts/pg-evidence/apply-migrations.mjs         # 122 migrations
npx tsx prisma/seed.ts

# 4. Run it
npm run dev                                           # → :5000
cd ../frontend && npm install && npm run preview      # → :3000 (production build, fast)
```

> **Don't demo from `next dev`.** The dev server compiles each of the ~350
> routes on first request (2–21 s per first hit, megabytes of unminified JS,
> ~2 GB of live webpack state on a small box) — measured in
> [`docs/ops/production-preview-mode.md`](docs/ops/production-preview-mode.md).
> `npm run preview` builds once (`next build`, ~8 min cold) and serves the
> standalone production output: first hits land in tens of milliseconds.
> Use `npm run dev` only while actively editing frontend code.

The frontend proxies `/api/v1`, `/socket.io` and `/uploads` to the backend
(see `next.config.mjs`), so the browser only ever talks to port 3000 and
`NEXT_PUBLIC_API_URL` can stay unset.

Image search always includes perceptual visual matching. To also recognize
what is pictured (object, category, color and style) and search listing text,
configure the API to use a private Ollama vision model:

```bash
ollama pull qwen2.5vl:3b
# Set on the backend API process:
WMPC_AI_VISION_MODEL=qwen2.5vl:3b
```

The uploaded photo stays inside WMPC's private runtime and is not sent to a
third-party AI provider. `GET /api/v1/search/capabilities` reports whether the
vision model is installed and available.

Tenant context. 898 tables enforce row-level security. Requests carry
their tenant via the `X-Tenant-ID` header (id or slug — `1` / `wmpc` for the
seeded default tenant); without it, tenant-scoped reads are empty by design.

To run the DB-gated test suites (93 files that are skipped offline):

```bash
WMPC_RUN_DB_TESTS=1 DATABASE_URL=postgresql://wmpc:wmpc_dev@127.0.0.1:5432/wmpc_suite npx vitest run
```

Use a separate database for those — the RLS negative tests seed fixtures
that collide with the vitest suites.

## Default Login (local development only)

- Email: superadmin@windels.com
- Password: SuperAdmin@2024

`npm run db:seed` uses this password only when `NODE_ENV` is `development` or `test`
and the database is on this machine. Anywhere else it stops unless
`SEED_SUPER_ADMIN_PASSWORD` is set (12+ characters, mixed case, a number and a symbol),
and demo accounts get random passwords unless `SEED_DEMO_PASSWORD` is set.

Re-seeding never changes an existing password. If any shared or deployed database was
seeded before this rule, change the passwords on its `@windels.com` accounts.

## Architecture

| Component | Technology |
|-----------|------------|
| Frontend | Next.js 14 (App Router), React, TypeScript, Tailwind CSS |
| Backend | Node.js, Express.js, TypeScript |
| Database | PostgreSQL 15+ (Prisma ORM) |
| Auth | JWT + refresh tokens, RBAC |
| State | Redux Toolkit |
| File Storage | Amazon S3 |
| Cache/Queue | Redis |
| Nigerian Payments | Flutterwave (primary) + Paystack |

## Project Structure

```
SHOP/
├── backend/          # Express API + Prisma
├── frontend/         # Next.js App Router
├── docker-compose.yml
├── package.json      # root orchestrator: lint / typecheck / test / build
├── docs/archive/SPECIFICATION_V49_HISTORY.md     # Full specification (v4.9 Enterprise)
├── SESSION_TRACKER.md
├── ARCH_DECISION_LOG.md
├── GAP_ANALYSIS.md
└── TEST_REPORT.md
```

## Session Progress

- ✅ Session 1 — Full-Stack Foundation (Steps 1.0–1.7)
- ✅ Session 2 — Payments, Escrow & Wallet (Steps 6–10)
- ✅ Session 3 — Core Platform Services (Steps 11–25): subscriptions, reviews, wishlist, affiliate, events/ticketing, notifications (BullMQ), vendor analytics, 5 payment gateways, real-time chat (Socket.io), live streaming, logistics, commission engine, fraud dashboard API, 2FA security, search + AI voice/image search
- ✅ Session 4 — Marketplace Frontend (Steps 26–35): multi-homepage template system (5 templates, admin-controlled switching), weighted-random storefront shuffle, product listing/detail enrichment, multi-vendor cart + checkout (wallet payment, gift-card seam, shipping-zone seam), vendor dashboard (12 store-settings categories + location control panel), admin/super-admin financial-overview + location-system widgets
- ✅ Session 5 — Specialized User Interfaces (Steps 36–51): food-vendor operational system (menus/categories/dishes + kitchen workflow), vendor store page, advanced AI recommendations (frequently-bought-together, customers-also-viewed, personalized, feedback loop), community forum, multi-currency/language switcher, SEO layer (Metadata API, robots/sitemap/manifest, JSON-LD), performance (next/image, skeletons), PWA (service worker + offline)
- ✅ Session 6 — Administration & Vendor Tools (Steps 52–70): feature flags (% rollout + A/B), platform settings, coupons + flash sales (checkout discount integration), search history, email templates, admin financial reporting (revenue/payouts/tax), audit log viewer + CSV export, system health, recently viewed, bulk CSV product upload, customer loyalty, platform monetization (featured placements + banner ads), queue status, DR + launch-readiness audit.
- ✅ Session 7 — Governance, Content & Scaling (Steps 71–89): legal & compliance (versioned ToS/Privacy, GDPR data requests + export), blog & content system, customer disputes, vendor SLA scoring, content moderation queue, financial CSV export, granular permissions viewer, growth campaigns, retention cohort analytics, API usage monitoring; ARCHITECTURE.md (microservices/scaling/security/deployment + investor diagram + audit).
- ✅ Session 8 — Nigerian Services & Extended Features (Steps 90–100): Show Love (likes/follows/wallet gifting), product bundles, abandoned cart recovery, chargeback/refund workflow, page builder, auto-delete out-of-stock, + Nigerian Service Module (airtime/data/bills/cable/internet/education/eSIM behind a swappable provider abstraction + super-admin control panel).
- ✅ Session 9 — Creator Economy (Steps 101–110): digital creator product module (secure downloads + license keys), creator onboarding wizard, course-progress tracker precursor, creator analytics + leaderboard; digital subscriptions reuse the S3 engine; v4.8 affiliate already spans creators.
- ✅ Session 33 — WMPC WhatsApp Commerce Channel: WhatsApp as a channel INTO the existing WMPC (one catalog/cart/checkout/payment/ledger/wallet/order/settlement/identity/AI). Reuses existing search, image/voice search, CartSession, order, payment-intent, settlement, notification, customer-care, webhook, secrets, omnichannel, identity-federation and analytics systems. See `WHATSAPP_COMMERCE.md`.
- ✅ Session 34 — WMPC WINDELS AI OS Integration Gateway (Stage 2): a secure M2M gateway so WINDELS (intelligence/orchestration) can drive the authoritative WMPC (commerce/financial execution) without direct DB access. Reuses existing search, cart, order, payment-intent, gift-card, refund, queue, secrets and audit systems. Service identity + scoped capabilities (protected financial ops never granted), client_credentials service JWTs, catalog/cart/checkout/payment/gift-card/order/tracking/refund/customer-context APIs, HMAC-signed event delivery, idempotency, rate limiting, audit and OpenAPI spec. See `backend/docs/WINDELS_INTEGRATION.md`.
- ✅ Session 35 — P0 Core Commerce Tenant Binding: `tenant_id` added to `User`/`VendorProfile`/`Product`/`Order`/`OrderItem`/`Wallet`/`WalletLedger`/`EscrowLedger`/`DigitalAsset`/`ProductMedia`, baseline regenerated (5434 cols, `baseline:check` green), additive RLS migration `20260811000001_tenant_rls_core_commerce` (ENABLE RLS + `tenant_isolation` WITH CHECK), `withTenantId` stamped on primary create paths, backfill audit + verify + rollback scripts, 19 tests. FORCE RLS deferred until per-service `withTenantContext` adoption. See `GAP_ANALYSIS.md` §5.
- ✅ Session 36 — P0 Chat/Notification/File Isolation: `tenant_id` added to `Conversation`/`ConversationParticipant`/`ChatMessage`/`ChatAttachment`/`Notification`/`NotificationInbox`, baseline regenerated (5440 cols), additive RLS migration `20260811000002_tenant_rls_communication` (ENABLE RLS + `tenant_isolation` WITH CHECK), `withTenantId` stamped on chat conversation/participant/message creates + notification-worker tenant attribution, backfill audit + verify + rollback scripts, 12 tests. 45/652 tables under RLS (6.9%). FORCE RLS deferred until per-service `withTenantContext` adoption. See `GAP_ANALYSIS.md` §5.
- ✅ Session 37 — P1 Analytics/BI Tenant Scoping: `tenant_id` added to `AnalyticsEvent`/`ProductAnalytics`/`BiReport`/`ApiAnalytics`, baseline regenerated (5444 cols), additive RLS migration `20260811000003_tenant_rls_analytics_bi` (ENABLE RLS + `tenant_isolation` WITH CHECK), `withTenantId` stamped on `analytics.trackEvent` + `biReporting.createBiReport` create paths, backfill audit + verify (subsection 2d, 49 policies expected) + rollback scripts, 12 tests. 49/652 tables under RLS (7.5%). FORCE RLS deferred until per-service `withTenantContext` adoption. See `GAP_ANALYSIS.md` §5.
- ✅ Session 38 — P1 Affiliate/Commission Tenant Binding: `tenant_id` added to `AffiliateProgram`/`AffiliateLink`/`AffiliateReferral`/`AffiliatePayout`/`CommissionRule`/`CommissionRecord`, baseline regenerated (5450 cols, `baseline:check` green), additive RLS migration `20260811000004_tenant_rls_affiliate_commission` (ENABLE RLS + `tenant_isolation` WITH CHECK), `withTenantId` stamped on all 4 affiliate create paths (program/link/referral/payout) and both commission create paths (record/rule), backfill audit + verify (subsection 2e, 55 policies expected) + rollback scripts, 14 tests. Full backend vitest: 103 files / 1140 tests passing; tsc --noEmit clean. 55/652 tables under RLS (8.4%). FORCE RLS deferred until per-service `withTenantContext` adoption. See `GAP_ANALYSIS.md` §5.
- ✅ Session 39 — P1 Subscription/Gift Card/Payments Tenant Binding: `tenant_id` added to 18 models (`SubscriptionPlan`/`UserSubscription`/`SubscriptionInvoice`/`PaymentTransaction` + 14 gift-card/provider/onboarding/analytics models), baseline regenerated (5468 cols, `baseline:check` green), additive RLS migration `20260811000005_tenant_rls_subscription_giftcard_payments` (ENABLE RLS + `tenant_isolation` WITH CHECK, 18 new policies), `withTenantId` stamped on subscription.service.ts (createPlan, subscribe, plan change, renewal), giftCardPlatform.service.ts (all create paths), paymentGateway.service.ts, paymentExecution.service.ts, externalGiftCardPayment.service.ts create paths. Backfill audit + verify (subsection 2f) + rollback scripts, 17 tests. 73/652 tables under RLS (11.2%). FORCE RLS deferred.
- ✅ Session 40 — P2 Customer Care / AI Workforce Tenant Binding: `tenant_id` added to 17 models (`AiAgent`/`AiAgentTask`/`AiAgentSession`/`AiAgentMemory`/`AiAgentDepartment`/`AiAgentTool`/`AiAgentPromptVersion`/`AiAgentPermission`/`AiAgentMetric`/`AiAgentProfile`/`SupportTicket`/`ConversationReport`/`InvestigationCase`/`CustomerCareConversation`/`EscalationCase`/`CustomerCareAnalytics`/`AgentSupervisionEvent`), baseline regenerated (5485 cols, `baseline:check` green), additive RLS migration `20260811000006_tenant_rls_customer_care_ai` (ENABLE RLS + `tenant_isolation` WITH CHECK, 17 new policies), `withTenantId` stamped on aiAgentOs/commerceOS/customer360/customerCareWorkforce/securityComm/revenueGuardian/whatsApp care create paths. Backfill audit + verify (subsection 2g, 90 policies expected) + rollback scripts, 19 tests. Full backend vitest: 105 files / 1176 tests passing; `tsc --noEmit` clean. 90/652 tables under RLS (13.8%). FORCE RLS deferred until per-service `withTenantContext` adoption. See `GAP_ANALYSIS.md` §5.
- ✅ Session 41 — P2 Data Platform / Mesh / Content Intelligence Tenant Binding: `tenant_id` added to 18 models (`DataCatalog`/`DataClassification`/`DataLineage`/`KnowledgeGraphNode`/`KnowledgeGraphEdge`/`KnowledgeGraphInsight`/`DigitalTwinAsset`/`DigitalTwinEvent`/`DigitalTwinMetric`/`DigitalTwinSimulation`/`DigitalTwinNetwork`/`DataProduct`/`DataContract`/`EnterpriseReport`/`RevenueForecast`/`ContentAsset`/`ContentTag`/`ContentClassification`), baseline regenerated (5503 cols, `baseline:check` green), additive RLS migration `20260811000007_tenant_rls_data_platform_mesh_content` (ENABLE RLS + `tenant_isolation` WITH CHECK, 18 new policies), `withTenantId` stamped on dataGovernance (catalog/classification), dataMesh (product/contract), digitalTwin (asset/event/metric/simulation), digitalTwinPlatform (network), knowledgeGraph (node/edge/insight), contentIntelligence (asset/tag/classification), and biReporting (revenueForecast upsert create-branch) create paths. `DataLineage` and `EnterpriseReport` have no service-layer writers yet — future writers must adopt `withTenantId`. Sibling out-of-scope tables (SemanticSearchIndex, TranscodeJob, TwinReplay, SemanticEmbedding) left untouched per module boundary. Backfill audit + verify (subsection 2h, 108 policies expected) + rollback scripts, 19 tests. Full backend vitest: 106 files / 1195 tests passing; `tsc --noEmit` clean. 108/652 tables under RLS (16.6%). FORCE RLS deferred until per-service `withTenantContext` adoption. See `GAP_ANALYSIS.md` §5.
- ✅ Session 42 — P2 Workflow / Search Intelligence / Governance Tenant Binding: `tenant_id` added to 17 models (`Workflow`/`WorkflowRun`/`WorkflowVersion`/`WorkflowAuditLog`/`SearchHistory`/`SearchIndex`/`SearchSynonym`/`SearchSuggestion`/`SearchAnalytics`/`GovernancePolicy`/`ComplianceChecklist`/`PolicyVersion`/`PolicyApproval`/`PolicyEnforcement`/`GovernanceBody`/`ComplianceDashboard`/`AuditLog`), baseline regenerated (5520 cols, `baseline:check` green), additive RLS migration `20260811000008_tenant_rls_workflow_search_governance` (ENABLE RLS + `tenant_isolation` WITH CHECK, 17 new policies), `withTenantId` stamped on workflow (create/trigger/version/rollback audit paths), searchIntelligence (index/synonym/suggestion/analytics), search (searchHistory upsert create-branch), governanceCharter (governanceBody), governanceRepository (governancePolicy + complianceChecklist), policyManagement (policyVersion/approval/enforcement/complianceDashboard), and adminAudit centralized helper (auditLog). Out-of-scope siblings (charterMember, metadataSchema, sop, riskRegister, technologyRadar, evidenceItem, savedSearch) intentionally left untouched. Backfill audit + verify (subsection 2i, expected policy count 125) + rollback scripts, 19 tests. Full backend vitest: 107 files / 1214 tests passing; `tsc --noEmit` clean. 125/652 tables under RLS (19.2%). FORCE RLS deferred until per-service `withTenantContext` adoption. This completes the named P2 priority list in §5; remaining isolation work moves to P3 long-tail domains. See `GAP_ANALYSIS.md` §5.
- ✅ Session 43 — Nigerian Services catalog + transaction core: all 24 specified service contracts, all 36 states + FCT utility coverage metadata, authoritative quote/markup split, fixed-price protection, required purchase idempotency, deterministic wallet/provider/refund references, provider capability/configuration preflight, masked sensitive identifiers, redacted provider reconciliation payloads, admin auditing, quote/confirm customer UI and safer admin controls. Imported RLS batches 09–34 were repaired to target real Prisma `@@map` tables (520/520 valid) and protected by a migration-integrity regression test. Production provider adapters and gateway-funded fulfilment remain explicit go-live work; they fail closed rather than pretending to be configured. See `NIGERIAN_SERVICES.md`.
- ✅ Session 44 — Secret-backed VTPass adapter: encrypted admin configuration, fixed official sandbox/live URLs, capability and input preflight, merchant/customer verification before wallet debit, `/pay` purchase, `/requery` status, `/balance` health test, variation discovery, date-valid deterministic provider references, conservative response-code normalization, uncertain transport outcomes held for requery, and AES-256-GCM owner-only fulfilment token/PIN/card storage. Customer/admin UI updated; 15 adapter tests and 43 focused Nigerian/RLS tests pass. Live status remains subject to real VTPass sandbox/UAT credentials and provisioning. See `NIGERIAN_SERVICES.md`.
- ✅ Session 45 — Twilio + Vonage communications: encrypted provider configuration and admin health tests; Twilio SMS/WhatsApp/Verify v2/Voice/number search-purchase-status-release; Vonage SMS/Verify v2/JWT Voice/Numbers search-buy-cancel; provider-specific preflight before wallet debit; OTP completion endpoints; AES-encrypted provisioned-number details; replay-safe number release; uncertain create outcomes retained for reconciliation. 30 adapter tests and 73 focused provider/core/RLS tests pass. Live delivery still requires provider credentials, sender/brand approval, regulatory number compliance, and signed webhook certification. See `NIGERIAN_SERVICES.md`.
- ✅ Session 46 — Airalo + 1GLOBAL/Truphone eSIM: encrypted OAuth configuration; token caching; provider package discovery and authoritative pricing; explicit provider currency + FX snapshot into NGN wallet billing; Airalo order/top-up/status/installation/usage/balance; 1GLOBAL Connect V3 offerings/activation/order/QR/usage; AES-encrypted ICCID/LPA/QR/direct-install credentials; customer package/installation/usage UI. 14 new adapter tests and 87 focused tests pass. 1GLOBAL top-up remains fail-closed pending contract certification. See `NIGERIAN_SERVICES.md`.
- ✅ Session 47 — Gateway-funded Nigerian Services: encrypted asynchronous checkout payload, normalized PaymentIntent metadata, customer gateway pinning within the existing eligibility/geo engine, authorization URL persistence, signed webhook/server verification only, PaymentTransaction metadata preservation, canonical gateway→wallet credit→service debit→provider fulfilment bridge, deterministic retry/recovery, payment failure synchronization and customer confirm/resume UI. Sandbox success never moves funds or falsely fulfils. 8 gateway contracts, 95 Nigerian focused tests and 118 selected payment regressions pass. See `NIGERIAN_SERVICES.md`.
- ✅ Session 48 — Provider callbacks + reconciliation: exact Twilio HMAC-SHA1 callback validation; Vonage fresh HS256 JWT/API-key/payload-hash validation; 1GLOBAL onboarding Basic authentication; redacted/idempotent `WebhookInboundEvent` reuse; conditional race-safe terminal transitions; persisted reconciliation attempts/errors/due timestamps; 1m→24h backoff; five-minute sweep and admin dashboard/manual run. Airalo/VTPass remain polling-only because no verifiable callback-auth contract was found. 7 new webhook tests and 102 focused Nigerian tests pass. See `NIGERIAN_SERVICES.md`.
- ✅ Session 49 — WMPC Premium Marketplace homepage variant: faithful responsive desktop/mobile marketplace structure; generated purple electronics hero; real storefront/category/live/announcement/wallet/auth/cart/search/image/voice data paths; functional product wishlist/cart and vendor follow interactions; loading/empty states; mobile category scroller and safe-area bottom navigation; admin section ordering/toggles and hero campaign editing through audited config API. Frontend typecheck/build and 6 homepage contracts pass. See `MARKETPLACE_HOMEPAGE.md`.
- ✅ Sessions 10–25 (modules already built) + P3 long-tail isolation (media/files extensions, events/community/learning, escrow/order-lifecycle extensions, loyalty/referrals/credits, storefront/customization, webhooks/integrations, remaining unbound models) — COMPLETE (645/664 tables under RLS; 100% of tenant-bound tables). See `COMPLETED_MODULES.md` + `GAP_ANALYSIS.md` §3/§5.
- ✅ Session 50 — Embedded-PostgreSQL staging evidence: real PG 17.10 in-sandbox; 52/52 migrations on a fresh DB (fixed a pre-existing migration-drift bug), `tenant-rls-verify.sql` green (645 policies / 29 FORCE), 17/17 two-tenant RLS negative tests, EXPLAIN + backfill dry-run. Transcript: `docs/ops/embedded-pg-evidence-2026-08-12.md`. Remaining: provisioned-staging re-run, hosted CI activation (push blocked on `workflows` permission), provider credentials, disaster-recovery and observability drills.

- ✅ Session 51 — Homepages platform-global classification: verified the NULL-tenant premium-homepage seed row was a live bug (tenant admins 404'd on `activateHomepage`; logged-in tenants got null homepage), classified `homepages` as platform-admin-managed templates, and moved all 4 storefront homepage functions (2 public reads + 2 ADMIN+ writes) onto an explicit `homepagePlatformContext()` (SUPER_ADMIN GUC). Negative-test suite 17/17 → 20/20; `homepages` FORCE-flip prerequisite cleared. See `COMPLETED_MODULES.md` #10.

- ✅ Session 52 — Legacy backfill classification tooling: closed the audit-file coverage drift (only 9 named-module audits existed; batch + foundation tables had none) by generating `tenant-rls-batch-backfill-audit.sql` (540 tables) and shipping `backfill-classify.mjs` (SELECT-only classifier: PLATFORM_GLOBAL / INHERITABLE / DEFAULT_TENANT / MANUAL_QUEUE buckets + FK-derived probes + `--check-files` coverage invariant). Fresh-DB report: only the `homepages` platform seed has a NULL row. See `COMPLETED_MODULES.md` #11.

- ✅ Session 53 — Auth identity read posture: fixed two live bugs (header-less login broken for tenant users; cross-tenant duplicate emails) by making identity-resolution reads platform-level (`authIdentityContext()`, SUPER_ADMIN GUC) across auth.service + auth/rbac/windels.auth middleware, and session writes record-derived per-user-tenant (`authUserWriteContext`). `users`/`refresh_tokens`/`password_reset_tokens`/`vendor_profiles` FORCE flips unblocked (phase-6 guardrail satisfied). Probe 9/9; suite 1,466 tests. See `COMPLETED_MODULES.md` #12.

- ✅ Session 54 — Storefront/catalog read posture: marketplace catalog classified as a cross-tenant mall — all 7 public catalog read functions now run under `catalogPlatformContext()` (SUPER_ADMIN GUC) so FORCE flips won't empty the feed; `recordProductView` fixed (views now attributed to the product's own tenant — header-less view tracking was silently dropping every event). Probe 10/10 incl. FORCE simulation on products/product_views/flash_sales/order_items. Suite 1,471 tests. See `COMPLETED_MODULES.md` #13.

- ✅ Session 55 — Search/geo read posture: search classified as a cross-tenant marketplace surface — `searchProducts`/`autocomplete`/`trendingSearches` now run under `searchPlatformContext()` (SUPER_ADMIN GUC), `recentSearches` tenant-scoped, search-index listing + product-location reads (display rules, region pricing, effective price) platform-scoped. Probe 8/8 incl. FORCE simulation on the search tables. Suite 1,476 tests. See `COMPLETED_MODULES.md` #14.

- ✅ Session 56 — Food/vendor-storefront read posture: the public vendor menu page now serves tenant-owned menus via `foodPlatformContext()` (SUPER_ADMIN GUC); vendor-authenticated reads (own menus, kitchen queue) tenant-ambient; vendor-guard identity lookups use `authIdentityContext()`. Probe 6/6 incl. FORCE simulation on the food tables. Suite 1,480 tests. See `COMPLETED_MODULES.md` #15.

- ✅ Session 57 — WINDELS M2M gateway read posture: cross-tenant gateway reads (product by id, gift card by code, payment-method catalog) now platform-scoped; `getCustomerContext` identity-scoped; the gateway guard derives the user's tenant from the user row when the header is absent (record-derived). Probe 7/7 incl. FORCE simulation on the gateway tables. Suite 1,485 tests. See `COMPLETED_MODULES.md` #16.

- ✅ Session 58 — Analytics/admin-reporting read posture: vendor dashboards run under the vendor's own tenant (record-derived); admin platform stats, admin financial reports (4), and BI reports/executive summary (3) run under explicit SUPER_ADMIN contexts. Probe 7/7 incl. FORCE simulation on orders/analytics_events/bi_reports/scheduled_reports. Suite 1,489 tests. See `COMPLETED_MODULES.md` #17.

- ✅ Session 59 — Chat/notification read posture: user-owned conversation/message/inbox reads now resolve the caller's own tenant (record-derived via `authIdentityContext`) — `chatUserContext`/`notificationUserContext`. Header-less clients (socket.io/mobile) keep their chat + inbox post-FORCE. Probe 6/6 incl. FORCE simulation on conversations/chat_messages/notifications. Suite 1,492 tests. See `COMPLETED_MODULES.md` #18.

- ✅ Session 60 — Shipment/logistics read posture: public tracking + shipment-by-id + shipping-zone validation platform-scoped; order/driver/vendor shipment reads record-derived (owner's own tenant); delivery-framework repos + courier catalogs platform-scoped. Probe 7/7 incl. FORCE simulation on shipments. Suite 1,497 tests. See `COMPLETED_MODULES.md` #19.

- ✅ Session 61 — Fraud/AML read posture: the fraud engine (alert list/stats/trend/breakdown/at-risk + scoring signal gathering) runs under `fraudPlatformContext()` (SUPER_ADMIN GUC) — the control center spans all tenants post-FORCE. Probe 5/5 incl. FORCE simulation on fraud_alerts/device_fingerprints. Suite 1,499 tests. See `COMPLETED_MODULES.md` #20.

- ✅ Session 62 — Events/community read posture: public event listing/detail + admin console platform-scoped; my-tickets/vendor-events record-derived (owner's tenant); stream sessions public-scoped + playback record-derived. Probe 7/7 incl. FORCE simulation on events/tickets/streams. Suite 1,502 tests. See `COMPLETED_MODULES.md` #21.

- ✅ Session 63 — Subscription/billing read posture: public plan listing + admin console platform-scoped; my-subscription/my-invoices + customer installment plans record-derived (owner's tenant). Probe 7/7 incl. FORCE simulation on subscription tables. Suite 1,505 tests. See `COMPLETED_MODULES.md` #22.

- ✅ Session 64 — Affiliate/commission read posture: public program listing/detail + link-by-code platform-scoped; my-links/my-referrals + vendor commission summary record-derived; checkout rate resolution + admin consoles platform-scoped. Probe 7/7 incl. FORCE simulation on affiliate/commission tables. Suite 1,508 tests. See `COMPLETED_MODULES.md` #23.

- ✅ Session 65 — Loyalty/bundles read posture: loyalty account/transactions record-derived (owner's tenant); product-bundle listing platform-scoped (public storefront data). Probe 7/7 incl. FORCE simulation on loyalty/bundle tables. Suite 1,510 tests. See `COMPLETED_MODULES.md` #24.

- ✅ Session 66 — Wallet/escrow/payments read posture: wallet balance + ledger + payment history record-derived (owner's tenant); admin wallet/escrow totals + 8 payment-engine list consoles platform-scoped (closes a live empty-console bug on foundation-FORCE tables). See `COMPLETED_MODULES.md` #25.

- ✅ Session 67 — Orders/checkout read posture: getOrder platform-scoped (by-id + RBAC); listOrders/listRefunds/listReturns user-vs-admin split; cart-recovery analytics platform-scoped. See `COMPLETED_MODULES.md` #26.

- ✅ Session 68 — Gift Cards read posture: public templates/listings + by-code checkout validation platform-scoped; admin/merchant gift-card + external-payment consoles platform-scoped. WINDELS gateway gift-card reads stay on module 16. See `COMPLETED_MODULES.md` #27.

- ✅ Session 69 — Reviews/ratings read posture: product-page reviews + admin moderation platform-scoped; my-reviews record-derived (owner's tenant); app-store reviews/averages platform-scoped. See `COMPLETED_MODULES.md` #28.

- ✅ Session 70 — Wishlist read posture: my-wishlist + membership check record-derived (owner's tenant). See `COMPLETED_MODULES.md` #29.

- ✅ Session 71 — Nigerian Services read posture: public catalog/quote + admin dashboards platform-scoped; my-orders/logs/eSIM ownership record-derived. See `COMPLETED_MODULES.md` #30.

- ✅ Session 72 — Forum / Community discussions read posture: public category/topic/post listing + by-id ownership checks platform-scoped; paid-community member/post listings platform-scoped (product id is the credential). See `COMPLETED_MODULES.md` #31.

- ✅ Session 73 — Blog / CMS / Page Builder read posture: public blog listing + by-slug detail, published pages, landing-page catalog, and FAQ platform-scoped. `getPost` moved off the ambient wrapper. See `COMPLETED_MODULES.md` #32.

- ✅ Session 74 — Coupons / Flash Sales / Promotions read posture: by-code coupon validation + public flash/promo listings platform-scoped; vendor coupon lists record-derived; campaign consoles platform-scoped. See `COMPLETED_MODULES.md` #33.

- ✅ Session 75 — Appointments / Bookings / Learning / Courses read posture: vendor/customer appointments + enrollments + course progress record-derived; public chapter listing + academy/assessment catalogs platform-scoped. See `COMPLETED_MODULES.md` #34.

- ✅ Session 76 — Digital Products / Creator read posture: vendor catalog + buyer library + creator stats record-derived; by-key license verify + public leaderboard platform-scoped. See `COMPLETED_MODULES.md` #35.

- ✅ Session 77 — Show Love read posture: received-gift inbox record-derived; product like counts + vendor follower counts platform-scoped. See `COMPLETED_MODULES.md` #36.

- ✅ Session 78 — Warehouse / Inventory read posture: vendor inventory history + low-stock + warehouses/stock/picks/transfers record-derived; bins-by-warehouse-id platform-scoped. See `COMPLETED_MODULES.md` #37.

- ✅ Session 79 — Animal Marketplace read posture: public listings + by-id detail + active policy + checkout seam + admin analytics platform-scoped. See `COMPLETED_MODULES.md` #38.

- ✅ Session 80 — App Store / Theme Studio read posture: public app catalog + by-id/slug + versions + theme packages/themes platform-scoped. See `COMPLETED_MODULES.md` #39.

- ✅ Session 81 — Vendor Store / SLA / Success read posture: vendor SLA score + performance + health record-derived; marketplace revenue average platform-scoped. See `COMPLETED_MODULES.md` #40.

- ✅ Session 82 — Media / Files read posture: public product-media gallery + asset register/assignments + DAM/document/EAM lists platform-scoped. See `COMPLETED_MODULES.md` #41.

- ✅ Session 83 — Livestream read posture: public catalog + by-id detail platform-scoped; vendor's own streams record-derived. See `COMPLETED_MODULES.md` #42.

- ✅ Session 84 — B2B read posture: public/admin account+PO+quote lists platform-scoped; owner/vendor lists record-derived. See `COMPLETED_MODULES.md` #43.

- ✅ Session 85 — Omnichannel / POS edge read posture: admin channel catalog + channel-order lists platform-scoped; POS/edge device + offline-queue consoles platform-scoped. See `COMPLETED_MODULES.md` #44.

- ✅ Session 86 — Image / Voice Search read posture: public visual-search mall platform-scoped; voice STT has no Prisma and feeds module-14 search. See `COMPLETED_MODULES.md` #45.

- ✅ Session 87 — Customer Care / AI Workforce / Support Tickets read posture: CRM timeline + 360 view record-derived; care-agent/escalation/analytics/supervision + AI-OS catalogs + agent/task lists platform-scoped. See `COMPLETED_MODULES.md` #46.

- ✅ Session 88 — WhatsApp Commerce read posture: wa_id federation platform-scoped; cart + order-by-number record-derived; channel catalog platform-scoped. See `COMPLETED_MODULES.md` #47.
- ✅ Session 89 — Workflow / Governance read posture: admin workflow + governance-policy/body/checklist + command-center consoles platform-scoped. See `COMPLETED_MODULES.md` #48.
- ✅ Session 90 — Data Platform / Mesh / Content Intelligence read posture: admin data-catalog + mesh products/contracts + digital-twin + knowledge-graph consoles platform-scoped. See `COMPLETED_MODULES.md` #49.
- ✅ Session 91 — Tax / AML / Financial Crime read posture: checkout tax + tax-rule catalog + AML/compliance-check + financial-overview/event-bus consoles platform-scoped. See `COMPLETED_MODULES.md` #50.
- ✅ Session 92 — Announcements read posture: public catalog + homepage bar + by-id analytics platform-scoped. See `COMPLETED_MODULES.md` #51.
- ✅ Session 93 — Legal / Compliance pages read posture: public ToS/privacy pages + admin request console platform-scoped; my GDPR/consent inbox record-derived. See `COMPLETED_MODULES.md` #52.
- ✅ Session 94 — Monetization read posture: public featured placements + banner ads + API-pricing catalog platform-scoped. See `COMPLETED_MODULES.md` #53.
- ✅ Session 95 — User profile read posture: own profile record-derived; admin user console + digital-identity / verification catalogs + leftover commerceOS identities platform-scoped. Last unfinished FORCE-RLS read-posture module. See `COMPLETED_MODULES.md` #54.
- ✅ Session 96 — GraphQL schema (STEP 201/222): `docs/windels-platform.graphql` (700 model types · 73 enums · 676 Query + 872 Mutation fields) derived from Prisma schema + OpenAPI by `backend/scripts/generate-graphql.mjs`; drift-guarded by `graphql:check`, `tests/graphqlSchema.test.ts` + release-gate #13. Also repaired a catastrophic `schema.prisma` corruption on main (restored from `2f82bf6`, client regenerated, baseline green) and reverted the 74-file broken placeholder batch (Steps 191–200/271–280; spec docs kept). See `COMPLETED_MODULES.md` #55.
- ✅ Session 97 — Infrastructure as Code (STEP 206/226): `infra/` — backend + frontend Dockerfiles (offline Prisma client, Next.js standalone, non-root), `infra/terraform/aws/` (VPC/RDS PG16/ElastiCache Redis 7/ECS Fargate/ALB/SSM/autoscaling), `infra/helm/wmpc/` (deployments + migrate hook + ingress + HPA), guarded by `infra:check` + `tests/infrastructureAsCode.test.ts` + release-gate #13. See `COMPLETED_MODULES.md` #56.
- ✅ Session 98 — SDKs (STEP 217/222): `sdk/` — five zero-dependency clients (TypeScript fetch / Python urllib / PHP streams / Java HttpURLConnection / .NET HttpClient) each exposing 1,548 operations derived from the OpenAPI document by `backend/scripts/generate-sdk.mjs`; guarded by `sdk:check` + `tests/platformSdk.test.ts` (6 tests, incl. TS `tsc --noEmit` + Python `ast`). See `COMPLETED_MODULES.md` #57.
- ✅ Session 99 — Documentation portal (STEP 212/233): `docs/portal/index.html` (self-contained single-file portal — 73 documents · 8 sections · 11 artifacts, searchable, zero deps) + `docs/portal/index.json` + frontend `/docs` + `/docs/[slug]` (73 SSG pages, typechecked + built: 251 static pages) + DB-gated 16-volume library seed; guarded by `docs-portal:check` + `tests/documentationPortal.test.ts` (6 tests) + release-gate #13. See `COMPLETED_MODULES.md` #58.
- ✅ Session 100 — Component library (STEP 211/227): `packages/wmpc-ui` (`@wmpc/ui`) — 13 zero-dependency React primitives styled exclusively from `var(--wmpc-*)` design tokens (status palettes + semantic status colors added to the derived token system); `/design-system` showcase page (252 static pages); component catalog derived by `frontend/scripts/generate-component-catalog.mjs`; guarded by `ui:check` + `tests/designSystemPackage.test.ts` (6, incl. token drift lock) + `tokens:check` + release-gate #13. See `COMPLETED_MODULES.md` #59.
- ✅ Session 101 — Parts XVI & XXI proper implementation (Steps 191–200/271–280): 20-step coverage map (`docs/part-xvi-xxi-coverage.md`; 18 steps map to existing modules); genuine gaps built end-to-end — Step 191 AI Commerce Assistant (grounded replies from verified data only, `CommerceAssistantSession`/`Message`) and Step 192 Advanced Product Discovery (`SimilarProduct`/`FrequentlyPurchasedWith`, recompute from real order history) with migration `20260815100000_parts_xvi_xxi_commerce` (4 tenant-bound RLS tables), routes, 23 tests, census re-pins (685 tables / 656 FORCE candidates). See `COMPLETED_MODULES.md` #60.

- ✅ Session 102 — Flight booking platform (domestic + international): pluggable supplier architecture (Duffel, Tripgic, TRIPS, Travu, Travelport, Sabre, Amadeus + a test-only contract sandbox); live search with one-way/return/multi-city, four cabins, passenger bands, flexible dates, fare comparison and re-pricing before checkout; hold → verified payment (wallet/Paystack/Flutterwave/Stripe/PayPal) → supplier reservation → e-ticket with a conditional PAID-to-processing claim, deterministic references and an NGN ledger; customer and admin consoles; encrypted write-only supplier credentials with enable/verify guards; refunds, reschedules, supplier reconciliation and revenue reporting. Suppliers ship disabled and coverage `UNVERIFIED`; only a live probe can verify them. Sandbox end-to-end tests pass for Air Peace, Ibom Air, United Nigeria, Aero Contractors, Emirates, Qatar, Turkish and Ethiopian. Live ticketing still requires supplier contracts and credentials. See `docs/flights/FLIGHT_BOOKING_PLATFORM.md`.
- ✅ Session 103 — AI Agent Ecosystem Phase 2 (autonomous layer): audit confirmed the Phase-1 governed workforce, then built the missing autonomy, collaboration, goal, monitoring and learning layers ON the existing orchestrator — no parallel runtime. `AiAgentGoal`/`AiAgentMessage`/`AiAgentFinding` (tenant-isolated, RLS, migration `20261121000000_ai_agent_ecosystem`); deterministic goal decomposition + playbook engine (declining-sales-recovery, stockout-replenishment, fraud-response, delivery-delay-triage, marketplace-health-review) that sequences real sub-tasks through `submitTask`/`runTask` (policy gate, attributable approvals, idempotency and retries inherited); 7 self-monitoring evaluators raising deduped findings with opt-in auto-goal raising (`AI_AUTONOMY_AUTO_GOALS=true`, plan approval always human); agent memory wired to verified outcomes with retention purge; deterministic per-agent learning insights; emergency halt (platform setting + env override) enforced at every work entry point; Business Intelligence + Business Operations agents registered; AI Operations Command Center extended with Goals / Collaboration / Findings / Learning / Controls tabs. 31 new tests + full AI-suite green; freeze exceptions registered in `docs/ops/feature-freeze-baseline.json`; OpenAPI + capability matrix regenerated. See `AI_AGENT_ECOSYSTEM.md`.


## Validation

```bash
# from repo root — orchestrates both backend and frontend
npm run lint          # ESLint (backend flat config + next/core-web-vitals)
npm run typecheck     # tsc --noEmit (both apps)
npm test              # Vitest backend suite
npm run build         # backend tsc + frontend next build
```

> Sandbox note: `binaries.prisma.sh` is unreachable in CI sandboxes, so generate the
> Prisma client with the offline fallback: `node backend/scripts/stub-engine-server.mjs 5555 &`
> then `PRISMA_ENGINES_MIRROR=http://127.0.0.1:5555 node backend/scripts/generate-client.mjs`
> (or just `npx prisma generate` on a machine with network access).

## Session 3 Demo Logins

| Role | Email | Password |
|------|-------|----------|
| Vendor | vendor@windels.com | Vendor@2024 |
| Food vendor | foodvendor@windels.com | Vendor@2024 |
| Customer | customer@windels.com | Customer@2024 |
| Delivery | delivery@windels.com | Delivery@2024 |

> Seed includes 5 products, 3 subscription plans, an affiliate program, a demo event with tickets, 3 commission rules, and notification preferences. Requires Postgres + Redis (`docker compose up -d`) and `npm run db:seed`.

## Documentation

Full specification: `docs/archive/SPECIFICATION_V49_HISTORY.md` (v4.9 Enterprise Edition, 290 Steps, 25 Sessions)

### Global logistics planning

See [Global logistics architecture and delivery plan](docs/GLOBAL_LOGISTICS.md) for the hybrid worldwide network, current gaps, safety requirements and implementation sequence. The dispatch and agent-rate policies described there are foundational helpers, not an operational payment or logistics service.
