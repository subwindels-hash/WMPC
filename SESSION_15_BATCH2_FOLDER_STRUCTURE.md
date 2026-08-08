# Session 15 Batch 2 — Frontend Deep Polish + Integration — Folder/File Structure

**Goal:** Take Batch 1 core engine (244 models, 14 modules, 345 tests, backend + basic UI) and deepen frontend to production-grade + cross-module integration per spec.

## 1. Frontend — Components (existing + new, `frontend/src/components/`)

Existing Batch 1:
- `components/promotions/PromotionBuilder.tsx` (basic)
- `components/recommendations/AiRecommendations.tsx` (basic)
- `components/warehouse/WarehouseManager.tsx` (basic)
- `components/returns/ReturnManager.tsx` (basic)
- `components/subscriptions/SubscriptionBoxManager.tsx` (basic)
- `components/b2b/B2BAccountManager.tsx` (basic)
- `components/vendorSuccess/VendorSuccessDashboard.tsx` (basic)
- `components/aiCopilot/AiCopilotChat.tsx` (basic)
- `components/bi/ExecutiveDashboard.tsx` (basic)
- `components/workflow/WorkflowBuilder.tsx` (basic list)
- `components/omnichannel/ChannelManager.tsx` (basic)
- `components/developer/DeveloperPortal.tsx` (basic)
- `components/cms/CmsBuilder.tsx` (basic)
- `components/localization/LocalizationManager.tsx` (basic)

**Batch 2 additions / enhancements:**

- `components/promotions/PromotionBuilder.tsx` ENHANCED — full builder:
  - Type selector grid 20 types (icons: %/fixed/BOGO/mix_match/bundle/volume/tiered/category/brand/vendor/customer_group/happy_hour/holiday/birthday/anniversary/first_purchase/referral/cashback/free_shipping/free_gift)
  - Discount inputs (value, min_spend, min_qty, max_discount), scope selector (GLOBAL/CATEGORY/BRAND/VENDOR/CUSTOMER_GROUP/PRODUCT + scope_id dropdown from brands/categories/vendors), conditions builder (key/operator/value rows: min_spend >=, min_qty >=, customer_group in [], brand_id =, happy_hour start/end time, holiday date)
  - Date range (starts_at/ends_at), usage_limit, is_active toggle
  - AI panel: predicted_performance (0-100 gauge), suggested_discount, abuse_score (0-100 badge), ROI calculator (revenue, discountCost, marketingCost → ROI)
  - Preview: finalAmount = base - discount, trending/campaign performance chart (recharts)
  - Reuses `calculateDiscount`, `validatePromotion`, `detectAbuse`, `predictPerformance`, `calculateROI` pure helpers from promotion.service

- `components/warehouse/WarehouseManager.tsx` ENHANCED:
  - Tabs: Warehouses (list + create name/code/address/region/is_active), Inventory (product_id/qty/reserved/bin_location/batch_code/serial_numbers + available = qty-reserved), Transfers (from/to/items JSON/status PENDING/IN_TRANSIT/COMPLETED + create + advance), Bins (aisle/shelf/bin/capacity/current_qty/product_id), Staff (user_id/role PICKER/MANAGER/PACKER/QC/DRIVER + add/remove), PickLists (order_id/items/status PENDING/PICKED/PACKED/SHIPPED + advance), ShippingLabels (order_id/carrier/tracking/label_url), Forecast (avgDailySales/leadTimeDays → reorderPoint/needReorder/daysUntilOut via pure helper)
  - Uses `availableStock`, `forecastStock` helpers

- `components/returns/ReturnManager.tsx` ENHANCED:
  - Form: order_id/type RETURN/EXCHANGE/reason/items (productId/qty/orderItemId/reason)
  - List with status badges REQUESTED/APPROVED/RECEIVED/INSPECTED/REFUNDED/REJECTED/EXCHANGED, audit_history timeline (action/actor/timestamp/note), return_label_url + tracking, evidence upload (images stub), inspection form (condition NEW/USED/DAMAGED/DEFECTIVE/notes/images), transition buttons respecting RETURN_TRANSITIONS, label generation
  - Admin mediation: approve/reject + inspection + refund via escrow wallet path

- `components/subscriptions/SubscriptionBoxManager.tsx` ENHANCED:
  - Boxes: plan_id/name/items (productId/qty)/price/billing_cycle WEEKLY/MONTHLY/QUARTERLY/ANNUAL/CUSTOM/is_active
  - Usage: subscription_id/metric/quantity/recorded_at + summary aggregation per metric
  - Billing cycle helpers: nextBillingDate, prorated calc, pause/resume/upgrade/downgrade UI (reuse existing subscription.service)

- `components/b2b/B2BAccountManager.tsx` ENHANCED:
  - Accounts: company_name/reg_number/contact_email/phone/credit_limit/payment_terms NET_30/60/90/status PENDING/APPROVED/SUSPENDED
  - Teams: account_id/name/members (userId/role/department)
  - Quotes: quote_number/items/status DRAFT/SENT/NEGOTIATING/ACCEPTED/REJECTED/quoted_price/valid_until/notes + accept, PO creation from quote
  - POs: po_number/items/total/notes/status DRAFT/SUBMITTED/APPROVED/FULFILLED/REJECTED
  - Credit validation via validateCredit pure helper

- `components/vendorSuccess/VendorSuccessDashboard.tsx` ENHANCED:
  - Performance: period (2026-08/W32/Q3)/revenue/orders/rating/fulfillment_rate/response_time/score/benchmarking vs_avg/percentile/rank
  - Health: overall_score 0-100/factors on_time/fulfillment/response/satisfaction/revenue_trend/level HEALTHY/AT_RISK/CRITICAL (gauge)
  - AI Coach: suggestions area/suggestion/impact HIGH/MED/LOW via aiBusinessCoachSuggestion
  - Learning: progress_pct per program, certification
  - SLA monitoring: VendorSla on_time_target/fulfillment_target/max_response_hours
  - Revenue analytics: recharts line/bar for revenue/orders/rating, benchmarking

- `components/aiCopilot/AiCopilotChat.tsx` ENHANCED:
  - Sessions list (role CUSTOMER/VENDOR/ADMIN + context_type shopping_assistant/product_discovery/gift_finder/size_fit/order_return/product_writer/seo_optimizer/pricing_advisor/executive_report/fraud_summary...)
  - Chat: intent detection badge (product_search/return_request/pricing_advice/size_fit/gift_finder/seo_optimization/fraud_summary/general + confidence) + tools_used chips (search/recommendation/inventory/order/return/refund/pricing/promotion/product/review/attribute/seo/ai_model/content/fraud/security_event/risk_score/bi_report/revenue_forecast/marketplace_health)
  - Role-based quick prompts: CUSTOMER (shopping, gift, size, order), VENDOR (product writer, SEO, pricing), ADMIN (executive report, fraud summary, security insights, compliance)
  - Message history with sender user/ai/system, intent, tools, timestamp
  - Reuses AiAgent/AiModel OS specialization

- `components/bi/ExecutiveDashboard.tsx` ENHANCED:
  - KPI cards: totalRevenue, marketplaceHealth/100, topVendors, activePromotions/fraudAlerts (from executiveSummary)
  - Revenue forecast: period/predicted_revenue/confidence/factors seasonality/trend/promo_impact (chart), confidence via revenueForecastConfidence
  - Marketplace health: overall_score/vendor_health_avg/inventory_health/order_fulfillment_rate/fraud_rate/operational_kpi uptime/api_latency/error_rate (gauge + trend)
  - CLV: avgOrderValue*freq*lifespan via calculateCLV, churn: daysSinceLast/avgDaysBetween → risk + level LOW/MED/HIGH via predictChurn
  - Heatmap: region/product/sales_count/revenue/lat/lng aggregation via aggregateHeatmap, sales heatmap table/map stub
  - Scheduled reports: name/report_type/schedule DAILY/WEEKLY/MONTHLY/recipients/last_run/next_run/is_active + nextRunAt helper, create form
  - BiReports list: type revenue_forecast/profit_analysis/clv/churn/vendor_profitability/inventory/sales_forecast/marketplace_health/heatmap/geo/fraud/kpi/executive_summary/board + data JSON

- `components/workflow/WorkflowBuilder.tsx` ENHANCED:
  - List workflows (name/trigger/version/is_active/nodes types)
  - Builder: drag-drop nodes (types action/condition/timer/approval/ai_decision/event/human_approval/scheduled/retry/rollback), config per type (step/action/service/role/template/channels/event), next pointer, validation via validateWorkflowNodes
  - Versioning: versions list (version/nodes snapshot/changelog/created_by) + create version + changelog
  - Audit: audit_logs (action STARTED/NODE_COMPLETED/APPROVED/REJECTED/RETRIED/ROLLED_BACK/FAILED/COMPLETED/actor/timestamp/metadata)
  - Runs: runs list (workflow_id/status PENDING/RUNNING/COMPLETED/FAILED/context/current_node/started/completed/error) + rollback via canRollback
  - Retry backoff visualization: retryBackoff(attempt, baseMs)
  - Example workflows preview: Vendor Registration, Commerce, Fraud (orchestrates Fraud Engine + AI-SOC) + seed button

- `components/omnichannel/ChannelManager.tsx` ENHANCED:
  - Channels: name facebook/instagram/tiktok/whatsapp/pos/mobile/web/api/social/live/qr/display_name/config JSON (api_key/page_id/webhook)/is_active/sync_status IDLE/SYNCING/ERROR/PAUSED
  - Inventory sync: channel_id/product_id/quantity/price/last_sync/status PENDING/SYNCED/ERROR + sync form + status badge via channelSyncStatus
  - Orders: channel_id/external_order_id/order_id nullable/data/status PENDING/MAPPED/FULFILLED/CANCELLED/ERROR
  - Merge logic: mergeInventory(central, channelQtys) visualization

- `components/developer/DeveloperPortal.tsx` ENHANCED:
  - API Keys: name/scopes/is_active/key_prefix/last_used_at + generate (rawKey returned once) + revoke (existing)
  - Webhooks: url/events/secret/is_active + sign via signWebhook
  - OAuth Apps: name/client_id/redirect_uris/scopes/is_active + create (clientSecret returned once)
  - SDKs: language js/ts/php/python/java/.net/cli + version/download_url/docs_url/is_active + language valid via sdkLanguageValid + CLI v4.7 merge note
  - Plugins: name/slug/type payment/shipping/erp/crm/marketing/ai/analytics/security/tax/theme/config/version/is_active
  - Extension Marketplace: name/slug/type app/extension/theme/workflow/dashboard/report/ai_agent/prompt/automation/connector/price/version/rating/install_count/is_verified/is_active
  - Analytics: API usage via existing apiUsage middleware, rate limiting

- `components/cms/CmsBuilder.tsx` ENHANCED:
  - Landing Pages: slug/title/blocks JSON (hero/product_grid/testimonials/cta/text/image/video/faq + config/position)/template/status DRAFT/PUBLISHED/seo/ab_test_id
  - Help Articles: slug/title/body/category/order/is_published
  - FAQ: question/answer/category/order/is_published + list with category filter
  - Knowledge Base: slug/title/body/tags/views
  - Popups: name/trigger exit_intent/time_on_page/scroll/content JSON title/body/cta/image/form_fields/is_active
  - A/B Tests: name/page_id/variants name/blocks/weight/traffic_split/status DRAFT/RUNNING/COMPLETED/PAUSED/winner_variant + winner calc via calculateAbTestWinner + personalization via personalizationScore (userSegments/targetSegments)
  - Reuses Page/PageBlock/BlogPost/DynamicForm/EmailTemplate

- `components/localization/LocalizationManager.tsx` ENHANCED:
  - Languages: code en/fr/ar/ha/ig/yo native_name/is_rtl badge/is_active + create
  - Currencies: code NGN/USD/EUR/GBP/GHS/KES/ZAR/name/symbol/is_active
  - FX Rates: from_currency/to_currency/rate/source manual/api/bank/updated_at + upsert + convert via getFxRate/convertWithFx + formatCurrency via Intl
  - Tax Jurisdictions: country_code/state_code/city/tax_type VAT/GST/SALES/DIGITAL/EXCISE/WITHHOLDING/CUSTOMS/IMPORT/EXPORT/rate/is_active + resolve via resolveTaxJurisdiction city>state>country
  - Holidays: country_code/date/name + isHoliday check
  - Restrictions: country_code/restriction_type shipping/payment/product/login/is_blocked/reason + isCountryBlocked check + check via API
  - Time zones, regional pricing/catalogs via ProductRegionPricing reuse, intl shipping via ShippingZoneRate, local payment methods via PlatformSetting
  - Pure helpers: isRtlLanguage, convertCurrency, formatCurrency, resolveTaxJurisdiction, isHoliday, isCountryBlocked

## 2. Frontend — Pages (App Router, `frontend/src/app/`)

Batch 1 already has:
- /vendor/promotions, /recommendations, /vendor/fulfillment, /returns, /b2b, /vendor/success, /ai-copilot, /dashboard/admin/bi, /admin/workflows, /omnichannel, /cms, /localization, /vendor/subscription-commerce

Batch 2 adds/enhances:
- `/vendor/promotions/[id]/edit` — edit existing promotion + usage history + abuse detection + ROI chart
- `/vendor/fulfillment/warehouses/[id]` — warehouse detail: inventory + bins + staff + pick lists + transfers + shipping labels + forecast
- `/returns/[id]` — return detail: items + evidence + inspection + audit timeline + label + tracking + transition
- `/b2b/accounts/[id]` — B2B account detail: teams, quotes, POs, credit validation, contract pricing
- `/vendor/success/performance` — historical performance per period + benchmarking chart + health factors
- `/ai-copilot/sessions/[id]` — deep chat session with intent badges + tools + message history + role-based suggestions
- `/dashboard/admin/bi/reports/[id]` — BiReport detail: data JSON visualization + type-specific chart
- `/admin/workflows/[id]` — workflow detail: nodes visual (BPMN-inspired), versions, audit logs, runs, rollback, trigger/status APIs
- `/omnichannel/channels/[id]` — channel detail: config, inventory syncs, orders, sync status
- `/developer` — existing + enhanced with OAuthApps/SDKs/Plugins/ExtensionMarketplace + CLI + API analytics
- `/localization` already exists, enhanced with holidays/restrictions/tax jurisdictions detail
- `/cms/landing-pages/[id]` — landing page builder drag-drop blocks + SEO + AB test selector
- `/cms/ab-tests/[id]` — AB test detail: variants, traffic split, winner calc, conversion rates

All pages client components with 'use client', fetch from `NEXT_PUBLIC_API_URL || http://localhost:5000` + localStorage `wmpc_access_token`, reuse existing API client pattern.

## 3. Backend — Integration wiring (existing services, no new tables)

- **Promotion at checkout:** `order.service.ts` already has coupon discount reducing total_amount; extend to check `promotion.service` validateAndApply + apply discount proportionally across vendor groups (same pattern multi-vendor coupon)
- **Recommendations in storefront:** `storefront.service.ts` `getStorefrontFeed` already does weighted shuffle; inject AI recs for logged-in user via `aiRecommendation.service` getForYou + frequentlyBought + alsoViewed + trendingNearYou
- **Warehouse inventory sync:** `productInventory.service` adjustInventory already syncs product.stock; now also update `WarehouseItem` quantity + `ChannelInventorySync` status via `omnichannel.service` syncInventory
- **Returns integration:** `returnRequest.service` generateReturnLabel + inspection + transition → on REFUNDED status, call existing `refund.service` `refundEscrow` + wallet credit via REFUND category (existing)
- **Subscription boxes:** `subscriptionCommerce.service` boxes list/create + usage records; hook into existing `subscriptionRenewal.job` for usage-based billing (stub)
- **B2B:** `b2b.service` teams/quotes + credit validation; POs approval via workflow (human_approval node) → triggers workflow.service triggerWorkflow('PURCHASE_ORDER_CREATED')
- **Vendor Success:** `vendorSuccess.service` performance record + health score + AI coach; called from vendor dashboard after analytics events
- **AI Copilot:** `aiCopilot.service` sessions/messages + intent detection; tool execution stub calls search/inventory/pricing/promotion/fraud/bi services via suggestedToolsForIntent
- **BI:** `biReporting.service` executiveSummary aggregation from Order/Wallet/Fraud/Promotion; scheduled reports nextRunAt calc + notification queue for delivery (BullMQ)
- **Workflow:** `workflow.service` seedExampleWorkflows on admin init, versions/audit/rollback; triggerWorkflow called from order.service (ORDER_CREATED → Commerce workflow), auth.service (USER_REGISTERED → Vendor Registration), fraud.service (FRAUD_DETECTED → Fraud workflow)
- **Omnichannel:** `omnichannel.service` channel creation + inventory sync + channel orders; sync status via channelSyncStatus pure helper; mergeInventory via pure helper for central truth
- **Developer:** `developerPlatform.service` API key verification increments last_used_at, webhook signing via signWebhook, OAuthApps client_id/client_secret_hash, SDKs list with CLI, plugins/extensions list
- **CMS:** `cms.service` landing pages + help/faq/KB/popup/ab tests + winner calc + personalization score; reuse Page/PageBlock
- **Localization:** `localization.service` languages/currencies/FX rates + conversion with Intl formatting, tax jurisdiction resolve city>state>country, holiday/restriction checks, country restriction API

## 4. Shared / Lib

- `frontend/src/lib/promotionTypes.ts` — promotion types, discount types (reused from backend PROMOTION_TYPES)
- `frontend/src/lib/recommendationTypes.ts` — recommendation types
- `frontend/src/lib/omnichannelTypes.ts` — channel types
- `frontend/src/lib/localizationTypes.ts` — language codes, currency codes, tax types
- `frontend/src/lib/workflowTypes.ts` — node types (action/condition/timer/approval/ai_decision/event/human_approval/scheduled/retry/rollback)
- `frontend/src/lib/biTypes.ts` — report types, schedule types

## 5. Tests (Vitest, pure helpers — already covered in session15Expanded.test.ts)

Batch 2 adds integration-style but still pure:

- `promotionIntegration.test.ts` — promotion at checkout flow (discount + finalAmount)
- `warehouseIntegration.test.ts` — availableStock + forecastStock + mergeInventory
- `returnIntegration.test.ts` — RETURN_TRANSITIONS + auditEntry + label generation
- `localizationIntegration.test.ts` — FX convert + tax resolve + holiday + restriction + RTL
- `workflowIntegration.test.ts` — example workflows validate, version creation, rollback, seed

But all already covered in existing 345 tests + 44 tests in session15Expanded; no new DB needed.

## 6. Why this Batch 2 structure

- **Vertical step, extend-don't-rebuild:** each enhanced component reuses Batch 1 service + controller + route + model, adding UI depth not new backend. PromotionBuilder reuses calculateDiscount/validatePromotion/detectAbuse/predictPerformance/ROI; WarehouseManager reuses availableStock/forecastStock; ReturnManager reuses RETURN_TRANSITIONS/auditEntry; etc.
- **Additive, backward-compatible:** no new tables, only UI depth + integration wiring in existing order/storefront/warehouse/return/subscription/b2b/vendorSuccess/aiCopilot/bi/workflow/omnichannel/developer/cms/localization services. All new frontend routes additive.
- **Pure helpers unit-tested:** all new UI logic calls pure helpers already unit-tested in Batch 1 (345 tests). No new runtime deps.

## 7. Documentation

- Update `SESSION_TRACKER.md` Batch 1 → Batch 2 complete (frontend deep polish + integration)
- Append `ARCH_DECISION_LOG.md` Session 15 Batch 2 decisions: frontend deep components, integration wiring, promotion at checkout, recommendations in feed, warehouse inventory sync, returns refund path, subscription boxes usage, B2B teams/quotes credit validation, vendor success health/benchmark/coach, AI copilot intent/tools, BI executive summary + scheduled reports, workflow BPMN + example workflows seed, omnichannel sync status/merge, developer OAuth/SDKs/plugins, CMS landing/FAQ/KB/popup/AB winner, localization FX live + tax resolve + holidays/restrictions.
