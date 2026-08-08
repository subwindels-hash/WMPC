# Session 16 — Enterprise Platform Services (Steps 144–153, Part XI v3.3) — Folder/File Structure Plan

**Global Rule Compliance:** Complete folder/file structure for Session 16 before code, with location + rationale per file. Session 16 is 10 steps (144-153) — batched: Batch 1 (this turn) core tables + services for all 10 modules with pure helpers + minimal APIs; Batch 2 will deepen UI + integration.

## 1. Backend — Prisma Schema (`backend/prisma/schema.prisma`) — additive expansion from 244 → ~300 models

Existing Session 16 models already in schema (from earlier placeholder):
- Step 150: `AiModel`, `AiPrompt`
- Step 151: `ManagedDocument`
- Step 146: `SsoConfig`
- Step 145: `CustomerSegment`

**New models to add in Session 16 Batch 1:**

- **Step 144 — ERP Integration Hub:**
  - `ErpIntegration` (id, name, type: sap/oracle/netsuite/dynamics/custom, connection_type: REST/SOAP/GraphQL, config JSON { endpoint, auth, timeout }, status ACTIVE/INACTIVE/ERROR, last_sync_at, created_at)
  - `ErpSyncLog` (integration_id, entity_type: po/inventory/warehouse/financial/hr/supplier/manufacturing, entity_id, direction: inbound/outbound, status SUCCESS/FAILED/RETRYING, payload JSON, error, retries, created_at)
  - `ErpMappingRule` (integration_id, source_field, target_field, transformation JSON { type, formula }, validation JSON, created_at)
  - `ErpConflict` (integration_id, entity_type, entity_id, local_data JSON, remote_data JSON, resolution_strategy: local_wins/remote_wins/manual, resolved_by, resolved_at, status PENDING/RESOLVED)
  - Reuses `Warehouse`, `B2BAccount`, `PurchaseOrder`, `Supplier`, `ProcurementRequest`, `TaxRule`

- **Step 145 — CRM & Customer 360 Platform (enhanced):**
  - `Customer360Profile` (user_id unique, purchase_history JSON [{order_id,total,date}], browsing_history JSON [{product_id,viewed_at}], wishlist JSON, cart JSON, communication_timeline JSON [{type,date,channel,summary}], support_tickets_count, refunds_returns_count, loyalty_points, rewards JSON, ltv Decimal, churn_risk Int 0-100, churn_level LOW/MED/HIGH, segments String[] ids, campaign_history JSON, preferred_channels String[], ai_customer_score Int 0-100)
  - `CustomerInteraction` (user_id, interaction_type: purchase/view/cart/wishlist/support/refund/loyalty, entity_type, entity_id, metadata JSON, created_at)
  - `SupportTicket` (user_id, subject, description, status OPEN/IN_PROGRESS/RESOLVED/CLOSED, priority LOW/MED/HIGH/CRITICAL, assigned_to, created_at, resolved_at)
  - `CustomerChurnPrediction` (user_id, churn_risk, churn_level, factors JSON {daysSinceLastOrder, avgDaysBetween, ltv, satisfaction}, predicted_churn_date)
  - Reuses `CustomerSegment`, `AnalyticsEvent`, `Campaign`, `LoyaltyAccount`, `Dispute`, `Refund`, `Review`, `WishlistItem`, `CartSession`, `NotificationPreference`

- **Step 146 — Enterprise IAM (ABAC/PBAC/SSO/OIDC/MFA/Device Trust/Session/Risk-Adaptive):**
  - `AbacPolicy` (id, name, description, resource, action, conditions JSON { attributes: { user, resource, environment, time } }, effect ALLOW/DENY, is_active, created_at)
  - `PbacPolicy` (id, name, permissions JSON [{resource,action}], conditions JSON, is_active)
  - `DeviceTrust` (user_id, fingerprint, device_name, trust_level LOW/MED/HIGH/TRUSTED, last_seen, is_trusted, created_at, unique user+fingerprint)
  - `TemporaryElevation` (id, user_id, requested_role, reason, status PENDING/APPROVED/REJECTED/EXPIRED, requested_by, approved_by, expires_at, created_at)
  - `IdentityFederation` (id, provider: google/microsoft/okta/auth0/custom, user_id, external_id, email, created_at, unique provider+external_id)
  - `MfaPolicy` (id, name, required_for_roles String[], methods SMS/TOTP/EMAIL/PUSH, is_enforced, created_at)
  - `SessionManagement` (id, user_id, session_id unique, device_fingerprint, ip, location JSON, is_active, last_active, expires_at, risk_score, created_at)
  - `RiskAdaptiveAuth` (id, user_id, risk_factors JSON { new_device, new_location, velocity, failed_attempts }, risk_score, action: ALLOW/REQUIRE_MFA/BLOCK, created_at)
  - Reuses `Role`, `Permission`, `SsoConfig`, `DeviceFingerprint`, `LoginActivity`, `RefreshToken`, `ApiKey`, `OAuthApp`

- **Step 147 — Data Governance & Privacy:**
  - `DataCatalog` (id, name, type: table/column/file/api, location, owner, classification: public/internal/confidential/restricted, pii_fields String[], created_at)
  - `DataClassification` (id, data_catalog_id, field_name, classification, pii_type: email/phone/address/financial/health etc., confidence, created_at)
  - `DataLineage` (id, source_id, source_type, target_id, target_type, transformation JSON, created_at)
  - `RetentionPolicy` (id, entity_type, retention_days, action: archive/delete/anonymize, is_active, created_at)
  - `DataResidency` (id, entity_type, region, country_code, is_allowed, created_at)
  - `DataMaskingRule` (id, field_name, masking_type: full/partial/hash, pattern, is_active)
  - `DataAnonymizationLog` (id, entity_type, entity_id, original_hash, anonymized_at, created_at)
  - `DataQualityReport` (id, entity_type, metric: completeness/accuracy/consistency/timeliness, score 0-100, issues JSON, generated_at)
  - `ComplianceReport` (id, regulation: GDPR/CCPA/LGPD/HIPAA/PSD2, status COMPLIANT/NON_COMPLIANT/PENDING, findings JSON, generated_at, created_by)
  - Reuses `LegalDocument`, `LegalAcceptance`, `DataRequest` (GDPR right to access/delete/portable), `Consent` via `consent_records`? Existing `consent_records` not yet — add `ConsentRecord` if needed, but we have DataRequest

- **Step 148 — Backup & Disaster Recovery:**
  - `BackupRecord` (id, type: full/incremental/snapshot, entity_type: database/files/warehouse/config, location, size_bytes, encryption: AES-256/GCM, checksum, status SUCCESS/FAILED/VERIFYING, verified_at, created_at, expires_at, rpo_target, rto_target)
  - `RestoreTest` (id, backup_id, status SUCCESS/FAILED, duration_ms, verified, created_at)
  - `DrDrill` (id, type: failover/failback/recovery, status PLANNED/RUNNING/COMPLETED/FAILED, started_at, completed_at, report JSON, created_by)
  - `FailoverEvent` (id, from_region, to_region, reason, status INITIATED/IN_PROGRESS/COMPLETED/FAILED, initiated_by, created_at, completed_at)
  - `DisasterRecoveryPlan` (id, name, description, rpo_minutes, rto_minutes, steps JSON, is_active, last_tested_at)
  - `HaStatus` (id, service_name, region, status HEALTHY/DEGRADED/DOWN, latency_ms, uptime_pct, last_check_at)
  - Reuses `OperationalAlert`, `SecretEntry` for backup encryption keys

- **Step 149 — Observability & Monitoring Platform:**
  - `LogEntry` (id, service, level INFO/WARN/ERROR/DEBUG, message, metadata JSON, trace_id, span_id, timestamp)
  - `MetricEntry` (id, service, metric_name: cpu/memory/latency/throughput/error_rate/api_latency/db_latency/queue_depth, value, labels JSON, timestamp)
  - `TraceEntry` (id, trace_id, span_id, parent_span_id, service, operation, duration_ms, status OK/ERROR, tags JSON, started_at)
  - `ServiceDependency` (id, from_service, to_service, call_count, avg_latency, error_rate, last_seen)
  - `HealthCheck` (id, service, endpoint, status UP/DOWN/DEGRADED, latency_ms, last_check_at, details JSON)
  - `PerformanceMetric` (id, endpoint, p50, p95, p99, avg, rps, error_rate, timestamp)
  - `ErrorLog` (id, service, error_type, message, stack, count, first_seen, last_seen, status OPEN/RESOLVED)
  - `RumEvent` (id, session_id, event_type: page_view/click/error/performance, url, data JSON, timestamp)
  - `SyntheticCheck` (id, name, type: ping/http/api, target, status UP/DOWN, latency_ms, last_run_at)
  - `AnomalyDetection` (id, metric_name, expected_value, actual_value, deviation_pct, severity LOW/MED/HIGH/CRITICAL, detected_at, status OPEN/ACKNOWLEDGED/RESOLVED)
  - `IncidentCorrelation` (id, incident_ids Int[], correlation_score, root_cause, suggested_remediation, created_at)
  - Reuses `OperationalAlert`, `ArchitectureDecision`

- **Step 150 — AI Model Management (MLOps) enhanced:**
  - Existing `AiModel` (name/model_type provider/version/status DRAFT/EVALUATING/DEPLOYED/RETIRED/config/eval_metrics/guardrails)
  - Existing `AiPrompt` (model_id/name/template/variables/version/is_active)
  - `AiModelVersion` (model_id, version, config JSON, training_metadata JSON { dataset, epochs, accuracy, loss }, eval_metrics JSON, changelog, created_by, created_at)
  - `TrainingMetadata` (model_id, dataset_name, dataset_size, epochs, accuracy, loss, hyperparameters JSON, created_at)
  - `ModelDeployment` (model_id, environment: dev/staging/prod, version, status DEPLOYING/DEPLOYED/FAILED/ROLLED_BACK, deployed_at, rollback_version)
  - `ModelDrift` (model_id, drift_type: data/concept, drift_score, threshold, detected_at, status OPEN/ACKNOWLEDGED/RESOLVED)
  - `ModelGuardrailLog` (model_id, guardrail_type: max_output/content_filter/pii_filter, input, output, blocked, reason, created_at)
  - `HumanReview` (model_id, prompt_id, input, output, reviewer_id, decision APPROVED/REJECTED/NEEDS_EDIT, feedback, created_at)
  - `ModelCostTracking` (model_id, tokens_used, cost, date)
  - `AiAuditLog` (model_id, action: prompt_version/model_deploy/eval/guardrail_block/human_review, actor, metadata, timestamp)
  - `ExplainabilityReport` (model_id, input, output, explanation JSON { feature_importance, reasoning }, created_at)
  - `PromptVersion` (prompt_id, version, template, variables, changelog, created_by, created_at)
  - Reuses `AiModel`, `AiPrompt`, `AiAgent`, `AiAgentTask`

- **Step 151 — Document & Digital Asset Management enhanced:**
  - Existing `ManagedDocument` (name/doc_type file_url/file_size/mime_type/version/tags/metadata/access_level public/internal/confidential/restricted/uploaded_by)
  - `DocumentVersion` (document_id, version, file_url, changes JSON, uploaded_by, created_at)
  - `DocumentOcr` (document_id, ocr_text, confidence, created_at)
  - `DocumentAiClassification` (document_id, classification: contract/invoice/kyc/policy/report/manual, confidence, extracted_fields JSON)
  - `DocumentAccessLog` (document_id, user_id, action: view/download/share/edit, created_at)
  - `DocumentApproval` (document_id, approver_id, status PENDING/APPROVED/REJECTED, comments, created_at)
  - `DocumentRetention` (document_id, retain_until, action: archive/delete, is_active)
  - `DocumentSharing` (document_id, shared_with_user_id, shared_by, permission: view/edit, expires_at, created_at)
  - `DigitalAsset` (id, name, type: image/video/audio/doc, url, tags String[], metadata JSON, access_level)
  - Reuses `ManagedDocument`, `LegalDocument`, `Contract`, `Certificate`

- **Step 152 — Unified Notification Center (enhanced, Global Communication Hub v4.7 merge):**
  - Existing `Notification` (user_id/type/channel IN_APP/EMAIL/SMS/title/body/data/read_at) + `NotificationPreference` (user_id/channel/in_app/email/sms_enabled)
  - `NotificationInbox` (user_id, notification_id, is_read, read_at, priority LOW/MED/HIGH/URGENT, created_at)
  - `NotificationDelivery` (notification_id, channel, status PENDING/SENT/DELIVERED/FAILED, attempts, last_attempt_at, delivered_at)
  - `NotificationRetryLog` (delivery_id, attempt, error, created_at)
  - `NotificationTemplate` (name, channel, subject, body, variables String[], is_active) — complements `EmailTemplate`
  - `NotificationPreferenceEnhanced` (user_id, channel, enabled, quiet_hours JSON { start, end }, priority_threshold, created_at, unique user+channel)
  - `NotificationScheduling` (notification_id, scheduled_at, status PENDING/SENT/CANCELLED)
  - `NotificationAiOptimization` (notification_id, optimal_time, channel, open_rate_predicted, created_at)
  - `CommunicationTimeline` (entity_type: Customer/Vendor/Order/Ticket/Case/Workflow, entity_id, timeline JSON [{ channel, sender, receiver, message, timestamp, status }] — reuses CRM communication_timeline field per v4.7 spec, not new timeline model but explicit table for queryability)
  - Reuses `Notification`, `NotificationPreference`, `Conversation`, `ChatMessage`, `AiCopilotMessage`, `CalendarEvent`, `Workflow`, `Order`, `Dispute`, `ReturnRequest` as owning entities

- **Step 153 — Feature Management, Accessibility & Sustainability:**
  - Existing `FeatureFlag` (key/label/description/enabled/rollout_percentage/ab_variants/updated_by)
  - `FeatureRollout` (flag_id, strategy: canary/blue_green/percentage/tenant_specific, config JSON { percentage, tenants, regions }, status DRAFT/RUNNING/COMPLETED/ROLLED_BACK, created_at)
  - `KillSwitch` (flag_id, reason, triggered_by, triggered_at, is_active)
  - `AccessibilityAudit` (id, url, wcag_version: 2.2, level: A/AA/AAA, status PASS/FAIL, issues JSON [{ rule, impact, description }], score 0-100, generated_at)
  - `SustainabilityMetric` (id, metric_type: carbon_footprint/energy_consumption/packaging/green_shipping/esg, value, unit, period, region, created_at)
  - `CarbonFootprint` (id, scope: scope1/scope2/scope3, source: infra/shipping/packaging, co2e_kg, period, created_at)
  - `EsgReport` (id, period, environmental_score, social_score, governance_score, overall_score, data JSON, generated_at)
  - `SustainablePackaging` (id, order_id, material, is_recyclable, carbon_saved_kg, created_at)
  - Reuses `FeatureFlag`, `AbTest`, `Theme`, `Experiment`

## 2. Backend — Services (flat per convention)

- `erpIntegration.service.ts` (144) — `validateErpConfig`, `mapFields`, `resolveConflict`, `retryWithBackoff`, `buildErpPayload`, `parseErpResponse`. Reuses warehouse/inventory/financial/supplier sync.
- `customer360.service.ts` (145) — `buildCustomerTimeline`, `calculateLTV`, `calculateChurnRisk` (reuse `predictChurn`), `autoSegment` (RFM), `suggestCampaign`, `identifyUpsell`, `aiCustomerScore`. Reuses CustomerSegment, AnalyticsEvent, Campaign, Loyalty, Dispute, Refund, Review, Wishlist, Cart.
- `enterpriseIam.service.ts` (146, enhance existing) — `evaluateAbac` (attributes user/resource/environment/time), `evaluatePbac`, `checkDeviceTrust`, `requestElevation`, `federateIdentity`, `enforceMfa`, `manageSession`, `riskAdaptiveAuth` (new_device/new_location/velocity/failed_attempts → risk_score → ALLOW/REQUIRE_MFA/BLOCK). Reuses Role/Permission/SsoConfig/DeviceFingerprint/LoginActivity/RefreshToken/ApiKey/OAuthApp.
- `dataGovernance.service.ts` (147) — `classifyData`, `trackLineage`, `evaluateRetention`, `checkResidency`, `maskField`, `anonymize`, `qualityScore` (completeness/accuracy/consistency/timeliness), `generateComplianceReport` GDPR/CCPA/LGPD. Reuses LegalDocument/DataRequest/Consent.
- `backupRecovery.service.ts` (148) — `calculateRpoRto`, `verifyBackup`, `testRestore`, `planDrDrill`, `failover`, `failback`, `haStatus`. Pure helpers for RPO/RTO calc, backup verification checksum, drill scheduling.
- `observability.service.ts` (149) — `ingestLog`, `ingestMetric`, `ingestTrace`, `buildDependencyMap`, `healthCheck`, `performanceMetrics`, `errorTracking`, `rumEvent`, `syntheticCheck`, `detectAnomaly` (expected vs actual deviation%), `correlateIncidents` (root cause, remediation). AIOps: anomaly detection, failure prediction, incident correlation, remediation suggestions, alert prioritization via OperationalAlert.
- `aiModel.service.ts` (150, enhance existing) — already has model/prompt registry, add versioning, training metadata, eval metrics, deployment pipelines, rollback, drift detection, guardrails, human review, cost tracking, audit logs, explainability. Pure helpers `evaluateModelAccuracy`, `detectDrift`, `calculateModelCost`, `guardrailCheck`.
- `documentManagement.service.ts` (151, enhance existing) — already has ManagedDocument, add version control, OCR, AI classification/extraction, full-text search, watermarking, digital signatures, approval workflow, retention, secure sharing, access logs. Pure helpers `ocrConfidence`, `classificationScore`, `retentionAction`.
- `notificationCenter.service.ts` (152, new, complements notification.service) — channels in-app/push/email/SMS/WhatsApp/voice/web push/Slack/Teams/webhooks, inbox, read status, delivery tracking, retry, scheduling, templates, user preferences quiet hours/priority, AI optimization optimal time/channel/open_rate. Pure helpers `isQuietHours`, `shouldDeliverPriority`, `optimalChannel`, `deliveryRetryBackoff`. CommunicationTimeline per entity Customer/Vendor/Order/Ticket/Case/Workflow reusing CRM field.
- `featureManagement.service.ts` (153) — feature flags, canary/blue-green/percentage rollouts, tenant-specific, kill switches, A/B testing, WCAG 2.2 AA audits, sustainability carbon footprint/packaging/green shipping/energy/ESG metrics. Pure helpers `rolloutPercentage`, `canaryTraffic`, `evaluateAccessibility`, `calculateCarbonFootprint`, `esgScore`.

## 3. Backend — Controllers & Routes

- `erpIntegration.controller.ts` + `erpIntegration.routes.ts` → `/api/v1/erp/integrations`, `/sync-logs`, `/mapping-rules`, `/conflicts`, `/conflicts/:id/resolve`
- `customer360.controller.ts` + `customer360.routes.ts` → `/api/v1/crm/profiles`, `/profiles/:userId/timeline`, `/churn-predictions`, `/segments`, `/interactions`, `/support-tickets`, `/ai-score`
- `enterpriseIam.controller.ts` + `enterpriseIam.routes.ts` → `/api/v1/iam/abac-policies`, `/pbac-policies`, `/device-trust`, `/elevations`, `/federations`, `/mfa-policies`, `/sessions`, `/risk-auth`, `/sso-configs` (existing)
- `dataGovernance.controller.ts` + `dataGovernance.routes.ts` → `/api/v1/data-governance/catalog`, `/classifications`, `/lineage`, `/retention-policies`, `/residency`, `/masking-rules`, `/quality-reports`, `/compliance-reports`, `/consent-records`, `/data-requests` (existing legal)
- `backupRecovery.controller.ts` + `backupRecovery.routes.ts` → `/api/v1/backup/records`, `/restore-tests`, `/dr-drills`, `/failover-events`, `/dr-plans`, `/ha-status`, `/rpo-rto`
- `observability.controller.ts` + `observability.routes.ts` → `/api/v1/observability/logs`, `/metrics`, `/traces`, `/dependencies`, `/health-checks`, `/performance`, `/errors`, `/rum`, `/synthetic`, `/anomalies`, `/incident-correlations`, `/alerts` (existing operational-alerts)
- `aiModel.controller.ts` (enhance existing) + `aiModel.routes.ts` → `/api/v1/ai-models`, `/versions`, `/deployments`, `/drift`, `/guardrails`, `/human-reviews`, `/cost-tracking`, `/audit-logs`, `/explainability`, `/prompts` + versions
- `documentManagement.controller.ts` (enhance existing) + `documentManagement.routes.ts` → `/api/v1/documents`, `/versions`, `/ocr`, `/classifications`, `/access-logs`, `/approvals`, `/retention`, `/sharing`, `/assets`
- `notificationCenter.controller.ts` + `notificationCenter.routes.ts` → `/api/v1/notification-center/inbox`, `/delivery`, `/templates`, `/preferences`, `/scheduling`, `/ai-optimization`, `/timeline/:entityType/:entityId`
- `featureManagement.controller.ts` + `featureManagement.routes.ts` → `/api/v1/feature-management/flags`, `/rollouts`, `/kill-switches`, `/ab-tests` (existing), `/accessibility-audits`, `/sustainability/metrics`, `/carbon-footprint`, `/esg-reports`, `/packaging`

- `routes/index.ts` mount: `/erp`, `/crm`, `/iam`, `/data-governance`, `/backup`, `/observability`, `/ai-models` (existing enhance), `/documents` (existing enhance), `/notification-center`, `/feature-management`

## 4. Backend — Tests (Vitest, pure helpers)

- `erpIntegration.test.ts` — validateErpConfig, mapFields, resolveConflict, retryWithBackoff, buildPayload
- `customer360.test.ts` — buildCustomerTimeline, calculateLTV, calculateChurnRisk, autoSegment RFM, aiCustomerScore
- `enterpriseIam.test.ts` — evaluateAbac (attributes), evaluatePbac, deviceTrust score, elevation request, riskAdaptiveAuth risk factors, federation
- `dataGovernance.test.ts` — classifyData (pii detection), lineage tracking, retention evaluate, residency check, masking, anonymization, quality score, compliance report
- `backupRecovery.test.ts` — calculateRpoRto, verifyBackup checksum, restore test duration, drill scheduling, failover/failback, haStatus
- `observability.test.ts` — ingestLog level, metric aggregation, trace duration, dependency map, health check status, performance p95, error grouping, anomaly detection expected vs actual deviation, incident correlation
- `aiModel.test.ts` — evaluateModelAccuracy, detectDrift, calculateModelCost, guardrailCheck, prompt versioning, deployment rollback, explainability
- `documentManagement.test.ts` — ocrConfidence, classificationScore, retentionAction, sharing permission, approval workflow, watermarking
- `notificationCenter.test.ts` — isQuietHours, shouldDeliverPriority, optimalChannel, deliveryRetryBackoff, timeline attachment per entity
- `featureManagement.test.ts` — rolloutPercentage, canaryTraffic split, killSwitch trigger, accessibility score WCAG, carbon footprint calc, esgScore

All pure, no DB, reuse existing patterns.

## 5. Frontend — App Router Pages & Components

- `components/erp/ErpIntegrationManager.tsx` — integrations list (name/type sap/oracle/netsuite/dynamics/custom, connection_type REST/SOAP/GraphQL, config JSON endpoint/auth/timeout, status ACTIVE/INACTIVE/ERROR, last_sync_at), sync logs (entity_type po/inventory/warehouse/financial/hr/supplier/manufacturing, direction inbound/outbound, status SUCCESS/FAILED/RETRYING, payload, error, retries), mapping rules (source_field/target_field/transformation formula/validation), conflicts (local vs remote data, resolution_strategy local_wins/remote_wins/manual, resolved_by/status PENDING/RESOLVED), retry with backoff visualization, event-based/scheduled sync toggle
- `components/crm/Customer360View.tsx` — profile (user_id, purchase_history, browsing_history, wishlist, cart, communication_timeline, support_tickets_count, refunds_returns, loyalty, rewards, ltv, churn_risk 0-100 + level LOW/MED/HIGH, segments, campaign_history, preferred_channels, ai_customer_score 0-100), timeline (interaction_type purchase/view/cart/wishlist/support/refund/loyalty, entity_type/id, metadata), churn prediction (factors daysSinceLastOrder/avgDaysBetween/ltv/satisfaction, predicted_churn_date), auto-segment RFM, campaign suggestion, upsell, insights, communications attached per entity
- `components/iam/EnterpriseIamManager.tsx` — ABAC policies (resource/action/conditions attributes user/resource/environment/time/effect ALLOW/DENY), PBAC (permissions + conditions), DeviceTrust (fingerprint/device_name/trust_level LOW/MED/HIGH/TRUSTED/last_seen/is_trusted), TemporaryElevation (requested_role/reason/status PENDING/APPROVED/REJECTED/EXPIRED/expires_at), IdentityFederation (provider google/microsoft/okta/auth0/custom/external_id/email), MfaPolicy (required_for_roles/methods SMS/TOTP/EMAIL/PUSH/is_enforced), SessionManagement (session_id/device_fingerprint/ip/location/risk_score/is_active/last_active), RiskAdaptiveAuth (risk_factors new_device/new_location/velocity/failed_attempts/risk_score/action ALLOW/REQUIRE_MFA/BLOCK) + SSO configs (existing) + Role/Permission matrix
- `components/dataGovernance/DataGovernanceDashboard.tsx` — catalog (name/type table/column/file/api/location/owner/classification public/internal/confidential/restricted/pii_fields), classification (field_name/classification/pii_type email/phone/address/financial/health/confidence), lineage (source/target/transformation), retention policies (entity_type/retention_days/action archive/delete/anonymize/is_active), residency (entity_type/region/country_code/is_allowed), masking rules (field/masking_type full/partial/hash/pattern), anonymization logs (entity_type/entity_id/original_hash/anonymized_at), quality reports (entity_type/metric completeness/accuracy/consistency/timeliness/score/issues), compliance reports (regulation GDPR/CCPA/LGPD/HIPAA/PSD2/status COMPLIANT/NON_COMPLIANT/PENDING/findings), consent records (user_id/purpose/granted), privacy dashboard, data requests (existing)
- `components/backup/BackupRecoveryManager.tsx` — records (type full/incremental/snapshot/entity_type database/files/warehouse/config/location/size/encryption AES-256/GCM/checksum/status SUCCESS/FAILED/VERIFYING/verified_at/expires_at/rpo_target/rto_target), restore tests (backup_id/status/duration_ms/verified), DR drills (type failover/failback/recovery/status PLANNED/RUNNING/COMPLETED/FAILED/report), failover events (from_region/to_region/reason/status), DR plans (name/description/rpo_minutes/rto_minutes/steps JSON/is_active/last_tested_at), HA status (service/region/status HEALTHY/DEGRADED/DOWN/latency/uptime/last_check), RPO/RTO targets visualization, incident playbooks
- `components/observability/ObservabilityDashboard.tsx` — logs (service/level INFO/WARN/ERROR/DEBUG/message/trace_id/span_id/timestamp), metrics (service/metric_name cpu/memory/latency/throughput/error_rate/api_latency/db_latency/queue_depth/value/labels/timestamp), traces (trace_id/span_id/parent/operation/duration/status OK/ERROR/tags/started), dependencies (from_service/to_service/call_count/avg_latency/error_rate), health checks (service/endpoint/status UP/DOWN/DEGRADED/latency/details), performance (endpoint/p50/p95/p99/avg/rps/error_rate), errors (service/error_type/message/stack/count/first/last/status), RUM (session/event_type page_view/click/error/performance/url/data), synthetic checks (name/type ping/http/api/target/status UP/DOWN/latency/last_run), anomalies (metric/expected/actual/deviation%/severity LOW/MED/HIGH/CRITICAL/detected/status), incident correlation (incident_ids/correlation_score/root_cause/remediation) + AIOps anomaly/failure prediction/correlation/remediation suggestions/alert prioritization via OperationalAlert
- `components/aiModel/AiModelManager.tsx` — models (name/model_type llm/vision/embedding/stt/tts/provider openai/anthropic/local/custom/version/status DRAFT/EVALUATING/DEPLOYED/RETIRED/config/eval_metrics/guardrails) + versions (version/config/training_metadata dataset/epochs/accuracy/loss/hyperparameters/changelog), training metadata (dataset_name/size/epochs/accuracy/loss/hyperparameters), deployments (environment dev/staging/prod/version/status DEPLOYING/DEPLOYED/FAILED/ROLLED_BACK/deployed_at/rollback_version), drift (drift_type data/concept/drift_score/threshold/detected), guardrail logs (type max_output/content_filter/pii_filter/input/output/blocked/reason), human reviews (input/output/reviewer/decision APPROVED/REJECTED/NEEDS_EDIT/feedback), cost tracking (tokens_used/cost/date), audit logs (action prompt_version/model_deploy/eval/guardrail_block/human_review/actor/metadata), explainability reports (input/output/explanation feature_importance/reasoning), prompts + versions (template/variables/changelog)
- `components/documents/DocumentManager.tsx` — managed documents (name/doc_type file_url/file_size/mime_type/version/tags/metadata/access_level public/internal/confidential/restricted), versions (document_id/version/file_url/changes), OCR (ocr_text/confidence), AI classification (classification contract/invoice/kyc/policy/report/manual/confidence/extracted_fields), access logs (document_id/user_id/action view/download/share/edit), approvals (approver_id/status PENDING/APPROVED/REJECTED/comments), retention (retain_until/action archive/delete), sharing (shared_with_user_id/shared_by/permission view/edit/expires), assets (name/type image/video/audio/doc/url/tags/metadata/access_level), full-text search, watermarking, digital signatures
- `components/notificationCenter/NotificationCenter.tsx` — inbox (user_id/notification_id/is_read/read_at/priority LOW/MED/HIGH/URGENT/created_at), delivery tracking (notification_id/channel/status PENDING/SENT/DELIVERED/FAILED/attempts/last_attempt/delivered), retry logs (attempt/error), templates (name/channel/subject/body/variables/is_active) - complements EmailTemplate, preferences enhanced (user_id/channel/enabled/quiet_hours start/end/priority_threshold) unique, scheduling (notification_id/scheduled_at/status PENDING/SENT/CANCELLED), AI optimization (optimal_time/channel/open_rate_predicted), timeline per entity Customer/Vendor/Order/Ticket/Case/Workflow attached (entity_type/entity_id/timeline JSON channel/sender/receiver/message/timestamp/status) reusing CRM communication_timeline field per v4.7 spec, channels in-app/push/email/SMS/WhatsApp/voice/web push/Slack/Teams/webhooks, quiet hours, priority levels, AI optimization
- `components/featureManagement/FeatureManagementCenter.tsx` — flags (key/label/description/enabled/rollout_percentage/ab_variants) + rollouts (flag_id/strategy canary/blue_green/percentage/tenant_specific/config percentage/tenants/regions/status DRAFT/RUNNING/COMPLETED/ROLLED_BACK), kill switches (flag_id/reason/triggered_by/triggered_at/is_active), A/B tests (existing AbTest) + experiments, accessibility audits (url/wcag_version 2.2/level A/AA/AAA/status PASS/FAIL/issues rule/impact/description/score 0-100), sustainability metrics (metric_type carbon_footprint/energy_consumption/packaging/green_shipping/esg/value/unit/period/region), carbon footprint (scope scope1/2/3/source infra/shipping/packaging/co2e_kg/period), ESG reports (period/environmental/social/governance/overall/data), sustainable packaging (order_id/material/is_recyclable/carbon_saved_kg) + WCAG 2.2 AA (screen reader, keyboard nav, high contrast, reduced motion, captions, focus mgmt, accessible forms/charts/tables), sustainability carbon/packaging/green shipping/energy/ESG

- Pages:
  - `/erp` — ERP Integration Hub manager
  - `/crm` — CRM Customer 360 view + timeline + churn + segments + support tickets
  - `/iam` — Enterprise IAM manager (ABAC/PBAC/Device Trust/Elevation/Federation/MFA/Sessions/Risk-Adaptive + SSO)
  - `/data-governance` — Data Governance dashboard (catalog/classification/lineage/retention/residency/masking/anonymization/quality/compliance/consent/privacy)
  - `/backup` — Backup & DR manager (records/restore tests/dr drills/failover/DR plans/HA/RPO-RTO)
  - `/observability` — Observability dashboard (logs/metrics/traces/dependencies/health/performance/errors/RUM/synthetic/anomalies/correlation/AIOps)
  - `/ai-models` — AI Model Management (models/versions/training/deployments/drift/guardrails/human reviews/cost/audit/explainability/prompts)
  - `/documents` — Document & DAM manager (documents/versions/OCR/AI classification/access logs/approvals/retention/sharing/assets)
  - `/notification-center` — Unified Notification Center (inbox/delivery/templates/preferences/scheduling/AI optimization/timeline per entity)
  - `/feature-management` — Feature Management + Accessibility + Sustainability (flags/rollouts/kill switches/AB tests/accessibility audits/sustainability metrics/carbon footprint/ESG/packaging)

## 6. Shared / Lib

- `frontend/src/lib/erpTypes.ts` — ERP types, connection types, entity types
- `frontend/src/lib/crmTypes.ts` — interaction types, churn levels, segment types
- `frontend/src/lib/iamTypes.ts` — ABAC/PBAC effect, trust levels, MFA methods, risk actions
- `frontend/src/lib/dataGovernanceTypes.ts` — classification levels, PII types, retention actions, compliance regulations
- `frontend/src/lib/observabilityTypes.ts` — log levels, metric names, trace status, health status, anomaly severity
- `frontend/src/lib/featureTypes.ts` — rollout strategies, accessibility levels, sustainability metric types, ESG scopes

## 7. Why this structure (per global rules)

- **Vertical step:** each domain service+controller+route+UI together (ERP integration = service + controller + route + ErpIntegrationManager UI).
- **Extend-don't-rebuild:** ERP reuses Warehouse/B2BAccount/PurchaseOrder/Supplier/ProcurementRequest/TaxRule; CRM reuses CustomerSegment/AnalyticsEvent/Campaign/Loyalty/Dispute/Refund/Review/Wishlist/Cart/NotificationPreference; IAM reuses Role/Permission/SsoConfig/DeviceFingerprint/LoginActivity/RefreshToken/ApiKey/OAuthApp; Data Governance reuses LegalDocument/DataRequest/Consent; Backup reuses OperationalAlert/SecretEntry; Observability reuses OperationalAlert/ArchitectureDecision; AI MLOps reuses AiModel/AiPrompt/AiAgent/AiAgentTask; DAM reuses ManagedDocument/LegalDocument/Contract/Certificate; Notification Center reuses Notification/NotificationPreference/Conversation/ChatMessage/AiCopilotMessage/CalendarEvent/Workflow/Order/Dispute/ReturnRequest as owning entities; Feature Management reuses FeatureFlag/AbTest/Theme/Experiment.
- **Additive, backward-compatible:** all new tables FK to existing (user/product/order/warehouse etc.) with CASCADE where appropriate, no FK from existing to new — safe to drop. Enum additions additive. All new endpoints additive.
- **Pure helpers unit-tested:** validateErpConfig, mapFields, resolveConflict, retryWithBackoff, buildPayload, buildCustomerTimeline, calculateLTV, churnRisk, autoSegment RFM, aiCustomerScore, evaluateAbac, evaluatePbac, deviceTrust score, elevation request, riskAdaptiveAuth, classifyData pii, lineage tracking, retention evaluate, residency check, masking, anonymization, quality score, compliance report, calculateRpoRto, verifyBackup checksum, restore test duration, drill scheduling, failover/failback, haStatus, ingestLog, metric aggregation, trace duration, dependency map, health check, performance p95, error grouping, anomaly detection, incident correlation, evaluateModelAccuracy, detectDrift, calculateModelCost, guardrailCheck, ocrConfidence, classificationScore, retentionAction, sharing permission, approval workflow, isQuietHours, shouldDeliverPriority, optimalChannel, deliveryRetryBackoff, timeline attachment, rolloutPercentage, canaryTraffic, killSwitch trigger, accessibility score WCAG, carbon footprint calc, esgScore — Vitest without DB.
- **No new payments ledger/wallet/search stack:** ERP financial accounting AR/AP/GL/cost centers/fixed assets/budget/tax reuses existing Wallet/Ledger/TaxRule; CRM loyalty rewards via existing LoyaltyAccount; IAM session mgmt via existing SessionManagement; Backup encryption via SecretEntry; Observability logs via existing LogEntry model but new; AI MLOps reuses AiModel; DAM watermarking reuses ProductAiAsset watermarking; Notification Center delivery via existing Notification queue (BullMQ); Feature Management flags reuses FeatureFlag.

## 8. Documentation

- `SESSION_TRACKER.md` — Session 16 progress: Steps 144-153 with sub-features checklist
- `ARCH_DECISION_LOG.md` — Session 16 decisions: ERP integration framework REST/SOAP/GraphQL/webhooks/scheduled/event-based sync/retry/conflict resolution/mapping/validation reuses warehouse/B2B/supplier/tax; CRM Customer 360 purchase/browsing/wishlist/cart/communication/support/refunds/loyalty/LTV/churn/segments/campaigns/preferred channels/AI score + auto-segment RFM/churn prediction/campaign suggestion/upsell/insights; IAM RBAC+ABAC+PBAC/MFA/SSO/SAML/OIDC/OAuth/federation/temporary/approval-based elevation/device trust/session mgmt/risk-based/adaptive auth; Data Governance catalog/classification/lineage/retention/consent/privacy dashboard/data residency/masking/anonymization/right to access/delete/portability/quality monitoring/compliance reporting GDPR/CCPA/LGPD; Backup automated/incremental/full/PITR/snapshots/cross-region replication/encryption/verification/recovery testing/RPO/RTO/failover/failback/DR drills/HA/multi-region/recovery/incident playbooks; Observability centralized logging/metrics/distributed tracing/dependency maps/health checks/perf/error tracking/RUM/synthetic/infra/DB/queue/API + AIOps anomaly/failure prediction/correlation/remediation/alert prioritization; AI MLOps registry/versioning/training metadata/eval metrics/deployment pipelines/rollback/drift detection/guardrails/human review/cost tracking/audit logs/explainability; DAM contracts/invoices/KYC/certs/reports/policies/manuals/legal docs/version control/OCR/AI classification/extraction/full-text search/watermarking/digital signatures/approval/retention/secure sharing/access logs; Notification Center channels in-app/push/email/SMS/WhatsApp/voice/web push/Slack/Teams/webhooks + inbox/read/delivery tracking/retry/scheduling/templates/preferences quiet hours/priority/AI optimization + communication timeline per entity Customer/Vendor/Order/Ticket/Case/Workflow reusing CRM field; Feature Management flags/canary/blue-green/percentage rollouts/tenant-specific/kill switches/A/B testing + Accessibility WCAG 2.2 AA + Sustainability carbon footprint/packaging/green shipping/energy/ESG.
