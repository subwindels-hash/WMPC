# Session 15 — Enterprise Commerce Intelligence & Ecosystem Platform (Steps 130–143) — Folder / File Structure Plan

**Global Rule Compliance:** Complete folder/file structure for Session 15 before code, with location + rationale per file. Session 15 is 14 steps (130-143) — massive, so batched: Batch 1 (this turn) implements core tables + services for all 14 modules with pure helpers + minimal functional APIs; follow-up batches will deepen UI.

## 1. Backend — Prisma Schema (`backend/prisma/schema.prisma`) — additive expansion from 197 → ~250 models

Existing Session 15 models already in schema (added earlier as placeholder):
- Step 132: `Warehouse`, `WarehouseItem`, `PickList`
- Step 135: `B2BAccount`, `PurchaseOrder`
- Step 139: `Workflow`, `WorkflowRun`, `WorkflowTrigger`
- Step 141: `ApiKey`, `WebhookEndpoint`

**New models to add in Session 15 Batch 1 (all additive, no FK from existing tables to new):**

- **Step 130 — Promotion & Marketing Engine:**
  - `Promotion` (id, name, slug, type: %/fixed/BOGO/mix_match/bundle/volume/tiered/category/brand/vendor/customer_group/happy_hour/holiday/birthday/anniversary/first_purchase/referral/cashback/free_shipping/free_gift, discount_type, discount_value, scope, scope_id, conditions JSON, starts_at, ends_at, usage_limit, used_count, is_active, created_by, AI fields: predicted_performance, roi, abuse_score)
  - `PromotionRule` (promotion_id, rule_type: min_spend/min_qty/customer_group/brand/category/bundle, config JSON)
  - `PromotionUsage` (promotion_id, user_id, order_id, discount_applied, metadata)
  - Reuses existing `Coupon`, `FlashSale`, `Campaign` — no duplication

- **Step 131 — AI Recommendation Engine (deepened):**
  - `AiRecommendation` (user_id, product_id, type: recommended_for_you/similar/frequently_bought/trending_near_you/recently_viewed/new_arrivals/assistant, score, reason, metadata, created_at)
  - `RecommendationSession` (user_id, session_id, context JSON, created_at)
  - Reuses existing `ProductView`, `RecommendationFeedback`, `ProductAnalytics` — extends with AI scoring

- **Step 132 — Warehouse & Fulfillment (enhanced):**
  - `WarehouseTransfer` (from_warehouse_id, to_warehouse_id, status, items JSON, created_at)
  - `WarehouseStaff` (warehouse_id, user_id, role, created_at)
  - `WarehouseBin` (warehouse_id, aisle, shelf, bin, product_id nullable, capacity)
  - `ShippingLabel` (order_id, warehouse_id, carrier, tracking_number, label_url)
  - Reuses `Warehouse`, `WarehouseItem`, `PickList`

- **Step 133 — Returns, Refunds & Dispute Resolution (RMA):**
  - `ReturnRequest` (id, order_id, user_id, type: RETURN/EXCHANGE, reason, status: REQUESTED/APPROVED/RECEIVED/INSPECTED/REFUNDED/REJECTED, inspection_result, refund_amount, return_label_url, tracking_number, audit_history JSON)
  - `ReturnItem` (return_id, order_item_id, product_id, quantity, reason)
  - `ReturnInspection` (return_id, inspector_id, condition, notes, images, created_at)
  - Reuses `Refund`, `Dispute`, `Escrow` refund path — not parallel ledger

- **Step 134 — Subscription Commerce Engine (enhanced):**
  - `SubscriptionBox` (plan_id, name, items JSON, price, billing_cycle)
  - `SubscriptionUsageRecord` (subscription_id, metric, quantity, recorded_at)
  - Enhances existing `SubscriptionPlan` (weekly/custom billing already via enum extension), `UserSubscription` (pause/resume/upgrade/downgrade, billing retry), `SubscriptionInvoice`
  - Reuses Step 11 billing engine — no new billing

- **Step 135 — B2B Marketplace (enhanced, existing base):**
  - `B2BTeam` (account_id, name, members JSON)
  - `B2BQuote` (account_id, vendor_id, items JSON, status: DRAFT/SENT/NEGOTIATING/ACCEPTED/REJECTED, quoted_price, valid_until)
  - Reuses `B2BAccount`, `PurchaseOrder`

- **Step 136 — Vendor Success Center:**
  - `VendorPerformance` (vendor_id, period, revenue, orders, rating, fulfillment_rate, response_time, score, benchmarking JSON)
  - `VendorHealthScore` (vendor_id, overall_score, factors JSON: SLA/on-time/fulfillment/response/satisfaction, level: HEALTHY/AT_RISK/CRITICAL)
  - `VendorLearningProgress` (vendor_id, program_id, progress_pct, completed)
  - Reuses `VendorSla`, `VendorAnalytics`, `CertificationProgram`

- **Step 137 — AI Commerce Copilot:**
  - `AiCopilotSession` (user_id, role: CUSTOMER/VENDOR/ADMIN, context_type: shopping_assistant/product_discovery/gift_finder/size_fit/order_return/product_writer/seo_optimizer/pricing_advisor/executive_report/fraud_summary, status, created_at)
  - `AiCopilotMessage` (session_id, sender: user/ai/system, message, intent, tools_used JSON, created_at)
  - Reuses `AiAgent`, `AiAgentTask`, `AiModel` — copilot is specialization on AI Agent OS (Step 181), not new framework

- **Step 138 — BI & Executive Dashboard:**
  - `BiReport` (name, type: revenue_forecast/profit_analysis/clv/churn/vendor_profitability/inventory/sales_forecast/marketplace_health/heatmap/geo/fraud/kpi/executive_summary, data JSON, generated_at, created_by)
  - `RevenueForecast` (period, predicted_revenue, confidence, factors JSON)
  - `MarketplaceHealth` (date, overall_score, vendor_health_avg, inventory_health, order_fulfillment_rate, fraud_rate, operational_kpi JSON)
  - `ScheduledReport` (name, report_type, schedule: DAILY/WEEKLY/MONTHLY, recipients, last_run_at, next_run_at, is_active)
  - `SalesHeatmap` (region, product_id, sales_count, revenue, lat/lng)
  - Reuses `AnalyticsEvent`, `Revenue` aggregation via existing adminReporting

- **Step 139 — Workflow Automation Platform (BPMN-inspired enhancement):**
  - Existing `Workflow` (name, trigger, is_active, nodes JSON, version) enhanced with timer/human approval/AI decision/rollback nodes
  - `WorkflowNode` explicit table optional, but keep nodes JSON for flexibility + add `WorkflowVersion` (workflow_id, version, nodes, changelog)
  - `WorkflowAuditLog` (workflow_id, run_id, node_id, action, actor, timestamp, metadata)
  - Reuses existing `WorkflowRun` (status PENDING/RUNNING/COMPLETED/FAILED, context, current_node)
  - Example workflows seeded: Vendor Registration, Commerce pipeline, Fraud pipeline (orchestrate existing Fraud Detection Step 10 + AI-SOC Step 127)

- **Step 140 — Omnichannel Commerce Platform:**
  - `OmnichannelChannel` (id, name: facebook/instagram/tiktok/whatsapp/pos/mobile/web/api/social/live/qr, config JSON, is_active, sync_status)
  - `ChannelInventorySync` (channel_id, product_id, quantity, price, last_sync_at, status)
  - `ChannelOrder` (channel_id, external_order_id, order_id nullable, data JSON, status, created_at)
  - Centralized inventory/pricing/order sync via existing `ProductInventory`, `ProductPricingRule`, `Order`

- **Step 141 — Headless Commerce & Developer Platform (enhanced):**
  - Existing `ApiKey` (user_id, name, key_hash, key_prefix, scopes, is_active, last_used_at)
  - Existing `WebhookEndpoint` (user_id, url, events, secret, is_active)
  - `OAuthApp` (user_id, name, client_id, client_secret_hash, redirect_uris, scopes, is_active)
  - `DeveloperSdk` (language: js/ts/php/python/java/.net/cli, version, download_url, docs_url)
  - `Plugin` (name, slug, type: payment/shipping/erp/crm/marketing/ai/analytics, config JSON, version, is_active)
  - `ExtensionMarketplaceItem` (name, type, price, version, rating, install_count, is_verified)
  - Reuses `ApiKey`, `WebhookEndpoint`, `FeatureFlag` for versioning

- **Step 142 — Enterprise CMS & Experience Builder:**
  - Existing `Page`, `PageBlock`, `BlogPost`, `BlogCategory`, `EmailTemplate`, `DynamicForm`
  - `LandingPage` (slug, title, blocks JSON, template, status: DRAFT/PUBLISHED, seo JSON, ab_test_id)
  - `HelpArticle` (slug, title, body, category, order, is_published)
  - `FaqItem` (question, answer, category, order, is_published)
  - `KnowledgeBaseArticle` (slug, title, body, tags, views)
  - `Popup` (name, trigger: exit_intent/time_on_page/scroll, content JSON, is_active)
  - `AbTest` (name, page_id, variants JSON, traffic_split, status, winner_variant, created_at)
  - Reuses `Page`/`PageBlock` as base builder

- **Step 143 — Localization & Global Commerce:**
  - `Language` (code: en/fr/ar/ha/ig/yo, name, is_rtl, is_active)
  - `Currency` (code: NGN/USD/EUR/GBP/GHS/KES/ZAR, name, symbol, is_active)
  - `FxRate` (from_currency, to_currency, rate, source, updated_at)
  - `TaxJurisdiction` (country_code, state_code, city, tax_type, rate, is_active) — complements `TaxRule` Step 161
  - `LocalHoliday` (country_code, date, name)
  - `CountryRestriction` (country_code, restriction_type: shipping/payment/product, is_blocked, reason)
  - Reuses existing `ProductRegionPricing` (regional pricing), `ShippingZoneRate`, `Country/State/City`, `PlatformSetting` for intl shipping/payment methods, `lib/i18n.ts` static rates replaced with live FX

## 2. Backend — Services (flat per convention)

- `promotion.service.ts` (Step 130) — pure helpers: `validatePromotion`, `calculateDiscount`, `discountForType` (%, fixed, BOGO, bundle, volume, tiered), `detectAbuse` (velocity checks), `predictPerformance` (stub AI score), `calculateROI`. Reuses coupon math from Session 6.
- `aiRecommendation.service.ts` (131) — `scoreFrequentlyBought`, `scoreAlsoViewed`, `scoreTrendingNearYou`, `scorePersonalized`, `generateAssistantRecommendations`, `feedbackDownrank`. Reuses `productView`, `orderItem co-occurrence`.
- `warehouse.service.ts` (132, enhance existing) — transfers, bin management, staff roles, shipping labels, batch/serial tracking, QC, returns processing, forecasting stub
- `returnRequest.service.ts` (133) — RMA lifecycle REQUESTED→APPROVED→RECEIVED→INSPECTED→REFUNDED/REJECTED, partial/full refunds via escrow wallet, return label generation, inspection workflow, evidence upload, escalation, audit history, AI dispute assistant stub
- `subscriptionCommerce.service.ts` (134) — weekly/monthly/quarterly/annual/custom billing, trials, subscription boxes, pause/resume/upgrade/downgrade, auto-renewal, billing retry, failed-payment recovery, usage-based billing, analytics; reuses `subscription.service.ts`
- `b2b.service.ts` (135, enhance) — company accounts/teams/departments, POs, RFQs, quote negotiation, contract pricing, credit limits, Net 30/60/90, business catalogs, approval workflows; reuses existing `B2BAccount`, `PurchaseOrder`
- `vendorSuccess.service.ts` (136) — vendor CRM, performance dashboard, health score (`scoreVendorHealth`), AI business coach stub, learning center, certification, SLA monitoring, revenue analytics, satisfaction, benchmarking
- `aiCopilot.service.ts` (137) — sessions/messages, shopping assistant/product discovery/gift finder/size/fit/order/return, vendor product writer/SEO optimizer/pricing advisor, admin executive reports/fraud summaries/security insights/compliance; reuses `AiAgent`/`AiModel` OS
- `biReporting.service.ts` (138) — revenue forecast, profit analysis, CLV, churn prediction, vendor profitability/health scoring, inventory & sales forecasting, marketplace health score, sales heatmaps, regional/geo analytics, fraud analytics, operational KPIs, AI executive summaries, board reports, scheduled reports (daily/weekly/monthly)
- `workflow.service.ts` (139, enhance existing) — BPMN-inspired: conditional logic, event-driven, AI decision nodes, human approval nodes, timers, scheduled jobs, retries exponential backoff, rollback, versioning, audit logging, workflow-trigger/status APIs, example workflows seeding
- `omnichannel.service.ts` (140) — channels (facebook/instagram/tiktok/whatsapp/pos/mobile/web/api/social/live/qr), centralized inventory/pricing/order sync, customer mgmt, analytics across channels
- `developerPlatform.service.ts` (141, enhance existing) — OAuthApps, SDKs (JS/TS/PHP/Python/Java/.NET + CLI v4.7 merge), plugin/theme framework, event bus, extension marketplace, developer portal docs, sandbox, API analytics/rate limiting, integration marketplace, versioning
- `cms.service.ts` (142) — landing pages, blog (existing), help center, FAQ, knowledge base, dynamic content, forms/popups/banners, email template builder, content scheduling, personalization, A/B testing; reuses `Page`/`PageBlock`/`BlogPost`/`DynamicForm`/`EmailTemplate`
- `localization.service.ts` (143) — languages (+RTL), multi-currency, FX management (live rates), regional pricing/catalogs (reuses `ProductRegionPricing`), tax jurisdictions (reuses `TaxRule`), time zones, local holidays, localization AI stub, country restrictions, intl shipping/payment methods

All services export pure helpers unit-tested: promotion math, recommendation scoring, health scoring, CLV/churn calc, FX conversion, channel sync status, workflow node validation, A/B test winner calc, etc.

## 3. Backend — Controllers & Routes

- `promotion.controller.ts` + `promotion.routes.ts` → `/api/v1/promotions` (CRUD, validate, usage, AI recommend, ROI), `/api/v1/promotions/:id/rules`, `/api/v1/promotions/ab-test`
- `aiRecommendation.controller.ts` + `aiRecommendation.routes.ts` → `/api/v1/recommendations/:userId/for-you`, `/similar/:productId`, `/frequently-bought/:productId`, `/trending`, `/recently-viewed`, `/new-arrivals`, `/assistant`
- `warehouse.controller.ts` (enhance existing) + `warehouse.routes.ts` → `/fulfillment/warehouses`, `/transfers`, `/bins`, `/pick-lists`, `/shipping-labels`
- `returnRequest.controller.ts` + `returns.routes.ts` → `/api/v1/returns` (RMA), `/api/v1/returns/:id/inspect`, `/api/v1/returns/:id/label`
- `subscriptionCommerce.controller.ts` + `subscriptionCommerce.routes.ts` → `/api/v1/subscription-commerce/boxes`, `/usage`, plus reuse `/subscriptions`
- `b2b.controller.ts` (enhance) + `b2b.routes.ts` → existing `/b2b/accounts`, `/purchase-orders`, plus `/teams`, `/quotes`
- `vendorSuccess.controller.ts` + `vendorSuccess.routes.ts` → `/api/v1/vendor-success/performance`, `/health-score`, `/benchmark`, `/crm`
- `aiCopilot.controller.ts` + `aiCopilot.routes.ts` → `/api/v1/ai-copilot/sessions`, `/messages`, `/shopping-assistant`, `/product-writer`
- `biReporting.controller.ts` + `biReporting.routes.ts` → `/api/v1/bi/reports`, `/revenue-forecast`, `/marketplace-health`, `/sales-heatmap`, `/scheduled-reports`
- `workflow.controller.ts` (enhance existing) + `workflow.routes.ts` → `/workflows`, `/:id/versions`, `/:id/audit`, `/runs/:id/rollback`, plus trigger/status APIs
- `omnichannel.controller.ts` + `omnichannel.routes.ts` → `/api/v1/omnichannel/channels`, `/inventory-sync`, `/orders`
- `developerPlatform.controller.ts` (enhance) + `developerPlatform.routes.ts` → existing `/developer/api-keys`, `/webhooks`, plus `/oauth-apps`, `/sdks`, `/plugins`, `/extensions`
- `cms.controller.ts` + `cms.routes.ts` → `/api/v1/cms/landing-pages`, `/help-articles`, `/faq`, `/knowledge-base`, `/popups`, `/ab-tests`, plus reuse `/pages`, `/blog`
- `localization.controller.ts` + `localization.routes.ts` → `/api/v1/localization/languages`, `/currencies`, `/fx-rates`, `/tax-jurisdictions`, `/holidays`, `/country-restrictions`

- `routes/index.ts` mount: `/promotions`, `/recommendations`, `/fulfillment` (existing), `/returns`, `/subscription-commerce`, `/b2b` (existing), `/vendor-success`, `/ai-copilot`, `/bi`, `/workflows` (existing), `/omnichannel`, `/developer` (existing), `/cms`, `/localization`

## 4. Backend — Tests (Vitest, pure helpers)

- `promotion.test.ts` (new) — `validatePromotion`, `calculateDiscount` (%/fixed/BOGO/bundle/volume/tiered), `detectAbuse`, `predictPerformance`
- `aiRecommendation.test.ts` (new) — scoring functions, feedback downrank, trending near you geo filter
- `vendorSuccess.test.ts` (new) — `scoreVendorHealth`, benchmarking, health levels
- `biReporting.test.ts` (new) — CLV, churn prediction, revenue forecast confidence, marketplace health score, heatmap aggregation, scheduled report next_run calc
- `workflow.test.ts` (new) — node validation (conditional/event/AI/human/timer), retry backoff, rollback, versioning, example workflows
- `localization.test.ts` (new) — FX conversion, RTL detection, tax jurisdiction resolve, holiday check, country restriction
- `omnichannel.test.ts` (new) — channel sync status, inventory merge, order mapping

Reuse existing test patterns: all pure, no DB.

## 5. Frontend — App Router Pages & Components

- `components/promotions/PromotionBuilder.tsx` — type selector (%/fixed/BOGO/bundle/volume/tiered/category/brand/vendor/customer-group/happy_hour/holiday...), discount inputs, scope, AI recommendations, ROI preview, abuse detection badge
- `components/recommendations/AiRecommendations.tsx` — for-you, similar, frequently-bought, trending-near-you, recently-viewed, new-arrivals, assistant chat, feedback loop
- `components/warehouse/WarehouseManager.tsx` — multi-warehouse/regions, transfers, pick/pack, shipping labels, bin/shelf, batch/serial, QC
- `components/returns/ReturnManager.tsx` — RMA form, items, labels, inspection, evidence upload, audit history
- `components/subscriptions/SubscriptionBoxManager.tsx` — boxes, usage-based billing, pause/resume/upgrade/downgrade
- `components/b2b/B2BAccountManager.tsx` — company accounts/teams/departments, POs, RFQs, quotes, contract pricing, credit limits, Net terms
- `components/vendorSuccess/VendorSuccessDashboard.tsx` — performance, health score, AI coach, learning center, SLA, benchmarking, revenue analytics
- `components/aiCopilot/AiCopilotChat.tsx` — customer shopping assistant, product discovery, gift finder, size/fit, order/return; vendor product writer, SEO optimizer, etc.; admin executive reports
- `components/bi/ExecutiveDashboard.tsx` — revenue forecast, profit, CLV, churn, vendor profitability, inventory/sales forecast, marketplace health, heatmaps, geo/fraud/operational KPIs, AI summaries, board reports, scheduled reports daily/weekly/monthly
- `components/workflow/WorkflowBuilder.tsx` — visual drag-drop (BPMN-inspired), conditional/event-driven, AI decision, human approval, timers, retries, rollback, versioning, audit log, trigger/status APIs, example workflows preview
- `components/omnichannel/ChannelManager.tsx` — facebook/instagram/tiktok/whatsapp/pos/mobile/web/api/social/live/qr, sync status, inventory/pricing/order sync
- `components/developer/DeveloperPortal.tsx` — REST/GraphQL, webhooks, OAuth, API keys, SDKs (JS/TS/PHP/Python/Java/.NET + CLI), plugin/theme, event bus, extension marketplace, docs, sandbox, analytics/rate limiting
- `components/cms/CmsBuilder.tsx` — landing pages, blog, help center, FAQ, knowledge base, dynamic content, forms/popups/banners, email template builder, content scheduling, personalization, A/B testing
- `components/localization/LocalizationManager.tsx` — languages (RTL badge), currencies, FX rates (live), regional pricing/catalogs, tax jurisdictions, time zones, holidays, country restrictions, intl shipping/payment

- Pages:
  - `/vendor/promotions` — promotion builder + list + ROI
  - `/recommendations` — AI recommendation UI (all types)
  - `/vendor/fulfillment` — warehouse & fulfillment dashboard
  - `/returns` — customer returns + vendor inspection + admin mediation
  - `/vendor/subscription-commerce` — boxes + usage billing
  - `/b2b` — B2B marketplace (accounts/teams/quotes/POs)
  - `/vendor/success` — vendor success center
  - `/ai-copilot` — AI commerce copilot (role-based)
  - `/dashboard/admin/bi` — BI & executive dashboard + scheduled reports
  - `/admin/workflows` — workflow automation builder + audit
  - `/omnichannel` — omnichannel manager
  - `/developer` — developer platform portal
  - `/cms` — enterprise CMS builder
  - `/localization` — localization & global commerce manager

## 6. Shared / Lib

- `frontend/src/lib/promotionTypes.ts` — promotion types, discount types
- `frontend/src/lib/recommendationTypes.ts`
- `frontend/src/lib/omnichannelTypes.ts`
- `frontend/src/lib/localizationTypes.ts`

## 7. Why this structure (per global rules)

- **Vertical step:** each domain has service+controller+route+UI together, not backend-only. Promotion = service + controller + route + PromotionBuilder UI.
- **Extend-don't-rebuild:** promotion reuses Coupon/FlashSale/Campaign math (not parallel); recommendations reuse ProductView/OrderItem co-occurrence/feedback; warehouse reuses Warehouse/WarehouseItem/PickList; returns reuses Refund/Dispute/Escrow refund path via resolveRefundSource; subscription-commerce reuses subscription.service billing; B2B reuses B2BAccount/PurchaseOrder; vendor success reuses VendorSla/VendorAnalytics/CertificationProgram; AI copilot reuses AiAgent/AiModel OS (Step 181 specialization); BI reuses analytics_events/adminReporting; workflow reuses Workflow/WorkflowRun + adds versioning/audit/rollback; omnichannel reuses ProductInventory/Pricing/Order; developer reuses ApiKey/WebhookEndpoint; CMS reuses Page/PageBlock/BlogPost/DynamicForm/EmailTemplate; localization reuses ProductRegionPricing/ShippingZoneRate/Country/State/City.
- **Additive, backward-compatible:** all new tables FK to existing (product/order/user) with CASCADE, no FK from existing to new — safe to drop. Enum additions (promotion types, channel types, etc.) additive. All new endpoints additive.
- **Pure helpers unit-tested:** promotion discount math, abuse detection, recommendation scoring, vendor health scoring, CLV/churn, revenue forecast confidence, FX conversion, workflow node validation, A/B test winner, channel sync, etc. — Vitest without DB.
- **No new payments ledger/wallet/streaming stack/search stack:** promotion discount applied at checkout via existing coupon logic (reduce total_amount), then wallet/escrow flow charges discounted amount; recommendations via existing search + view tables; streaming via existing LiveStream; installments via existing Wallet/Ledger.

## 8. Documentation

- `SESSION_TRACKER.md` — Session 15 progress: Steps 130-143 with sub-features checklist
- `ARCH_DECISION_LOG.md` — Session 15 decisions: promotion engine reuses coupon math, recommendations reuse view/co-occurrence, warehouse extends existing, returns reuses escrow refund path, subscription-commerce reuses billing, B2B teams/quotes, vendor success health scoring, AI copilot on Agent OS, BI forecasting/CLV/churn/marketplace health, workflow BPMN-inspired timers/human/AI/rollback/audit + example workflows Vendor Registration/Commerce/Fraud orchestrate existing Fraud Engine + AI-SOC, omnichannel centralized sync, developer platform CLI merge, CMS extends Page/Builder, localization FX live rates + RTL + tax jurisdictions.
