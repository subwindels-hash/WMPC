# Session 17 — Enterprise Platform Ecosystem & Extensibility (Steps 154–160, Part XII v3.4) — Folder/File Structure Plan

**Global Rule Compliance:** Complete folder/file structure for Session 17 before code, with location + rationale per file. Session 17 is 7 steps (154-160) + Global Branding Footer (v4.8).

## 1. Backend — Prisma Schema (`backend/prisma/schema.prisma`) — additive expansion from 319 → ~360 models

Existing Session 17 models already in schema (placeholder):
- `AppStoreApp` (id, name, slug, app_type marketplace|payment|shipping|erp|crm/marketing/ai/analytics/security/tax, developer, version, description, config JSON, permissions, rating, install_count, is_verified, is_active)
- `Theme` (id, name, config JSON primaryColor/font/layout/darkMode, is_active, is_default)
- `Tenant` (id, name unique, slug unique, domain unique, plan FREE/STARTER/PROFESSIONAL/ENTERPRISE/GOVERNMENT, status ACTIVE/SUSPENDED/CANCELLED, settings JSON)
- `BusinessRule` (id, name unique, domain general/pricing/promotions/orders/shipping/fraud/compliance/inventory, condition JSON field/operator/value, action JSON type/params, priority, is_active, version)

**New models to add in Session 17 Batch 1:**

- **Step 154 — Marketplace App Store & Extension Platform (full):**
  - `AppStoreVersion` (app_id, version, changelog, file_url, is_active, created_at)
  - `AppPermission` (app_id, permission: products:read/orders:write etc., description)
  - `AppInstallation` (app_id, tenant_id/user_id, installed_by, status INSTALLED/ACTIVE/SUSPENDED/UNINSTALLED, config JSON, installed_at)
  - `AppReview` (app_id, user_id, rating 1-5, review, created_at)
  - `DeveloperAccount` (user_id unique, organization_name, verified, api_keys_count, apps_count, revenue_share, created_at)
  - `DeveloperOrganization` (name, owner_id, members JSON userId/role, verified, created_at)
  - `PlatformExtension` (name, slug unique, type: app/extension/plugin/theme/workflow, version, config JSON, is_active)
  - `PlatformPlugin` (name, slug unique, type: payment/shipping/erp/crm/marketing/ai/analytics/security/tax/theme, config JSON, version, is_active) — note duplicate with Plugin from Session 15, reuse existing Plugin but keep this as alias? We'll reuse Plugin table for both.
  - `PluginPermission` (plugin_id, permission, description)

- **Step 155 — Theme Studio & Experience Builder + Global Branding Footer (v4.8):**
  - `ThemePackage` (id, name, slug unique, description, config JSON primaryColor/font/layout/darkMode/variables, is_active, is_default, created_by, created_at)
  - `ThemeAsset` (package_id, type: css/js/image/font, url, created_at)
  - `ThemeTemplate` (package_id, template_type: homepage/landing/storefront/checkout/product/category/dashboard/email/invoice/receipt/certificate, name, blocks JSON, config JSON, created_at)
  - `GlobalBrandingFooter` config stored via `PlatformSetting` key `global_branding_footer` with JSON { left: "Proudly Powered by WIL.®", right: "© {YEAR} WINDELS GROUP", year_dynamic: true, layout: "horizontal|stacked", themes: ["light","dark","system"] } — no new table, uses existing PlatformSetting + Theme config
  - Reuses `Theme` (existing), `ThemePackage`, `ThemeAsset`, `ThemeTemplate`

- **Step 156 — Marketplace Federation & Global Operations:**
  - `Marketplace` (id, name unique, slug unique, type: global/regional/country/brand/industry/franchise/government, description, settings JSON { shared_services, isolation_config }, is_active, created_at)
  - `MarketplaceRegion` (marketplace_id, region_code, country_code, is_active, config JSON)
  - `MarketplaceSetting` (marketplace_id, key, value JSON, category, created_at, unique marketplace+key)
  - Reuses `Country`, `Tenant`, `BusinessRule` for shared vs isolation logic

- **Step 157 — SaaS & Tenant Management Platform:**
  - Existing `Tenant` + new:
  - `TenantSubscription` (tenant_id, plan FREE/STARTER/PROFESSIONAL/ENTERPRISE/GOVERNMENT/CUSTOM, status ACTIVE/SUSPENDED/CANCELLED, billing_cycle MONTHLY/ANNUAL, current_period_start/end, auto_renew, created_at)
  - `TenantUsage` (tenant_id, metric: api_calls/storage_gb/ai_tokens/users/seats, quantity, period, recorded_at)
  - `TenantBilling` (tenant_id, invoice_number unique, amount, currency, status PENDING/PAID/FAILED, billing_period, created_at, paid_at)
  - Reuses `Tenant`, `SubscriptionPlan` for billing engine

- **Step 158 — Business Rule Engine (enhanced):**
  - Existing `BusinessRule` (name/domain/condition/action/priority/is_active/version) + new:
  - `BusinessRuleVersion` (rule_id, version, condition JSON, action JSON, changelog, created_by, created_at, unique rule+version)
  - `BusinessRuleExecution` (rule_id, entity_type, entity_id, input JSON, output JSON, matched, executed_at, status SUCCESS/FAILED, duration_ms)
  - `BusinessRuleTemplate` (name, domain, condition_template, action_template, description, is_public)
  - Reuses `BusinessRule`

- **Step 159 — Knowledge Graph & Semantic Intelligence:**
  - `KnowledgeGraphNode` (id, node_type: product/vendor/customer/order/category/brand/location/warehouse/campaign/payment/security_event/ai_model/document, entity_type, entity_id, properties JSON, embeddings_id, created_at)
  - `KnowledgeGraphEdge` (id, from_node_id, to_node_id, edge_type: belongs_to/purchased/viewed/related/similar/supplied_by, properties JSON, weight 0-1, created_at)
  - `SemanticEmbedding` (id, entity_type, entity_id, embedding vector JSON, model_id, created_at, unique entity_type+entity_id)
  - `SemanticSearchIndex` (id, query, results JSON, created_at)
  - `KnowledgeGraphInsight` (id, insight_type: fraud_pattern/relationship_analysis/recommendation_reasoning, description, nodes involved Int[], confidence, created_at)
  - Reuses `Product`, `User`, `Order`, `ProductCategory`, `ProductBrand`, `Country`, `Warehouse`, `Campaign`, `PaymentTransaction`, `SecurityEvent`, `AiModel`, `ManagedDocument`

- **Step 160 — Digital Twin & Operations Center:**
  - `DigitalTwinAsset` (id, asset_type: marketplace/warehouse/logistics/infrastructure/financial/customer_journey/vendor_ops/security_ops/ai_ops/network, name, properties JSON, status HEALTHY/DEGRADED/DOWN, last_sync_at)
  - `DigitalTwinEvent` (asset_id, event_type: status_change/capacity_alert/failure_prediction/maintenance, data JSON, created_at)
  - `DigitalTwinMetric` (asset_id, metric_name: cpu/memory/latency/throughput/capacity/utilization, value, timestamp)
  - `DigitalTwinSimulation` (id, asset_id, simulation_type: capacity/failure/maintenance, input JSON, result JSON, created_at)
  - Reuses `Warehouse`, `Order`, `ProductInventory`, `Shipment`, `SecurityEvent`, `AiModel`, `OperationalAlert`, `CommandCenterDashboard`

- **Step 155 v4.8 — Global Branding Footer Component:**
  - No new table — config in `PlatformSetting` key `global_branding_footer` + `Theme` config + frontend component `GlobalBrandingFooter.tsx` with dynamic year `new Date().getFullYear()`, layout horizontal two-sided on web/Windows/macOS (flex justify-between) vs horizontal-or-stacked on iOS/Android (stacked when width < 768), light/dark/system theme support via Tailwind dark: + existing theme variants, responsive small/large phones/tablets/desktop/resizable windows, exact wording: left "Proudly Powered by WIL.®", right "© {YEAR} WINDELS GROUP", reused across web, iOS, Android, Windows, macOS builds — implemented once here, not per platform. Backend provides config via `/api/v1/themes/branding-footer`.

## 2. Backend — Services (flat per convention)

- `appStore.service.ts` (154) — `validateAppType`, `validateAppLifecycle` (registration→verification→security review→digital signing→versioning→auto-update→rollback→compatibility→permissions→usage analytics→billing), `calculateAppRating`, `featureApp`, `aiRecommendApp`, `verifyApp`, `signApp`, `versionApp`, `autoUpdateApp`, `rollbackApp`, `checkCompatibility`, `trackUsage`, `billingApp`. Reuses `AppStoreApp`, `Plugin`, `ExtensionMarketplaceItem`, `TenantBilling`.
- `themeStudio.service.ts` (155) — `validateThemeConfig` (primaryColor/font/layout/darkMode/variables), `generateThemeCss` (global styles), `previewTheme` (live preview), `componentLibrary` (button/card/modal/table), `responsiveLayout` (mobile/desktop), `whiteLabelConfig` (branding/custom domain/logos/fonts/colors/icons/splash screens/feature toggles via FeatureFlag system Step 153), `globalBrandingFooterConfig` (left "Proudly Powered by WIL.®", right "© {YEAR} WINDELS GROUP" dynamic year, layout horizontal/stacked, themes light/dark/system). Pure helpers `isValidThemeTemplate`, `footerYear` (dynamic), `footerLayout` (horizontal vs stacked based on width).
- `marketplaceFederation.service.ts` (156) — `createMarketplace`, `addRegion`, `sharedServices` (auth/wallet/payments/AI/analytics/notifications/vendors/customers) vs isolation (catalogs/policies/taxes/pricing/branding/languages/compliance), `globalControlCenter`, `federateMarketplace`, `isolateMarketplace`. Reuses `Marketplace`, `Country`, `Tenant`.
- `saasTenant.service.ts` (157) — `provisionTenant`, `isolateTenant`, `brandingTenant`, `domainTenant`, `billingTenant` (usage-based, seat licensing, API/storage/AI-consumption, marketplace revenue sharing), `usageTenant`, `backupTenant`, `analyticsTenant`, `lifecycleTenant`, `migrationTenant`, `subscriptionPlans` Free/Starter/Professional/Enterprise/Government/Custom. Pure `calculateTenantUsage`, `calculateTenantBilling`, `tenantPlanLimits`.
- `businessRule.service.ts` (158, enhance existing) — visual rule builder, conditional/nested logic, expressions/variables, AI rule suggestions, testing sandbox, rule versioning; rule categories payments/orders/shipping/marketplace/promotions/fraud/KYC/compliance/inventory/vendor approval/customer eligibility/returns/notifications/taxes; rule actions approve/reject/escalate/notify/freeze/retry/route/calculate/schedule/execute workflow. Pure helpers `evaluateRuleCondition` (field/operator/value), `executeRuleAction`, `validateRuleGraph`, `versionRule`, `testRuleSandbox`, `aiSuggestRule`.
- `knowledgeGraph.service.ts` (159) — `createNode`, `createEdge`, `semanticSearch` (NL search, intent recognition, context awareness, relationship/similarity search), `knowledgeRetrieval`, `contextAwareResponse`, `recommendationReasoning`, `fraudPatternDiscovery`, `relationshipAnalysis`, `generateEmbeddings` (vector via AiModel embedding), `semanticSearchIndex`, `insightDiscovery`. Reuses `Product`, `User`, `Order`, etc.
- `digitalTwin.service.ts` (160) — `createTwinAsset`, `recordEvent`, `recordMetric`, `simulateCapacity`, `simulateFailure`, `predictiveMaintenance`, `incidentVisualization`, `resourceUtilization`, `performanceForecasting`, `aiOperationalInsights`, `realTimeVisualization` (marketplaces/warehouses/orders/inventory/vendors/customers/deliveries/payments/wallets/escrow/AI systems/security events/infrastructure/APIs/DBs). Pure helpers `twinHealthScore`, `predictFailure`, `forecastCapacity`, `utilizationRate`.

## 3. Backend — Controllers & Routes

- `appStore.controller.ts` + `appStore.routes.ts` → `/api/v1/app-store/apps`, `/:id/versions`, `/:id/permissions`, `/:id/installations`, `/:id/reviews`, `/:id/verify`, `/:id/sign`, `/developer/accounts`, `/developer/organizations`, `/extensions`, `/plugins`
- `themeStudio.controller.ts` + `themeStudio.routes.ts` → `/api/v1/themes`, `/:id/packages`, `/:id/assets`, `/:id/templates`, `/branding-footer`, `/preview`
- `marketplaceFederation.controller.ts` + `marketplaceFederation.routes.ts` → `/api/v1/marketplaces`, `/:id/regions`, `/:id/settings`, `/federation/global-control-center`, `/federation/shared-services`, `/federation/isolate`
- `saasTenant.controller.ts` + `saasTenant.routes.ts` → `/api/v1/tenants`, `/:id/subscriptions`, `/:id/usage`, `/:id/billing`, `/:id/provision`, `/:id/lifecycle`, `/plans`
- `businessRule.controller.ts` (enhance existing) + `businessRule.routes.ts` → `/api/v1/business-rules`, `/:id/versions`, `/:id/executions`, `/:id/test`, `/templates`, `/ai-suggest`
- `knowledgeGraph.controller.ts` + `knowledgeGraph.routes.ts` → `/api/v1/knowledge-graph/nodes`, `/edges`, `/search`, `/embeddings`, `/insights`, `/semantic-search`, `/fraud-patterns`, `/relationship-analysis`
- `digitalTwin.controller.ts` + `digitalTwin.routes.ts` → `/api/v1/digital-twin/assets`, `/:id/events`, `/:id/metrics`, `/:id/simulate`, `/operations-center`, `/health`, `/capacity-planning`

- `routes/index.ts` mount: `/app-store`, `/themes`, `/marketplaces`, `/tenants`, `/business-rules` (existing enhance), `/knowledge-graph`, `/digital-twin`

## 4. Backend — Tests (Vitest, pure helpers)

- `appStore.test.ts` — validateAppType, lifecycle, rating, feature, AI recommend, verify, signing, versioning, auto-update logic, compatibility, usage tracking, billing
- `themeStudio.test.ts` — validateThemeConfig, generateThemeCss, componentLibrary, responsiveLayout, whiteLabelConfig, footerYear dynamic (never hardcoded), footerLayout horizontal vs stacked, themes light/dark/system
- `marketplaceFederation.test.ts` — shared vs isolated services, global control center, regional/country/brand/industry/franchise/government types, federation logic
- `saasTenant.test.ts` — provision, isolation, branding, domain, billing usage-based/seat/API/storage/AI-consumption/revenue sharing, usage, backup, analytics, lifecycle, migration, plans Free/Starter/Professional/Enterprise/Government/Custom
- `businessRule.test.ts` — evaluateRuleCondition (field/operator/value), executeRuleAction (approve/reject/escalate/notify/freeze/retry/route/calculate/schedule/execute workflow), validateRuleGraph, versionRule, testRuleSandbox, aiSuggestRule, nesting, expressions/variables
- `knowledgeGraph.test.ts` — createNode, createEdge, semanticSearch NL/intent/context/relationship/similarity, knowledge retrieval, context-aware, recommendation reasoning, fraud pattern discovery, relationship analysis, embeddings generation, search index
- `digitalTwin.test.ts` — createTwinAsset, recordEvent, recordMetric, twinHealthScore, predictFailure, forecastCapacity, utilizationRate, simulate, incident visualization, resource utilization, performance forecasting, AI operational insights

All pure, no DB, reuse existing patterns.

## 5. Frontend — App Router Pages & Components

- `components/appStore/AppStoreManager.tsx` — app types marketplace/payment/shipping/ERP/CRM/marketing/AI/analytics/security/tax/identity/vendor/customer/mobile/internal, SDKs JS/TS/REST/GraphQL/mobile/CLI/event/webhook, lifecycle registration/verification/security review/digital signing/versioning/auto-update/rollback/compatibility/validation/permissions/usage analytics/billing, marketplace public/private/paid/free/subscription/one-time/trial, ratings, featured, AI recommendations, approval process, revenue sharing via Step 157 billing. List + create + versions + permissions + installations + reviews + developer accounts/orgs + extensions/plugins + billing

- `components/themeStudio/ThemeStudio.tsx` — drag-drop theme builder, live preview, component library button/card/modal/table, global styles/variables primaryColor/font/layout, dark/light mode/system, responsive layouts mobile/desktop, visual designers homepage/landing/storefront/checkout/product/category/dashboard/email/invoice/receipt/certificate, white-label branding custom domain/logos/fonts/colors/icons/splash screens/feature toggles via Feature Management Step 153, theme packages/assets/templates, live preview iframe, dark/light toggle. Plus `GlobalBrandingFooter.tsx` reusable component: left "Proudly Powered by WIL.®", right "© {YEAR} WINDELS GROUP" dynamic year via `new Date().getFullYear()`, horizontal two-sided layout on web/Windows/macOS (flex justify-between items-center), horizontal-or-stacked (powered-by line, then copyright line) on iOS/Android depending on available width (<768 stacked), renders correctly in light/dark/system theme and any existing theme variant, across small/large phones, tablets, desktop/resizable windows. Reused wherever footer appropriate across web, iOS, Android, Windows, macOS builds — implemented once here, not per platform.

- `components/marketplaceFederation/FederationManager.tsx` — global control center, marketplaces list type global/regional/country/brand/industry/franchise/government, regions, settings, shared services auth/wallet/payments/AI/analytics/notifications/vendors/customers vs isolation independent catalogs/policies/taxes/pricing/branding/languages/compliance, federation logic, one org multiple independent marketplaces.

- `components/saasTenant/TenantManager.tsx` — tenants list name/slug/domain/plan FREE/STARTER/PROFESSIONAL/ENTERPRISE/GOVERNMENT/CUSTOM/status ACTIVE/SUSPENDED/CANCELLED/settings branding/features/limits, provisioning/isolation/branding/domains/billing/usage/backups/analytics/lifecycle/migration, subscriptions plan/billing_cycle/current_period/status, usage metric api_calls/storage_gb/ai_tokens/users/seats/quantity/period, billing invoice_number/amount/currency/status/period, plans Free/Starter/Professional/Enterprise/Government/Custom, billing usage-based/seat licensing/API/storage/AI-consumption/marketplace revenue sharing.

- `components/businessRule/BusinessRuleBuilder.tsx` — visual rule builder drag-drop, conditional/nested logic, expressions/variables, AI rule suggestions, testing sandbox, rule versioning, rule categories payments/orders/shipping/marketplace/promotions/fraud/KYC/compliance/inventory/vendor approval/customer eligibility/returns/notifications/taxes, rule actions approve/reject/escalate/notify/freeze/retry/route/calculate/schedule/execute workflow, versions history, executions log input/output/matched/status/duration.

- `components/knowledgeGraph/KnowledgeGraphViewer.tsx` — nodes list node_type product/vendor/customer/order/category/brand/location/warehouse/campaign/payment/security_event/ai_model/document/entity_type/entity_id/properties/embeddings_id, edges list from/to/edge_type belongs_to/purchased/viewed/related/similar/supplied_by/properties/weight, embeddings, search index query/results, insights insight_type fraud_pattern/relationship_analysis/recommendation_reasoning/description/nodes/confidence, semantic search NL search/intent recognition/context awareness/relationship/similarity search, AI intelligence knowledge retrieval/context-aware responses/recommendation reasoning/fraud pattern discovery/relationship analysis, graph visualization (recharts or canvas), embeddings generation via AiModel.

- `components/digitalTwin/DigitalTwinCenter.tsx` — assets list asset_type marketplace/warehouse/logistics/infrastructure/financial/customer_journey/vendor_ops/security_ops/ai_ops/network/name/properties/status HEALTHY/DEGRADED/DOWN/last_sync_at, events asset/event_type status_change/capacity_alert/failure_prediction/maintenance/data, metrics asset/metric_name cpu/memory/latency/throughput/capacity/utilization/value/timestamp, simulations asset/simulation_type capacity/failure/maintenance/input/result, real-time visualization marketplaces/warehouses/orders/inventory/vendors/customers/deliveries/payments/wallets/escrow/AI systems/security events/infrastructure/APIs/DBs, operational intelligence live status/health monitoring/capacity planning/predictive maintenance/incident visualization/resource utilization/performance forecasting/AI operational insights, command center integration + health + capacity planning.

- `components/branding/GlobalBrandingFooter.tsx` (v4.8) — exact wording left "Proudly Powered by WIL.®", right "© {YEAR} WINDELS GROUP" dynamic year never hardcoded, horizontal two-sided layout on web/Windows/macOS (flex justify-between), horizontal-or-stacked on iOS/Android depending on width, light/dark/system theme, small/large phones/tablets/desktop/resizable windows, reused across web, iOS, Android, Windows, macOS — implemented once here.

- Pages:
  - `/app-store` — App Store manager + developer accounts/orgs + extensions/plugins + reviews + billing
  - `/theme-studio` — Theme Studio + live preview + white-label + branding + GlobalBrandingFooter preview
  - `/marketplaces` — Federation manager + global control center + shared vs isolation
  - `/tenants` — SaaS Tenant manager + provisioning/isolation/branding/domains/billing/usage/backups/analytics/lifecycle/migration + plans
  - `/business-rules` — Business Rule Engine builder + versions + executions + templates + AI suggestions + sandbox
  - `/knowledge-graph` — Knowledge Graph viewer + nodes/edges/embeddings/search/insights + semantic search + fraud patterns + relationship analysis
  - `/digital-twin` — Digital Twin & Operations Center + assets/events/metrics/simulations + real-time visualization + operational intelligence + command center
  - `/branding` — GlobalBrandingFooter demo page with light/dark/system themes + responsive + dynamic year

## 6. Shared / Lib

- `frontend/src/lib/appStoreTypes.ts` — app types, lifecycle statuses, permission types
- `frontend/src/lib/themeTypes.ts` — theme template types, white-label config, branding footer config
- `frontend/src/lib/federationTypes.ts` — marketplace types, shared vs isolated services
- `frontend/src/lib/tenantTypes.ts` — tenant plans, billing metrics, subscription statuses
- `frontend/src/lib/businessRuleTypes.ts` — rule categories, actions, condition operators, expression types
- `frontend/src/lib/knowledgeGraphTypes.ts` — node types, edge types, insight types
- `frontend/src/lib/digitalTwinTypes.ts` — asset types, event types, metric names, health statuses

## 7. Why this structure (per global rules)

- **Vertical step:** each domain service+controller+route+UI together (App Store = service + controller + route + AppStoreManager UI).
- **Extend-don't-rebuild:** App Store reuses Plugin/ExtensionMarketplaceItem/TenantBilling for billing/revenue sharing; Theme Studio reuses Theme/ThemePackage/ThemeAsset/ThemeTemplate/FeatureFlag for white-label/feature toggles; Marketplace Federation reuses Country/Tenant/BusinessRule + Tenant for isolation; SaaS Tenant reuses Tenant/SubscriptionPlan for billing + TenantBilling for invoices; Business Rule Engine reuses BusinessRule + Workflow for execute workflow action; Knowledge Graph reuses Product/User/Order/ProductCategory/ProductBrand/Country/Warehouse/Campaign/PaymentTransaction/SecurityEvent/AiModel/ManagedDocument as nodes; Digital Twin reuses Warehouse/Order/ProductInventory/Shipment/SecurityEvent/AiModel/OperationalAlert/CommandCenterDashboard as assets; Global Branding Footer reuses PlatformSetting + Theme config + existing component library/design tokens.
- **Additive, backward-compatible:** all new tables FK to existing with CASCADE, no FK from existing to new — safe to drop. Enum additions additive. All new endpoints additive. Global Branding Footer config additive via PlatformSetting key global_branding_footer, not new design system.
- **Pure helpers unit-tested:** validateAppType, lifecycle, rating, feature, AI recommend, verify, signing, versioning, auto-update, rollback, compatibility, usage, billing, validateThemeConfig, generateThemeCss, componentLibrary, responsiveLayout, whiteLabelConfig, footerYear dynamic never hardcoded, footerLayout horizontal vs stacked based on width, shared vs isolated services, federation logic, provisionTenant, isolateTenant, usage/billing calc, plan limits, evaluateRuleCondition, executeRuleAction, validateRuleGraph, versionRule, testRuleSandbox, aiSuggestRule, createNode, createEdge, semanticSearch NL/intent/context/relationship/similarity, knowledge retrieval, context-aware, recommendation reasoning, fraud pattern discovery, relationship analysis, embeddings generation, twinHealthScore, predictFailure, forecastCapacity, utilizationRate, simulate.
- **No duplicate functionality:** App Store vs Extension Marketplace already exists as ExtensionMarketplaceItem — reused; Theme Studio vs White-Label Enterprise Platform's UI layer — confirmed via Step 155 + Step 157 pairing, no new Part; Marketplace Federation vs Tenant Management — shared services vs isolation clearly separated; Business Rule Engine vs Workflow Automation — rule engine is condition→action, workflow is nodes with human/AI/timer; Knowledge Graph vs Search Intelligence — graph models relationships, search indexes them; Digital Twin vs Operations Center — twin visualizes assets, operations center is command center that consumes twin metrics.

## 8. Documentation

- `SESSION_TRACKER.md` — Session 17 progress: Steps 154-160 with sub-features checklist
- `ARCH_DECISION_LOG.md` — Session 17 decisions: App Store lifecycle, Theme Studio white-label + GlobalBrandingFooter reusable component with dynamic year + responsive horizontal/stacked + light/dark/system themes, Marketplace Federation global control center + shared services vs isolation, SaaS Tenant provisioning/isolation/branding/domains/billing/usage/backups/analytics/lifecycle/migration + plans + billing usage-based/seat/API/storage/AI-consumption/revenue sharing, Business Rule Engine visual builder + conditional/nested + expressions/variables + AI suggestions + sandbox + versioning + categories + actions, Knowledge Graph nodes/edges/embeddings/search/insights + semantic search NL/intent/context/relationship/similarity + AI intelligence retrieval/context-aware/recommendation reasoning/fraud pattern/relationship analysis, Digital Twin assets/events/metrics/simulations + real-time visualization + operational intelligence live status/health/capacity/predictive maintenance/incident/resource utilization/performance forecasting/AI insights.
