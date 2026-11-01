-- ============================================================
-- WMPC Operational SQL — Batch Backfill Audit (GENERATED)
-- Generated 2026-08-12 by scripts/pg-evidence/backfill-classify.mjs --emit-sql
-- Covers the 29 foundation tables + numbered-batch tables (09–34) +
-- ab_test + animal + announcement that had NO shipped audit file
-- (documentation drift found 2026-08-12 — GAP_ANALYSIS claimed
-- "batches 09–34" audits shipped, but only the 9 named-module files
-- existed; foundation tables had none either).
-- SELECT-only. Run on a COPY of production data before any tenant
-- holds real revenue. Classification decision per bucket:
--   PLATFORM_GLOBAL  → leave NULL (never backfilled)
--   INHERITABLE      → follow the FK probe to the parent tenant_id
--   DEFAULT_TENANT   → assign the product-chosen default tenant
--   MANUAL_QUEUE     → per-row owner decision required
-- ============================================================

-- 1) Per-table count of legacy (unattributed) rows vs total.
SELECT 'ab_tests' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "ab_tests"
UNION ALL
SELECT 'abac_policies' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "abac_policies"
UNION ALL
SELECT 'accessibility_audits' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "accessibility_audits"
UNION ALL
SELECT 'accessibility_compliances' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "accessibility_compliances"
UNION ALL
SELECT 'adrs' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "adrs"
UNION ALL
SELECT 'agent_installations' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "agent_installations"
UNION ALL
SELECT 'agent_listings' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "agent_listings"
UNION ALL
SELECT 'ai_audit_logs' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "ai_audit_logs"
UNION ALL
SELECT 'ai_community_assistants' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "ai_community_assistants"
UNION ALL
SELECT 'ai_copilot_messages' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "ai_copilot_messages"
UNION ALL
SELECT 'ai_copilot_sessions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "ai_copilot_sessions"
UNION ALL
SELECT 'ai_learning_assistants' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "ai_learning_assistants"
UNION ALL
SELECT 'ai_model_versions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "ai_model_versions"
UNION ALL
SELECT 'ai_models' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "ai_models"
UNION ALL
SELECT 'ai_prompts' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "ai_prompts"
UNION ALL
SELECT 'ai_recommendations' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "ai_recommendations"
UNION ALL
SELECT 'ai_training_datasets' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "ai_training_datasets"
UNION ALL
SELECT 'aml_transaction_monitorings' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "aml_transaction_monitorings"
UNION ALL
SELECT 'animal_fulfillments' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "animal_fulfillments"
UNION ALL
SELECT 'animal_policies' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "animal_policies"
UNION ALL
SELECT 'animal_policy_audits' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "animal_policy_audits"
UNION ALL
SELECT 'animal_products' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "animal_products"
UNION ALL
SELECT 'animal_seller_eligibility' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "animal_seller_eligibility"
UNION ALL
SELECT 'announcement_audit_logs' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "announcement_audit_logs"
UNION ALL
SELECT 'announcement_clicks' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "announcement_clicks"
UNION ALL
SELECT 'announcement_dismissals' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "announcement_dismissals"
UNION ALL
SELECT 'announcement_frequency_states' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "announcement_frequency_states"
UNION ALL
SELECT 'announcement_impressions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "announcement_impressions"
UNION ALL
SELECT 'announcement_notifications' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "announcement_notifications"
UNION ALL
SELECT 'announcements' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "announcements"
UNION ALL
SELECT 'anomaly_detections' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "anomaly_detections"
UNION ALL
SELECT 'api_gateways' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "api_gateways"
UNION ALL
SELECT 'api_keys' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "api_keys"
UNION ALL
SELECT 'api_lifecycles' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "api_lifecycles"
UNION ALL
SELECT 'api_marketplaces' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "api_marketplaces"
UNION ALL
SELECT 'api_monetizations' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "api_monetizations"
UNION ALL
SELECT 'app_installations' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "app_installations"
UNION ALL
SELECT 'app_permissions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "app_permissions"
UNION ALL
SELECT 'app_reviews' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "app_reviews"
UNION ALL
SELECT 'app_store_apps' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "app_store_apps"
UNION ALL
SELECT 'app_store_versions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "app_store_versions"
UNION ALL
SELECT 'appointments' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "appointments"
UNION ALL
SELECT 'architecture_decisions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "architecture_decisions"
UNION ALL
SELECT 'assessment_results' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "assessment_results"
UNION ALL
SELECT 'assessments' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "assessments"
UNION ALL
SELECT 'asset_assignments' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "asset_assignments"
UNION ALL
SELECT 'asset_audits' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "asset_audits"
UNION ALL
SELECT 'asset_depreciation' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "asset_depreciation"
UNION ALL
SELECT 'asset_maintenance' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "asset_maintenance"
UNION ALL
SELECT 'assets' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "assets"
UNION ALL
SELECT 'attack_predictions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "attack_predictions"
UNION ALL
SELECT 'b2b_accounts' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "b2b_accounts"
UNION ALL
SELECT 'b2b_quotes' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "b2b_quotes"
UNION ALL
SELECT 'b2b_teams' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "b2b_teams"
UNION ALL
SELECT 'backup_records' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "backup_records"
UNION ALL
SELECT 'badges' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "badges"
UNION ALL
SELECT 'banner_ads' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "banner_ads"
UNION ALL
SELECT 'batch_jobs' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "batch_jobs"
UNION ALL
SELECT 'behavior_profiles' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "behavior_profiles"
UNION ALL
SELECT 'beta_programs' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "beta_programs"
UNION ALL
SELECT 'bid_evaluations' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "bid_evaluations"
UNION ALL
SELECT 'bids' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "bids"
UNION ALL
SELECT 'blog_categories' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "blog_categories"
UNION ALL
SELECT 'blog_posts' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "blog_posts"
UNION ALL
SELECT 'booking_products' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "booking_products"
UNION ALL
SELECT 'branding_footer_templates' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "branding_footer_templates"
UNION ALL
SELECT 'budget_alerts' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "budget_alerts"
UNION ALL
SELECT 'bundle_items' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "bundle_items"
UNION ALL
SELECT 'business_continuity_plans' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "business_continuity_plans"
UNION ALL
SELECT 'business_rule_executions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "business_rule_executions"
UNION ALL
SELECT 'business_rule_templates' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "business_rule_templates"
UNION ALL
SELECT 'business_rule_versions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "business_rule_versions"
UNION ALL
SELECT 'business_rules' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "business_rules"
UNION ALL
SELECT 'calendar_availability' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "calendar_availability"
UNION ALL
SELECT 'calendar_events' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "calendar_events"
UNION ALL
SELECT 'calendar_resources' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "calendar_resources"
UNION ALL
SELECT 'calendar_syncs' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "calendar_syncs"
UNION ALL
SELECT 'call_recordings' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "call_recordings"
UNION ALL
SELECT 'campaigns' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "campaigns"
UNION ALL
SELECT 'capacity_plannings' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "capacity_plannings"
UNION ALL
SELECT 'carbon_footprints' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "carbon_footprints"
UNION ALL
SELECT 'carbon_goals' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "carbon_goals"
UNION ALL
SELECT 'cart_sessions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "cart_sessions"
UNION ALL
SELECT 'ce_credits' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "ce_credits"
UNION ALL
SELECT 'certificates' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "certificates"
UNION ALL
SELECT 'certification_checklists' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "certification_checklists"
UNION ALL
SELECT 'certification_programs' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "certification_programs"
UNION ALL
SELECT 'change_managements' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "change_managements"
UNION ALL
SELECT 'channel_inventory_syncs' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "channel_inventory_syncs"
UNION ALL
SELECT 'channel_orders' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "channel_orders"
UNION ALL
SELECT 'charter_members' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "charter_members"
UNION ALL
SELECT 'chat_audit_logs' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "chat_audit_logs"
UNION ALL
SELECT 'cold_chain_logs' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "cold_chain_logs"
UNION ALL
SELECT 'collaboration_messages' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "collaboration_messages"
UNION ALL
SELECT 'collaboration_sessions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "collaboration_sessions"
UNION ALL
SELECT 'command_center_dashboards' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "command_center_dashboards"
UNION ALL
SELECT 'command_center_widgets' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "command_center_widgets"
UNION ALL
SELECT 'command_executions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "command_executions"
UNION ALL
SELECT 'commerce_engine_insights' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "commerce_engine_insights"
UNION ALL
SELECT 'communication_timelines' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "communication_timelines"
UNION ALL
SELECT 'community_events' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "community_events"
UNION ALL
SELECT 'community_groups' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "community_groups"
UNION ALL
SELECT 'community_members' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "community_members"
UNION ALL
SELECT 'community_moderations' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "community_moderations"
UNION ALL
SELECT 'community_posts' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "community_posts"
UNION ALL
SELECT 'community_products' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "community_products"
UNION ALL
SELECT 'community_webinars' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "community_webinars"
UNION ALL
SELECT 'compliance_checks' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "compliance_checks"
UNION ALL
SELECT 'compliance_profiles' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "compliance_profiles"
UNION ALL
SELECT 'compliance_reports' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "compliance_reports"
UNION ALL
SELECT 'connector_installations' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "connector_installations"
UNION ALL
SELECT 'consent_records' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "consent_records"
UNION ALL
SELECT 'consent_versions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "consent_versions"
UNION ALL
SELECT 'contract_approvals' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "contract_approvals"
UNION ALL
SELECT 'contract_clauses' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "contract_clauses"
UNION ALL
SELECT 'contract_managements' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "contract_managements"
UNION ALL
SELECT 'contract_obligations' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "contract_obligations"
UNION ALL
SELECT 'contract_renewals' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "contract_renewals"
UNION ALL
SELECT 'contract_versions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "contract_versions"
UNION ALL
SELECT 'contracts' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "contracts"
UNION ALL
SELECT 'cost_forecasts' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "cost_forecasts"
UNION ALL
SELECT 'cost_items' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "cost_items"
UNION ALL
SELECT 'country_restrictions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "country_restrictions"
UNION ALL
SELECT 'coupon_usages' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "coupon_usages"
UNION ALL
SELECT 'coupons' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "coupons"
UNION ALL
SELECT 'courier_integrations' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "courier_integrations"
UNION ALL
SELECT 'course_chapters' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "course_chapters"
UNION ALL
SELECT 'course_enrollments' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "course_enrollments"
UNION ALL
SELECT 'course_lessons' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "course_lessons"
UNION ALL
SELECT 'course_products' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "course_products"
UNION ALL
SELECT 'creator_onboarding' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "creator_onboarding"
UNION ALL
SELECT 'credential_wallets' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "credential_wallets"
UNION ALL
SELECT 'cross_border_shipments' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "cross_border_shipments"
UNION ALL
SELECT 'customer_360_profiles' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "customer_360_profiles"
UNION ALL
SELECT 'customer_churn_predictions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "customer_churn_predictions"
UNION ALL
SELECT 'customer_interactions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "customer_interactions"
UNION ALL
SELECT 'customer_learning_centers' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "customer_learning_centers"
UNION ALL
SELECT 'customer_revenue_profiles' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "customer_revenue_profiles"
UNION ALL
SELECT 'customer_segments' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "customer_segments"
UNION ALL
SELECT 'data_anonymization_logs' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "data_anonymization_logs"
UNION ALL
SELECT 'data_catalog_sharings' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "data_catalog_sharings"
UNION ALL
SELECT 'data_lakes' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "data_lakes"
UNION ALL
SELECT 'data_masking_rules' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "data_masking_rules"
UNION ALL
SELECT 'data_pipelines' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "data_pipelines"
UNION ALL
SELECT 'data_quality_reports' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "data_quality_reports"
UNION ALL
SELECT 'data_requests' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "data_requests"
UNION ALL
SELECT 'data_residencies' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "data_residencies"
UNION ALL
SELECT 'data_warehouses' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "data_warehouses"
UNION ALL
SELECT 'decision_tables' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "decision_tables"
UNION ALL
SELECT 'decision_trees' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "decision_trees"
UNION ALL
SELECT 'delivery_analytics' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "delivery_analytics"
UNION ALL
SELECT 'delivery_repositories' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "delivery_repositories"
UNION ALL
SELECT 'delivery_routes' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "delivery_routes"
UNION ALL
SELECT 'delivery_schedules' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "delivery_schedules"
UNION ALL
SELECT 'delivery_trackings' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "delivery_trackings"
UNION ALL
SELECT 'developer_accounts' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "developer_accounts"
UNION ALL
SELECT 'developer_organizations' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "developer_organizations"
UNION ALL
SELECT 'developer_sdks' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "developer_sdks"
UNION ALL
SELECT 'device_fingerprints' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "device_fingerprints"
UNION ALL
SELECT 'device_profiles' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "device_profiles"
UNION ALL
SELECT 'device_trusts' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "device_trusts"
UNION ALL
SELECT 'devsecops_pipelines' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "devsecops_pipelines"
UNION ALL
SELECT 'digital_access' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "digital_access"
UNION ALL
SELECT 'digital_certificates' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "digital_certificates"
UNION ALL
SELECT 'digital_course_progress' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "digital_course_progress"
UNION ALL
SELECT 'digital_credentials' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "digital_credentials"
UNION ALL
SELECT 'digital_evidences' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "digital_evidences"
UNION ALL
SELECT 'digital_identities' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "digital_identities"
UNION ALL
SELECT 'digital_products' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "digital_products"
UNION ALL
SELECT 'disaster_recovery_plans' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "disaster_recovery_plans"
UNION ALL
SELECT 'dishes' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "dishes"
UNION ALL
SELECT 'disputes' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "disputes"
UNION ALL
SELECT 'document_access_logs' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "document_access_logs"
UNION ALL
SELECT 'document_ai_classifications' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "document_ai_classifications"
UNION ALL
SELECT 'document_approvals' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "document_approvals"
UNION ALL
SELECT 'document_ocrs' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "document_ocrs"
UNION ALL
SELECT 'document_retentions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "document_retentions"
UNION ALL
SELECT 'document_sharings' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "document_sharings"
UNION ALL
SELECT 'document_versions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "document_versions"
UNION ALL
SELECT 'documentation_pages' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "documentation_pages"
UNION ALL
SELECT 'documentation_volumes' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "documentation_volumes"
UNION ALL
SELECT 'dr_drills' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "dr_drills"
UNION ALL
SELECT 'drivers' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "drivers"
UNION ALL
SELECT 'dynamic_forms' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "dynamic_forms"
UNION ALL
SELECT 'edge_caches' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "edge_caches"
UNION ALL
SELECT 'edge_devices' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "edge_devices"
UNION ALL
SELECT 'email_templates' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "email_templates"
UNION ALL
SELECT 'engineering_standards' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "engineering_standards"
UNION ALL
SELECT 'erp_conflicts' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "erp_conflicts"
UNION ALL
SELECT 'erp_integrations' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "erp_integrations"
UNION ALL
SELECT 'erp_mapping_rules' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "erp_mapping_rules"
UNION ALL
SELECT 'erp_sync_logs' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "erp_sync_logs"
UNION ALL
SELECT 'error_budgets' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "error_budgets"
UNION ALL
SELECT 'error_logs' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "error_logs"
UNION ALL
SELECT 'escrow_events' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "escrow_events"
UNION ALL
SELECT 'esg_reports' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "esg_reports"
UNION ALL
SELECT 'etl_jobs' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "etl_jobs"
UNION ALL
SELECT 'event_streamings' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "event_streamings"
UNION ALL
SELECT 'event_tickets' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "event_tickets"
UNION ALL
SELECT 'event_waitlists' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "event_waitlists"
UNION ALL
SELECT 'events' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "events"
UNION ALL
SELECT 'evidence_items' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "evidence_items"
UNION ALL
SELECT 'evolution_reviews' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "evolution_reviews"
UNION ALL
SELECT 'experiment_dashboards' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "experiment_dashboards"
UNION ALL
SELECT 'experiment_metrics' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "experiment_metrics"
UNION ALL
SELECT 'experiment_variants' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "experiment_variants"
UNION ALL
SELECT 'experiments' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "experiments"
UNION ALL
SELECT 'explainability_reports' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "explainability_reports"
UNION ALL
SELECT 'extension_marketplace_items' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "extension_marketplace_items"
UNION ALL
SELECT 'external_payment_attempts' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "external_payment_attempts"
UNION ALL
SELECT 'external_payment_authorizations' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "external_payment_authorizations"
UNION ALL
SELECT 'external_payment_sessions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "external_payment_sessions"
UNION ALL
SELECT 'failover_events' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "failover_events"
UNION ALL
SELECT 'faq_items' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "faq_items"
UNION ALL
SELECT 'featured_placements' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "featured_placements"
UNION ALL
SELECT 'financial_crime_cases' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "financial_crime_cases"
UNION ALL
SELECT 'financial_domain_events' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "financial_domain_events"
UNION ALL
SELECT 'finops_dashboards' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "finops_dashboards"
UNION ALL
SELECT 'flash_sales' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "flash_sales"
UNION ALL
SELECT 'fleets' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "fleets"
UNION ALL
SELECT 'food_menus' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "food_menus"
UNION ALL
SELECT 'form_submissions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "form_submissions"
UNION ALL
SELECT 'form_templates' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "form_templates"
UNION ALL
SELECT 'forum_categories' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "forum_categories"
UNION ALL
SELECT 'forum_posts' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "forum_posts"
UNION ALL
SELECT 'forum_topics' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "forum_topics"
UNION ALL
SELECT 'fraud_alerts' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "fraud_alerts"
UNION ALL
SELECT 'fraud_ring_detections' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "fraud_ring_detections"
UNION ALL
SELECT 'fraud_rules' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "fraud_rules"
UNION ALL
SELECT 'future_cryptographies' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "future_cryptographies"
UNION ALL
SELECT 'future_ready_standards' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "future_ready_standards"
UNION ALL
SELECT 'geo_billing_rules' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "geo_billing_rules"
UNION ALL
SELECT 'global_readiness_scores' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "global_readiness_scores"
UNION ALL
SELECT 'government_procurements' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "government_procurements"
UNION ALL
SELECT 'ha_statuses' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "ha_statuses"
UNION ALL
SELECT 'health_checks' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "health_checks"
UNION ALL
SELECT 'help_articles' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "help_articles"
UNION ALL
SELECT 'homepages' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "homepages"
UNION ALL
SELECT 'human_reviews' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "human_reviews"
UNION ALL
SELECT 'identity_federations' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "identity_federations"
UNION ALL
SELECT 'incident_correlations' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "incident_correlations"
UNION ALL
SELECT 'incident_response_playbooks' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "incident_response_playbooks"
UNION ALL
SELECT 'innovation_projects' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "innovation_projects"
UNION ALL
SELECT 'installment_plans' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "installment_plans"
UNION ALL
SELECT 'installment_schedules' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "installment_schedules"
UNION ALL
SELECT 'integration_connectors' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "integration_connectors"
UNION ALL
SELECT 'integration_designers' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "integration_designers"
UNION ALL
SELECT 'inventory_optimizations' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "inventory_optimizations"
UNION ALL
SELECT 'kitchen_orders' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "kitchen_orders"
UNION ALL
SELECT 'knowledge_base_articles' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "knowledge_base_articles"
UNION ALL
SELECT 'landing_pages' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "landing_pages"
UNION ALL
SELECT 'languages' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "languages"
UNION ALL
SELECT 'learning_analytics' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "learning_analytics"
UNION ALL
SELECT 'learning_paths' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "learning_paths"
UNION ALL
SELECT 'learning_progresses' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "learning_progresses"
UNION ALL
SELECT 'legal_acceptances' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "legal_acceptances"
UNION ALL
SELECT 'legal_documents' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "legal_documents"
UNION ALL
SELECT 'license_keys' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "license_keys"
UNION ALL
SELECT 'live_stream_products' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "live_stream_products"
UNION ALL
SELECT 'live_streams' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "live_streams"
UNION ALL
SELECT 'local_holidays' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "local_holidays"
UNION ALL
SELECT 'log_entries' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "log_entries"
UNION ALL
SELECT 'login_activity' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "login_activity"
UNION ALL
SELECT 'low_code_apps' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "low_code_apps"
UNION ALL
SELECT 'low_code_endpoints' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "low_code_endpoints"
UNION ALL
SELECT 'low_code_objects' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "low_code_objects"
UNION ALL
SELECT 'low_code_pages' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "low_code_pages"
UNION ALL
SELECT 'loyalty_accounts' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "loyalty_accounts"
UNION ALL
SELECT 'loyalty_transactions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "loyalty_transactions"
UNION ALL
SELECT 'managed_documents' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "managed_documents"
UNION ALL
SELECT 'manufacturing_orders' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "manufacturing_orders"
UNION ALL
SELECT 'marketplace_health' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "marketplace_health"
UNION ALL
SELECT 'marketplace_regions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "marketplace_regions"
UNION ALL
SELECT 'marketplace_review_cases' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "marketplace_review_cases"
UNION ALL
SELECT 'marketplace_settings' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "marketplace_settings"
UNION ALL
SELECT 'marketplaces' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "marketplaces"
UNION ALL
SELECT 'maturity_assessments' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "maturity_assessments"
UNION ALL
SELECT 'maturity_dimensions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "maturity_dimensions"
UNION ALL
SELECT 'mdm_duplicates' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "mdm_duplicates"
UNION ALL
SELECT 'mdm_merge_requests' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "mdm_merge_requests"
UNION ALL
SELECT 'mdm_quality_scores' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "mdm_quality_scores"
UNION ALL
SELECT 'mdm_records' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "mdm_records"
UNION ALL
SELECT 'meeting_notes' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "meeting_notes"
UNION ALL
SELECT 'membership_products' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "membership_products"
UNION ALL
SELECT 'menu_categories' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "menu_categories"
UNION ALL
SELECT 'message_brokers' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "message_brokers"
UNION ALL
SELECT 'metadata_fields' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "metadata_fields"
UNION ALL
SELECT 'metadata_schemas' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "metadata_schemas"
UNION ALL
SELECT 'metric_entries' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "metric_entries"
UNION ALL
SELECT 'mfa_policies' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "mfa_policies"
UNION ALL
SELECT 'model_cost_tracking' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "model_cost_tracking"
UNION ALL
SELECT 'model_deployments' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "model_deployments"
UNION ALL
SELECT 'model_drifts' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "model_drifts"
UNION ALL
SELECT 'model_guardrail_logs' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "model_guardrail_logs"
UNION ALL
SELECT 'moderator_actions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "moderator_actions"
UNION ALL
SELECT 'multi_agency_workflows' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "multi_agency_workflows"
UNION ALL
SELECT 'network_analyses' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "network_analyses"
UNION ALL
SELECT 'nigerian_service_catalog' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "nigerian_service_catalog"
UNION ALL
SELECT 'nigerian_service_logs' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "nigerian_service_logs"
UNION ALL
SELECT 'nigerian_service_orders' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "nigerian_service_orders"
UNION ALL
SELECT 'notification_ai_optimizations' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "notification_ai_optimizations"
UNION ALL
SELECT 'notification_deliveries' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "notification_deliveries"
UNION ALL
SELECT 'notification_preferences' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "notification_preferences"
UNION ALL
SELECT 'notification_preferences_enhanced' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "notification_preferences_enhanced"
UNION ALL
SELECT 'notification_retry_logs' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "notification_retry_logs"
UNION ALL
SELECT 'notification_schedulings' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "notification_schedulings"
UNION ALL
SELECT 'notification_templates' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "notification_templates"
UNION ALL
SELECT 'oauth_apps' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "oauth_apps"
UNION ALL
SELECT 'offline_queues' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "offline_queues"
UNION ALL
SELECT 'omnichannel_channels' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "omnichannel_channels"
UNION ALL
SELECT 'operational_alerts' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "operational_alerts"
UNION ALL
SELECT 'order_status_history' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "order_status_history"
UNION ALL
SELECT 'organization_members' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "organization_members"
UNION ALL
SELECT 'organization_units' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "organization_units"
UNION ALL
SELECT 'organizations' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "organizations"
UNION ALL
SELECT 'page_blocks' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "page_blocks"
UNION ALL
SELECT 'pages' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "pages"
UNION ALL
SELECT 'partner_accounts' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "partner_accounts"
UNION ALL
SELECT 'partner_certifications' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "partner_certifications"
UNION ALL
SELECT 'partner_portals' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "partner_portals"
UNION ALL
SELECT 'password_reset_tokens' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "password_reset_tokens"
UNION ALL
SELECT 'payment_attempts' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "payment_attempts"
UNION ALL
SELECT 'payment_disputes' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "payment_disputes"
UNION ALL
SELECT 'payment_intents' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "payment_intents"
UNION ALL
SELECT 'payment_promises' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "payment_promises"
UNION ALL
SELECT 'pbac_policies' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "pbac_policies"
UNION ALL
SELECT 'performance_metrics' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "performance_metrics"
UNION ALL
SELECT 'pick_lists' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "pick_lists"
UNION ALL
SELECT 'platform_certifications' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "platform_certifications"
UNION ALL
SELECT 'platform_extensions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "platform_extensions"
UNION ALL
SELECT 'platform_plugins' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "platform_plugins"
UNION ALL
SELECT 'playback_events' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "playback_events"
UNION ALL
SELECT 'plugin_permissions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "plugin_permissions"
UNION ALL
SELECT 'plugins' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "plugins"
UNION ALL
SELECT 'popups' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "popups"
UNION ALL
SELECT 'privacy_requests' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "privacy_requests"
UNION ALL
SELECT 'procurement_dashboards' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "procurement_dashboards"
UNION ALL
SELECT 'procurement_plans' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "procurement_plans"
UNION ALL
SELECT 'procurement_requests' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "procurement_requests"
UNION ALL
SELECT 'product_360_capture_sessions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_360_capture_sessions"
UNION ALL
SELECT 'product_360_images' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_360_images"
UNION ALL
SELECT 'product_3d_models' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_3d_models"
UNION ALL
SELECT 'product_ai_assets' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_ai_assets"
UNION ALL
SELECT 'product_answers' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_answers"
UNION ALL
SELECT 'product_ar_assets' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_ar_assets"
UNION ALL
SELECT 'product_attribute_values' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_attribute_values"
UNION ALL
SELECT 'product_attributes' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_attributes"
UNION ALL
SELECT 'product_batches' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_batches"
UNION ALL
SELECT 'product_brand_categories' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_brand_categories"
UNION ALL
SELECT 'product_brands' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_brands"
UNION ALL
SELECT 'product_bundles' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_bundles"
UNION ALL
SELECT 'product_categories' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_categories"
UNION ALL
SELECT 'product_collection_map' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_collection_map"
UNION ALL
SELECT 'product_collections' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_collections"
UNION ALL
SELECT 'product_compare' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_compare"
UNION ALL
SELECT 'product_discount_rules' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_discount_rules"
UNION ALL
SELECT 'product_display_locations' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_display_locations"
UNION ALL
SELECT 'product_documents' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_documents"
UNION ALL
SELECT 'product_favorites' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_favorites"
UNION ALL
SELECT 'product_inventory' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_inventory"
UNION ALL
SELECT 'product_inventory_transactions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_inventory_transactions"
UNION ALL
SELECT 'product_likes' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_likes"
UNION ALL
SELECT 'product_price_history' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_price_history"
UNION ALL
SELECT 'product_pricing_rules' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_pricing_rules"
UNION ALL
SELECT 'product_questions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_questions"
UNION ALL
SELECT 'product_region_pricing' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_region_pricing"
UNION ALL
SELECT 'product_search_index' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_search_index"
UNION ALL
SELECT 'product_seo' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_seo"
UNION ALL
SELECT 'product_serial_numbers' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_serial_numbers"
UNION ALL
SELECT 'product_shipping_locations' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_shipping_locations"
UNION ALL
SELECT 'product_shipping_profiles' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_shipping_profiles"
UNION ALL
SELECT 'product_shipping_rules' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_shipping_rules"
UNION ALL
SELECT 'product_status_history' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_status_history"
UNION ALL
SELECT 'product_tag_map' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_tag_map"
UNION ALL
SELECT 'product_tags' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_tags"
UNION ALL
SELECT 'product_type_capabilities' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_type_capabilities"
UNION ALL
SELECT 'product_variation_options' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_variation_options"
UNION ALL
SELECT 'product_variations' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_variations"
UNION ALL
SELECT 'product_videos' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_videos"
UNION ALL
SELECT 'product_views' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_views"
UNION ALL
SELECT 'product_visual_index' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "product_visual_index"
UNION ALL
SELECT 'production_readiness_reviews' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "production_readiness_reviews"
UNION ALL
SELECT 'promotion_rules' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "promotion_rules"
UNION ALL
SELECT 'promotion_usages' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "promotion_usages"
UNION ALL
SELECT 'promotions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "promotions"
UNION ALL
SELECT 'prompt_versions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "prompt_versions"
UNION ALL
SELECT 'provider_accounts' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "provider_accounts"
UNION ALL
SELECT 'provider_health_metrics' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "provider_health_metrics"
UNION ALL
SELECT 'public_records' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "public_records"
UNION ALL
SELECT 'public_sector_dashboards' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "public_sector_dashboards"
UNION ALL
SELECT 'public_tenders' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "public_tenders"
UNION ALL
SELECT 'purchase_approvals' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "purchase_approvals"
UNION ALL
SELECT 'purchase_orders' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "purchase_orders"
UNION ALL
SELECT 'qa_items' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "qa_items"
UNION ALL
SELECT 'recommendation_feedback' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "recommendation_feedback"
UNION ALL
SELECT 'recommendation_sessions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "recommendation_sessions"
UNION ALL
SELECT 'reconciliation_cases' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "reconciliation_cases"
UNION ALL
SELECT 'recurring_rules' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "recurring_rules"
UNION ALL
SELECT 'reference_implementations' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "reference_implementations"
UNION ALL
SELECT 'refresh_tokens' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "refresh_tokens"
UNION ALL
SELECT 'refunds' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "refunds"
UNION ALL
SELECT 'regulatory_audit_trails' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "regulatory_audit_trails"
UNION ALL
SELECT 'regulatory_reports' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "regulatory_reports"
UNION ALL
SELECT 'release_managements' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "release_managements"
UNION ALL
SELECT 'reputation_scores' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "reputation_scores"
UNION ALL
SELECT 'restore_tests' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "restore_tests"
UNION ALL
SELECT 'retention_policies' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "retention_policies"
UNION ALL
SELECT 'return_inspections' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "return_inspections"
UNION ALL
SELECT 'return_items' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "return_items"
UNION ALL
SELECT 'return_requests' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "return_requests"
UNION ALL
SELECT 'revenue_aging_snapshots' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "revenue_aging_snapshots"
UNION ALL
SELECT 'revenue_collection_forecasts' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "revenue_collection_forecasts"
UNION ALL
SELECT 'revenue_executive_summaries' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "revenue_executive_summaries"
UNION ALL
SELECT 'revenue_guardian_activities' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "revenue_guardian_activities"
UNION ALL
SELECT 'revenue_guardian_configs' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "revenue_guardian_configs"
UNION ALL
SELECT 'revenue_leakage_alerts' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "revenue_leakage_alerts"
UNION ALL
SELECT 'revenue_recommendations' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "revenue_recommendations"
UNION ALL
SELECT 'revenue_recovery_cases' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "revenue_recovery_cases"
UNION ALL
SELECT 'revenue_risk_factors' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "revenue_risk_factors"
UNION ALL
SELECT 'reverse_logistics' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "reverse_logistics"
UNION ALL
SELECT 'review_helpful' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "review_helpful"
UNION ALL
SELECT 'reviews' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "reviews"
UNION ALL
SELECT 'risk_adaptive_auths' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "risk_adaptive_auths"
UNION ALL
SELECT 'risk_register' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "risk_register"
UNION ALL
SELECT 'risk_scores' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "risk_scores"
UNION ALL
SELECT 'risk_scorings' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "risk_scorings"
UNION ALL
SELECT 'root_cause_analyses' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "root_cause_analyses"
UNION ALL
SELECT 'rum_events' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "rum_events"
UNION ALL
SELECT 'runbooks' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "runbooks"
UNION ALL
SELECT 'sales_heatmaps' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "sales_heatmaps"
UNION ALL
SELECT 'saved_searches' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "saved_searches"
UNION ALL
SELECT 'scheduled_reports' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "scheduled_reports"
UNION ALL
SELECT 'secure_development_lifecycles' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "secure_development_lifecycles"
UNION ALL
SELECT 'security_agents' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "security_agents"
UNION ALL
SELECT 'security_events' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "security_events"
UNION ALL
SELECT 'security_reports' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "security_reports"
UNION ALL
SELECT 'self_service_analytics' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "self_service_analytics"
UNION ALL
SELECT 'semantic_embeddings' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "semantic_embeddings"
UNION ALL
SELECT 'semantic_search_index' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "semantic_search_index"
UNION ALL
SELECT 'service_dependencies' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "service_dependencies"
UNION ALL
SELECT 'service_intake_forms' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "service_intake_forms"
UNION ALL
SELECT 'service_meshes' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "service_meshes"
UNION ALL
SELECT 'service_milestones' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "service_milestones"
UNION ALL
SELECT 'service_products' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "service_products"
UNION ALL
SELECT 'session_managements' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "session_managements"
UNION ALL
SELECT 'settlement_audit_entries' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "settlement_audit_entries"
UNION ALL
SELECT 'settlement_batches' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "settlement_batches"
UNION ALL
SELECT 'settlement_funds_checks' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "settlement_funds_checks"
UNION ALL
SELECT 'shipment_status_history' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "shipment_status_history"
UNION ALL
SELECT 'shipments' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "shipments"
UNION ALL
SELECT 'shipping_labels' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "shipping_labels"
UNION ALL
SELECT 'shipping_zone_rates' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "shipping_zone_rates"
UNION ALL
SELECT 'show_love_payments' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "show_love_payments"
UNION ALL
SELECT 'simulation_runs' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "simulation_runs"
UNION ALL
SELECT 'simulation_scenarios' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "simulation_scenarios"
UNION ALL
SELECT 'skill_assessments' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "skill_assessments"
UNION ALL
SELECT 'slo_sli_slas' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "slo_sli_slas"
UNION ALL
SELECT 'soc_incident_cases' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "soc_incident_cases"
UNION ALL
SELECT 'sops' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "sops"
UNION ALL
SELECT 'sso_configs' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "sso_configs"
UNION ALL
SELECT 'staff_trainings' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "staff_trainings"
UNION ALL
SELECT 'stream_products' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "stream_products"
UNION ALL
SELECT 'stream_sessions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "stream_sessions"
UNION ALL
SELECT 'streaming_jobs' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "streaming_jobs"
UNION ALL
SELECT 'subscription_boxes' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "subscription_boxes"
UNION ALL
SELECT 'subscription_usage_records' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "subscription_usage_records"
UNION ALL
SELECT 'supplier_contracts' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "supplier_contracts"
UNION ALL
SELECT 'supplier_performances' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "supplier_performances"
UNION ALL
SELECT 'supplier_registrations' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "supplier_registrations"
UNION ALL
SELECT 'suppliers' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "suppliers"
UNION ALL
SELECT 'supply_forecasts' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "supply_forecasts"
UNION ALL
SELECT 'suspicious_activity_reports' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "suspicious_activity_reports"
UNION ALL
SELECT 'sustainability_metrics' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "sustainability_metrics"
UNION ALL
SELECT 'sustainable_packagings' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "sustainable_packagings"
UNION ALL
SELECT 'sync_conflicts' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "sync_conflicts"
UNION ALL
SELECT 'synthetic_checks' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "synthetic_checks"
UNION ALL
SELECT 'tax_ai_recommendations' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "tax_ai_recommendations"
UNION ALL
SELECT 'tax_audit_logs' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "tax_audit_logs"
UNION ALL
SELECT 'tax_credit_notes' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "tax_credit_notes"
UNION ALL
SELECT 'tax_exemptions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "tax_exemptions"
UNION ALL
SELECT 'tax_invoices' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "tax_invoices"
UNION ALL
SELECT 'tax_jurisdictions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "tax_jurisdictions"
UNION ALL
SELECT 'tax_reports' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "tax_reports"
UNION ALL
SELECT 'tax_rules' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "tax_rules"
UNION ALL
SELECT 'technology_radar' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "technology_radar"
UNION ALL
SELECT 'temporary_elevations' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "temporary_elevations"
UNION ALL
SELECT 'tenant_billings' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "tenant_billings"
UNION ALL
SELECT 'tenant_subscriptions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "tenant_subscriptions"
UNION ALL
SELECT 'tenant_usages' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "tenant_usages"
UNION ALL
SELECT 'tenders' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "tenders"
UNION ALL
SELECT 'theme_assets' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "theme_assets"
UNION ALL
SELECT 'theme_packages' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "theme_packages"
UNION ALL
SELECT 'theme_templates' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "theme_templates"
UNION ALL
SELECT 'themes' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "themes"
UNION ALL
SELECT 'threat_feeds' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "threat_feeds"
UNION ALL
SELECT 'threat_models' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "threat_models"
UNION ALL
SELECT 'ticket_purchases' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "ticket_purchases"
UNION ALL
SELECT 'trace_entries' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "trace_entries"
UNION ALL
SELECT 'training_metadata' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "training_metadata"
UNION ALL
SELECT 'transcode_jobs' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "transcode_jobs"
UNION ALL
SELECT 'translation_jobs' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "translation_jobs"
UNION ALL
SELECT 'translation_memories' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "translation_memories"
UNION ALL
SELECT 'trust_adjustments' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "trust_adjustments"
UNION ALL
SELECT 'trust_audit_logs' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "trust_audit_logs"
UNION ALL
SELECT 'trust_chains' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "trust_chains"
UNION ALL
SELECT 'trust_factors' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "trust_factors"
UNION ALL
SELECT 'trust_scores' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "trust_scores"
UNION ALL
SELECT 'tutorials' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "tutorials"
UNION ALL
SELECT 'twin_replays' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "twin_replays"
UNION ALL
SELECT 'user_badges' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "user_badges"
UNION ALL
SELECT 'vendor_academies' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "vendor_academies"
UNION ALL
SELECT 'vendor_commerce_configs' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "vendor_commerce_configs"
UNION ALL
SELECT 'vendor_default_locations' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "vendor_default_locations"
UNION ALL
SELECT 'vendor_follows' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "vendor_follows"
UNION ALL
SELECT 'vendor_health_scores' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "vendor_health_scores"
UNION ALL
SELECT 'vendor_learning_progress' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "vendor_learning_progress"
UNION ALL
SELECT 'vendor_performances' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "vendor_performances"
UNION ALL
SELECT 'vendor_scorecards' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "vendor_scorecards"
UNION ALL
SELECT 'vendor_settlement_accounts' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "vendor_settlement_accounts"
UNION ALL
SELECT 'vendor_settlement_rules' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "vendor_settlement_rules"
UNION ALL
SELECT 'vendor_settlements' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "vendor_settlements"
UNION ALL
SELECT 'vendor_slas' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "vendor_slas"
UNION ALL
SELECT 'vendor_store_settings' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "vendor_store_settings"
UNION ALL
SELECT 'verifiable_credentials' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "verifiable_credentials"
UNION ALL
SELECT 'verification_attempts' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "verification_attempts"
UNION ALL
SELECT 'verification_documents' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "verification_documents"
UNION ALL
SELECT 'verification_providers' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "verification_providers"
UNION ALL
SELECT 'video_calls' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "video_calls"
UNION ALL
SELECT 'voice_calls' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "voice_calls"
UNION ALL
SELECT 'warehouse_bins' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "warehouse_bins"
UNION ALL
SELECT 'warehouse_items' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "warehouse_items"
UNION ALL
SELECT 'warehouse_staff' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "warehouse_staff"
UNION ALL
SELECT 'warehouse_transfers' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "warehouse_transfers"
UNION ALL
SELECT 'warehouses' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "warehouses"
UNION ALL
SELECT 'webhook_endpoints' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "webhook_endpoints"
UNION ALL
SELECT 'webhook_gateways' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "webhook_gateways"
UNION ALL
SELECT 'whiteboards' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "whiteboards"
UNION ALL
SELECT 'wishlist_items' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "wishlist_items"
UNION ALL
SELECT 'workspace_members' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "workspace_members"
UNION ALL
SELECT 'workspaces' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "workspaces"
ORDER BY tbl;

-- 2) Suggested backfill probes (read-only). For each table the FK
--    chain to an attributed parent is derived from the live schema:
--    ai_audit_logs → "ai_audit_logs"."model_id" → "ai_models".tenant_id
--    ai_copilot_messages → "ai_copilot_messages"."session_id" → "ai_copilot_sessions".tenant_id
--    ai_model_versions → "ai_model_versions"."model_id" → "ai_models".tenant_id
--    ai_prompts → "ai_prompts"."model_id" → "ai_models".tenant_id
--    animal_fulfillments → "animal_fulfillments"."order_id" → "orders".tenant_id
--    animal_products → "animal_products"."product_id" → "products".tenant_id
--    announcement_audit_logs → "announcement_audit_logs"."announcement_id" → "announcements".tenant_id
--    announcement_clicks → "announcement_clicks"."announcement_id" → "announcements".tenant_id
--    announcement_dismissals → "announcement_dismissals"."announcement_id" → "announcements".tenant_id
--    announcement_impressions → "announcement_impressions"."announcement_id" → "announcements".tenant_id
--    announcement_notifications → "announcement_notifications"."announcement_id" → "announcements".tenant_id
--    api_lifecycles → "api_lifecycles"."api_id" → "api_gateways".tenant_id
--    api_marketplaces → "api_marketplaces"."api_id" → "api_gateways".tenant_id
--    api_monetizations → "api_monetizations"."api_id" → "api_gateways".tenant_id
--    app_installations → "app_installations"."app_id" → "app_store_apps".tenant_id
--    app_permissions → "app_permissions"."app_id" → "app_store_apps".tenant_id
--    app_reviews → "app_reviews"."app_id" → "app_store_apps".tenant_id
--    app_store_versions → "app_store_versions"."app_id" → "app_store_apps".tenant_id
--    appointments → "appointments"."product_id" → "products".tenant_id
--    assessment_results → "assessment_results"."assessment_id" → "assessments".tenant_id
--    assessments → "assessments"."program_id" → "certification_programs".tenant_id
--    banner_ads → "banner_ads"."vendor_id" → "users".tenant_id
--    bid_evaluations → "bid_evaluations"."bid_id" → "bids".tenant_id
--    bids → "bids"."tender_id" → "tenders".tenant_id
--    blog_posts → "blog_posts"."author_id" → "users".tenant_id; "blog_posts"."category_id" → "blog_categories".tenant_id
--    booking_products → "booking_products"."product_id" → "products".tenant_id
--    bundle_items → "bundle_items"."bundle_id" → "product_bundles".tenant_id; "bundle_items"."product_id" → "products".tenant_id
--    business_rule_executions → "business_rule_executions"."rule_id" → "business_rules".tenant_id
--    business_rule_versions → "business_rule_versions"."rule_id" → "business_rules".tenant_id
--    campaigns → "campaigns"."promotion_id" → "promotions".tenant_id
--    cart_sessions → "cart_sessions"."user_id" → "users".tenant_id
--    certificates → "certificates"."program_id" → "certification_programs".tenant_id
--    channel_inventory_syncs → "channel_inventory_syncs"."channel_id" → "omnichannel_channels".tenant_id
--    channel_orders → "channel_orders"."channel_id" → "omnichannel_channels".tenant_id
--    community_events → "community_events"."group_id" → "community_groups".tenant_id
--    community_members → "community_members"."product_id" → "products".tenant_id
--    community_posts → "community_posts"."product_id" → "products".tenant_id
--    community_products → "community_products"."product_id" → "products".tenant_id
--    community_webinars → "community_webinars"."event_id" → "community_events".tenant_id
--    coupon_usages → "coupon_usages"."coupon_id" → "coupons".tenant_id; "coupon_usages"."user_id" → "users".tenant_id
--    course_chapters → "course_chapters"."product_id" → "products".tenant_id
--    course_lessons → "course_lessons"."product_id" → "products".tenant_id; "course_lessons"."chapter_id" → "course_chapters".tenant_id
--    course_products → "course_products"."product_id" → "products".tenant_id
--    creator_onboarding → "creator_onboarding"."vendor_id" → "users".tenant_id
--    data_requests → "data_requests"."user_id" → "users".tenant_id
--    delivery_routes → "delivery_routes"."fleet_id" → "fleets".tenant_id
--    digital_access → "digital_access"."user_id" → "users".tenant_id; "digital_access"."digital_product_id" → "digital_products".tenant_id
--    digital_course_progress → "digital_course_progress"."user_id" → "users".tenant_id; "digital_course_progress"."digital_product_id" → "digital_products".tenant_id
--    digital_products → "digital_products"."product_id" → "products".tenant_id
--    dishes → "dishes"."product_id" → "products".tenant_id; "dishes"."menu_category_id" → "menu_categories".tenant_id
--    disputes → "disputes"."order_id" → "orders".tenant_id; "disputes"."opened_by" → "users".tenant_id; "disputes"."resolved_by" → "users".tenant_id
--    document_access_logs → "document_access_logs"."document_id" → "managed_documents".tenant_id
--    document_ai_classifications → "document_ai_classifications"."document_id" → "managed_documents".tenant_id
--    document_approvals → "document_approvals"."document_id" → "managed_documents".tenant_id
--    document_ocrs → "document_ocrs"."document_id" → "managed_documents".tenant_id
--    document_retentions → "document_retentions"."document_id" → "managed_documents".tenant_id
--    document_sharings → "document_sharings"."document_id" → "managed_documents".tenant_id
--    document_versions → "document_versions"."document_id" → "managed_documents".tenant_id
--    drivers → "drivers"."fleet_id" → "fleets".tenant_id
--    erp_conflicts → "erp_conflicts"."integration_id" → "erp_integrations".tenant_id
--    erp_mapping_rules → "erp_mapping_rules"."integration_id" → "erp_integrations".tenant_id
--    erp_sync_logs → "erp_sync_logs"."integration_id" → "erp_integrations".tenant_id
--    escrow_events → "escrow_events"."escrow_id" → "escrow_ledger".tenant_id
--    event_tickets → "event_tickets"."event_id" → "events".tenant_id
--    event_waitlists → "event_waitlists"."event_id" → "events".tenant_id; "event_waitlists"."user_id" → "users".tenant_id
--    events → "events"."vendor_id" → "users".tenant_id
--    explainability_reports → "explainability_reports"."model_id" → "ai_models".tenant_id
--    featured_placements → "featured_placements"."product_id" → "products".tenant_id
--    flash_sales → "flash_sales"."product_id" → "products".tenant_id
--    food_menus → "food_menus"."vendor_id" → "users".tenant_id
--    form_submissions → "form_submissions"."form_id" → "dynamic_forms".tenant_id
--    forum_posts → "forum_posts"."topic_id" → "forum_topics".tenant_id; "forum_posts"."author_id" → "users".tenant_id
--    forum_topics → "forum_topics"."category_id" → "forum_categories".tenant_id; "forum_topics"."author_id" → "users".tenant_id
--    fraud_alerts → "fraud_alerts"."target_user_id" → "users".tenant_id; "fraud_alerts"."flagged_by" → "users".tenant_id
--    homepages → "homepages"."created_by" → "users".tenant_id; "homepages"."activated_by" → "users".tenant_id
--    human_reviews → "human_reviews"."model_id" → "ai_models".tenant_id
--    installment_plans → "installment_plans"."product_id" → "products".tenant_id
--    installment_schedules → "installment_schedules"."plan_id" → "installment_plans".tenant_id
--    kitchen_orders → "kitchen_orders"."order_id" → "orders".tenant_id; "kitchen_orders"."vendor_id" → "users".tenant_id; "kitchen_orders"."customer_id" → "users".tenant_id
--    learning_progresses → "learning_progresses"."program_id" → "certification_programs".tenant_id
--    legal_acceptances → "legal_acceptances"."user_id" → "users".tenant_id; "legal_acceptances"."document_id" → "legal_documents".tenant_id
--    license_keys → "license_keys"."digital_product_id" → "digital_products".tenant_id; "license_keys"."assigned_to_user_id" → "users".tenant_id
--    live_stream_products → "live_stream_products"."stream_id" → "live_streams".tenant_id; "live_stream_products"."product_id" → "products".tenant_id
--    live_streams → "live_streams"."vendor_id" → "users".tenant_id
--    login_activity → "login_activity"."user_id" → "users".tenant_id
--    loyalty_accounts → "loyalty_accounts"."user_id" → "users".tenant_id
--    loyalty_transactions → "loyalty_transactions"."user_id" → "loyalty_accounts".tenant_id
--    marketplace_regions → "marketplace_regions"."marketplace_id" → "marketplaces".tenant_id
--    marketplace_settings → "marketplace_settings"."marketplace_id" → "marketplaces".tenant_id
--    membership_products → "membership_products"."product_id" → "products".tenant_id
--    menu_categories → "menu_categories"."menu_id" → "food_menus".tenant_id
--    model_cost_tracking → "model_cost_tracking"."model_id" → "ai_models".tenant_id
--    model_deployments → "model_deployments"."model_id" → "ai_models".tenant_id
--    model_drifts → "model_drifts"."model_id" → "ai_models".tenant_id
--    model_guardrail_logs → "model_guardrail_logs"."model_id" → "ai_models".tenant_id
--    nigerian_service_logs → "nigerian_service_logs"."order_id" → "nigerian_service_orders".tenant_id
--    nigerian_service_orders → "nigerian_service_orders"."user_id" → "users".tenant_id
--    notification_preferences → "notification_preferences"."user_id" → "users".tenant_id
--    notification_retry_logs → "notification_retry_logs"."delivery_id" → "notification_deliveries".tenant_id
--    order_status_history → "order_status_history"."order_id" → "orders".tenant_id
--    page_blocks → "page_blocks"."page_id" → "pages".tenant_id
--    pages → "pages"."created_by" → "users".tenant_id
--    password_reset_tokens → "password_reset_tokens"."user_id" → "users".tenant_id
--    pick_lists → "pick_lists"."warehouse_id" → "warehouses".tenant_id
--    playback_events → "playback_events"."product_id" → "products".tenant_id
--    plugin_permissions → "plugin_permissions"."plugin_id" → "platform_plugins".tenant_id
--    product_360_capture_sessions → "product_360_capture_sessions"."product_id" → "products".tenant_id
--    product_360_images → "product_360_images"."product_id" → "products".tenant_id
--    product_3d_models → "product_3d_models"."product_id" → "products".tenant_id
--    product_ai_assets → "product_ai_assets"."product_id" → "products".tenant_id
--    product_answers → "product_answers"."question_id" → "product_questions".tenant_id
--    product_ar_assets → "product_ar_assets"."product_id" → "products".tenant_id
--    product_attributes → "product_attributes"."product_id" → "products".tenant_id
--    product_batches → "product_batches"."product_id" → "products".tenant_id
--    product_brand_categories → "product_brand_categories"."brand_id" → "product_brands".tenant_id
--    product_bundles → "product_bundles"."vendor_id" → "users".tenant_id
--    product_categories → "product_categories"."parent_id" → "product_categories".tenant_id
--    product_collection_map → "product_collection_map"."collection_id" → "product_collections".tenant_id; "product_collection_map"."product_id" → "products".tenant_id
--    product_compare → "product_compare"."product_id" → "products".tenant_id
--    product_discount_rules → "product_discount_rules"."product_id" → "products".tenant_id
--    product_display_locations → "product_display_locations"."product_id" → "products".tenant_id
--    product_documents → "product_documents"."product_id" → "products".tenant_id
--    product_favorites → "product_favorites"."product_id" → "products".tenant_id
--    product_inventory → "product_inventory"."product_id" → "products".tenant_id
--    product_inventory_transactions → "product_inventory_transactions"."product_id" → "products".tenant_id
--    product_likes → "product_likes"."user_id" → "users".tenant_id; "product_likes"."product_id" → "products".tenant_id
--    product_price_history → "product_price_history"."product_id" → "products".tenant_id
--    product_pricing_rules → "product_pricing_rules"."product_id" → "products".tenant_id
--    product_questions → "product_questions"."product_id" → "products".tenant_id
--    product_region_pricing → "product_region_pricing"."product_id" → "products".tenant_id
--    product_search_index → "product_search_index"."product_id" → "products".tenant_id
--    product_seo → "product_seo"."product_id" → "products".tenant_id
--    product_serial_numbers → "product_serial_numbers"."product_id" → "products".tenant_id; "product_serial_numbers"."batch_id" → "product_batches".tenant_id
--    product_shipping_locations → "product_shipping_locations"."product_id" → "products".tenant_id
--    product_shipping_profiles → "product_shipping_profiles"."product_id" → "products".tenant_id
--    product_shipping_rules → "product_shipping_rules"."product_id" → "products".tenant_id
--    product_status_history → "product_status_history"."product_id" → "products".tenant_id
--    product_tag_map → "product_tag_map"."product_id" → "products".tenant_id; "product_tag_map"."tag_id" → "product_tags".tenant_id
--    product_variation_options → "product_variation_options"."variation_id" → "product_variations".tenant_id
--    product_variations → "product_variations"."product_id" → "products".tenant_id
--    product_videos → "product_videos"."product_id" → "products".tenant_id
--    product_views → "product_views"."product_id" → "products".tenant_id; "product_views"."user_id" → "users".tenant_id
--    product_visual_index → "product_visual_index"."product_id" → "products".tenant_id
--    promotion_rules → "promotion_rules"."promotion_id" → "promotions".tenant_id
--    promotion_usages → "promotion_usages"."promotion_id" → "promotions".tenant_id; "promotion_usages"."order_id" → "orders".tenant_id
--    prompt_versions → "prompt_versions"."prompt_id" → "ai_prompts".tenant_id
--    purchase_orders → "purchase_orders"."account_id" → "b2b_accounts".tenant_id
--    recommendation_feedback → "recommendation_feedback"."user_id" → "users".tenant_id; "recommendation_feedback"."product_id" → "products".tenant_id
--    refresh_tokens → "refresh_tokens"."user_id" → "users".tenant_id
--    refunds → "refunds"."order_id" → "orders".tenant_id; "refunds"."processed_by" → "users".tenant_id
--    restore_tests → "restore_tests"."backup_id" → "backup_records".tenant_id
--    return_inspections → "return_inspections"."return_id" → "return_requests".tenant_id
--    return_items → "return_items"."return_id" → "return_requests".tenant_id
--    review_helpful → "review_helpful"."review_id" → "reviews".tenant_id; "review_helpful"."user_id" → "users".tenant_id
--    reviews → "reviews"."product_id" → "products".tenant_id; "reviews"."user_id" → "users".tenant_id
--    service_intake_forms → "service_intake_forms"."product_id" → "products".tenant_id
--    service_milestones → "service_milestones"."product_id" → "products".tenant_id
--    service_products → "service_products"."product_id" → "products".tenant_id
--    shipment_status_history → "shipment_status_history"."shipment_id" → "shipments".tenant_id
--    shipments → "shipments"."order_id" → "orders".tenant_id; "shipments"."delivery_user_id" → "users".tenant_id; "shipments"."fulfilment_group_id" → "fulfilment_groups".tenant_id; "shipments"."provider_id" → "delivery_providers".tenant_id; "shipments"."pickup_location_id" → "pickup_locations".tenant_id
--    shipping_zone_rates → "shipping_zone_rates"."product_id" → "products".tenant_id
--    show_love_payments → "show_love_payments"."from_user_id" → "users".tenant_id; "show_love_payments"."to_user_id" → "users".tenant_id
--    stream_products → "stream_products"."product_id" → "products".tenant_id
--    stream_sessions → "stream_sessions"."product_id" → "products".tenant_id
--    supplier_contracts → "supplier_contracts"."supplier_id" → "suppliers".tenant_id
--    tax_credit_notes → "tax_credit_notes"."invoice_id" → "tax_invoices".tenant_id
--    theme_assets → "theme_assets"."package_id" → "theme_packages".tenant_id
--    theme_packages → "theme_packages"."theme_id" → "themes".tenant_id
--    theme_templates → "theme_templates"."package_id" → "theme_packages".tenant_id
--    ticket_purchases → "ticket_purchases"."event_id" → "events".tenant_id; "ticket_purchases"."ticket_id" → "event_tickets".tenant_id; "ticket_purchases"."user_id" → "users".tenant_id
--    user_badges → "user_badges"."badge_id" → "badges".tenant_id
--    vendor_default_locations → "vendor_default_locations"."vendor_id" → "users".tenant_id
--    vendor_follows → "vendor_follows"."user_id" → "users".tenant_id
--    vendor_scorecards → "vendor_scorecards"."supplier_id" → "suppliers".tenant_id
--    vendor_store_settings → "vendor_store_settings"."vendor_id" → "users".tenant_id
--    warehouse_items → "warehouse_items"."warehouse_id" → "warehouses".tenant_id
--    wishlist_items → "wishlist_items"."user_id" → "users".tenant_id; "wishlist_items"."product_id" → "products".tenant_id; "wishlist_items"."list_id" → "wishlists".tenant_id
--
-- 3) Execute per-bucket backfill only after the product owner signs
--    the classification report (PRODUCTION_READINESS.md §4).
