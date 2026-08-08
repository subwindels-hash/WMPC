# Session 18 — Enterprise Operations, Governance & Global Commerce (Steps 161–170, Part XIII v3.5) — Folder/File Structure Plan

**Global Rule Compliance:** Complete folder/file structure for Session 18 before code, with location + rationale per file. Session 18 is 10 steps (161-170).

## 1. Backend — Prisma Schema (`backend/prisma/schema.prisma`) — additive expansion from 350 → ~410 models

Existing Session 18 models already in schema (placeholder):
- `TaxRule` (id, jurisdiction, tax_type VAT/GST/SALES/DIGITAL/EXCISE/WITHHOLDING, rate, is_inclusive, min_amount, max_amount, is_active)
- `ComplianceCheck` (id, user_id, check_type KYC/KYB/AML/SANCTIONS/PEP/ADVERSE_MEDIA, status PENDING/IN_PROGRESS/PASSED/FAILED/REVIEW, provider, reference unique, result JSON, risk_level LOW/MED/HIGH/CRITICAL, reviewed_by)
- `Supplier` (id, name, email, phone, category, rating, is_verified)
- `ProcurementRequest` (id, request_type RFI/RFQ/RFP, title, description, supplier_id, items JSON, budget, status OPEN/QUOTED/AWARDED/CLOSED, deadline, created_by)
- `CertificationProgram` (id, name unique, description, modules JSON, passing_score, is_active) + `Certificate`
- Plus existing `ProductShippingProfile`, `ShippingZoneRate`, `Shipment`, etc. for logistics

**New models to add in Session 18 Batch 1:**

- **Step 161 — Tax Intelligence & Compliance Engine (enhanced):**
  - `TaxJurisdiction` already exists from Session 15 (country_code/state_code/city/tax_type/rate/is_active) — enhance with `TaxExemption` (id, user_id/vendor_id, exemption_type, certificate_number, valid_from/valid_until, is_active)
  - `TaxRule` enhanced with reverse charge, inclusive/exclusive, e-invoicing
  - `TaxInvoice` (id, order_id, invoice_number unique, tax_type, amount, rate, jurisdiction_id, issued_at, status DRAFT/ISSUED/CANCELLED)
  - `TaxCreditNote` (id, invoice_id, amount, reason, issued_at)
  - `TaxReport` (id, period, jurisdiction, total_tax, status DRAFT/SUBMITTED/PAID, generated_at)
  - `TaxAuditLog` (id, entity_type, entity_id, action, actor, old_rate, new_rate, timestamp)
  - `TaxAiRecommendation` (id, jurisdiction, suggested_rate, reason, confidence, created_at)
  - Reuses `TaxRule`, `TaxJurisdiction`, `Order`, `Product`

- **Step 162 — Financial Crime Prevention Platform (enhanced):**
  - Existing `ComplianceCheck` (check_type KYC/KYB/AML/SANCTIONS/PEP/ADVERSE_MEDIA, status, provider, reference, result, risk_level) + new:
  - `AmlTransactionMonitoring` (id, user_id, transaction_id, amount, currency, risk_score, status FLAGGED/CLEARED, detected_at)
  - `SuspiciousActivityReport` (id, user_id, type: money_laundering/fraud/sanctions/pep/adverse_media, description, status OPEN/INVESTIGATING/CLOSED/ESCALATED, risk_level, assigned_to, created_at)
  - `FinancialCrimeCase` (id, case_number unique, check_id, status OPEN/INVESTIGATING/RESOLVED/CLOSED, priority LOW/MED/HIGH/CRITICAL, assigned_to, created_at, updated_at)
  - `RiskScoring` (id, user_id, score 0-100, factors JSON { kyc, aml, sanctions, pep, adverse_media, transaction, behavior, network }, level LOW/MED/HIGH/CRITICAL, updated_at)
  - `NetworkAnalysis` (id, user_id, related_user_ids Int[], relationship_type: same_device/same_ip/same_address/family/business, risk_score, created_at)
  - `FraudRingDetection` (id, ring_id, member_user_ids Int[], pattern, confidence, detected_at)
  - Reuses `ComplianceCheck`, `FraudAlert`, `SecurityEvent`, `RiskScore`

- **Step 163 — Supply Chain Management:**
  - `SupplyChainSupplier` (id, name, email, phone, category, rating, is_verified, lead_time_days, capacity, location, created_at) — enhance existing Supplier
  - `SupplierContract` (id, supplier_id, contract_number unique, start_date, end_date, terms JSON, status ACTIVE/EXPIRED/TERMINATED, created_at)
  - `ProcurementPlan` (id, name, description, items JSON [{ productId, quantity, required_date }], status DRAFT/APPROVED/COMPLETED, created_by, created_at)
  - `ManufacturingOrder` (id, product_id, quantity, status PLANNED/IN_PROGRESS/COMPLETED/CANCELLED, start_date, end_date, created_at)
  - `SupplyForecast` (id, product_id, period, predicted_demand, confidence, factors JSON, created_at)
  - `InventoryOptimization` (id, product_id, current_stock, optimal_stock, reorder_point, suggested_order_qty, created_at)
  - `VendorScorecard` (id, vendor_id/supplier_id, period, quality_score, delivery_score, cost_score, overall_score, created_at)
  - Reuses `Supplier`, `ProcurementRequest`, `PurchaseOrder`, `Warehouse`, `ProductInventory`, `ProductBatch`

- **Step 164 — Logistics Network:**
  - `CourierIntegration` (id, name: dhl/fedex/ups/local/custom, config JSON { endpoint, api_key, etc. }, is_active, created_at)
  - `Fleet` (id, name, vehicle_type, capacity_kg, status ACTIVE/INACTIVE/MAINTENANCE, created_at)
  - `Driver` (id, user_id, fleet_id, license_number, status ACTIVE/INACTIVE, rating, created_at)
  - `DeliveryRoute` (id, name, waypoints JSON [{ lat, lng, order_id, eta }], distance_km, duration_min, optimized, created_at)
  - `DeliverySchedule` (id, order_id, driver_id, fleet_id, scheduled_at, status SCHEDULED/IN_TRANSIT/DELIVERED/CANCELLED, created_at)
  - `DeliveryTracking` (id, shipment_id/order_id, lat, lng, status, timestamp, created_at)
  - `ColdChainLog` (id, shipment_id, temperature_c, humidity, timestamp, is_alert, created_at)
  - `CrossBorderShipment` (id, order_id, origin_country, destination_country, customs_status PENDING/CLEARED/HELD/REJECTED, duties Decimal, created_at)
  - `ReverseLogistics` (id, order_id, return_request_id, reason, status REQUESTED/APPROVED/RECEIVED/REFUNDED, created_at)
  - `DeliveryAnalytics` (id, driver_id, period, deliveries_count, on_time_rate, avg_delivery_time, rating, created_at)
  - Reuses `Shipment`, `ShipmentStatusHistory`, `Order`, `Product`, `Warehouse`, `Supplier`, `ReturnRequest`

- **Step 165 — Procurement Platform (enhanced):**
  - Existing `Supplier`, `ProcurementRequest` + new:
  - `SupplierRegistration` (id, company_name, contact_email, contact_phone, category, documents JSON, status PENDING/APPROVED/REJECTED, created_at)
  - `RfiRfqRfp` (id, type RFI/RFQ/RFP, title, description, items JSON, budget, deadline, status OPEN/QUOTED/AWARDED/CLOSED, created_by, created_at) — enhance ProcurementRequest
  - `Tender` (id, title, description, type: open/selective/direct, status DRAFT/PUBLISHED/EVALUATING/AWARDED/CLOSED, deadline, created_by, created_at)
  - `Bid` (id, tender_id, supplier_id, amount, proposal JSON, status SUBMITTED/EVALUATING/ACCEPTED/REJECTED, submitted_at)
  - `BidEvaluation` (id, bid_id, evaluator_id, score, criteria JSON, comments, created_at)
  - `PurchaseApproval` (id, purchase_order_id/request_id, approver_id, level, status PENDING/APPROVED/REJECTED, comments, created_at)
  - `ContractManagement` (id, supplier_id, contract_number unique, title, type, start_date, end_date, value, status DRAFT/ACTIVE/EXPIRED/TERMINATED, file_url, created_at)
  - `SupplierPerformance` (id, supplier_id, period, quality, delivery, cost, responsiveness, overall, created_at)
  - `ProcurementDashboard` (id, period, total_spend, savings, supplier_count, po_count, avg_lead_time, created_at)
  - Reuses `Supplier`, `ProcurementRequest`, `PurchaseOrder`, `B2BAccount`

- **Step 166 — Government & Regulated Industry Edition:**
  - `GovernmentProcurement` (id, title, agency, procurement_type, value, deadline, status DRAFT/PUBLISHED/EVALUATING/AWARDED/CLOSED, created_at)
  - `PublicTender` (id, tender_number unique, title, agency, description, value, deadline, status OPEN/CLOSED/AWARDED, created_at)
  - `MultiAgencyWorkflow` (id, name, agencies String[], steps JSON [{ agency, action, order }], status DRAFT/ACTIVE/COMPLETED, created_at)
  - `RegulatoryReport` (id, regulation, agency, period, data JSON, status DRAFT/SUBMITTED/APPROVED, submitted_at, created_at)
  - `PublicRecord` (id, record_type, title, content, retention_until, is_public, created_at)
  - `AccessibilityCompliance` (id, entity_type, entity_id, wcag_version, level A/AA/AAA, status PASS/FAIL, issues JSON, checked_at)
  - `DigitalEvidence` (id, case_id, evidence_type, file_url, hash, preserved_at, chain_of_custody JSON)
  - `RegulatoryAuditTrail` (id, entity_type, entity_id, action, actor, details JSON, timestamp)
  - `ComplianceProfile` (id, sector: government/healthcare/finance/education, regulations String[], requirements JSON, is_active)
  - `PublicSectorDashboard` (id, period, procurement_count, tender_count, compliance_score, accessibility_score, created_at)
  - Reuses `LegalDocument`, `ComplianceReport`, `AccessibilityAudit`, `ArchitectureDecision`

- **Step 167 — Learning & Certification Platform (enhanced):**
  - Existing `CertificationProgram` + `Certificate` + new:
  - `LearningPath` (id, name, description, courses JSON [{ program_id, order }], duration_hours, is_active, created_at)
  - `CourseEnrollment` (existing from Session 14) + `LearningProgress` (id, user_id, program_id/course_id, progress_pct 0-100, completed_lessons, is_completed, last_position, updated_at)
  - `Assessment` (id, program_id, title, questions JSON [{ q, options, answer, points }], passing_score, duration_min, created_at)
  - `AssessmentResult` (id, assessment_id, user_id, score, passed, answers JSON, submitted_at)
  - `DigitalCertificate` (id, program_id, user_id, certificate_code unique, score, issued_at, expires_at, template_url) — enhance Certificate
  - `CeCredit` (id, user_id, program_id, credits, issued_at, expires_at)
  - `VendorAcademy` (id, name, description, modules JSON, is_active, created_at)
  - `CustomerLearningCenter` (id, name, description, articles JSON, is_active)
  - `StaffTraining` (id, title, description, department, required_for_roles String[], is_mandatory, created_at)
  - `AiLearningAssistant` (id, user_id, query, response, context JSON, created_at)
  - `LearningAnalytics` (id, program_id, enrollments, completions, avg_score, avg_time_to_complete, satisfaction, period, created_at)
  - Reuses `CertificationProgram`, `Certificate`, `CourseLesson`, `CourseChapter`, `CourseEnrollment`, `AiAgent`

- **Step 168 — Community & Collaboration Platform (enhanced):**
  - Existing `ForumCategory`, `ForumTopic`, `ForumPost` + `CommunityProduct`, `CommunityMember`, `CommunityPost` + new:
  - `CommunityGroup` (id, name, slug unique, description, type: product/vendor/customer, is_private, member_count, created_by, created_at)
  - `CommunityEvent` (id, group_id, title, description, event_type: discussion/webinar/meetup, start_time, end_time, location, is_virtual, created_by, created_at)
  - `CommunityWebinar` (id, event_id, host_id, meeting_url, recording_url, attendees_count, created_at)
  - `ReputationScore` (id, user_id, score, level: NEWBIE/CONTRIBUTOR/EXPERT/LEADER, badges String[], created_at, updated_at)
  - `Badge` (id, name, slug unique, description, icon_url, criteria JSON, created_at)
  - `UserBadge` (id, user_id, badge_id, earned_at)
  - `CommunityModeration` (id, target_type: topic/post/user, target_id, action: warn/remove/ban/feature, moderator_id, reason, created_at)
  - `AiCommunityAssistant` (id, query, response, context JSON, created_at)
  - `QaItem` (id, question, answer, category, is_answered, views, created_by, created_at) — complements FaqItem
  - Reuses `ForumCategory`, `ForumTopic`, `ForumPost`, `CommunityProduct`, `CommunityMember`, `CommunityPost`, `FaqItem`

- **Step 169 — Data Platform & Analytics Lake:**
  - `DataLake` (id, name, type: s3/gcs/azure, location, config JSON, is_active, created_at)
  - `DataWarehouse` (id, name, type: redshift/bigquery/snowflake/postgres, connection JSON, is_active, created_at)
  - `EtlJob` (id, name, type: ETL/ELT, source, destination, schedule, status IDLE/RUNNING/SUCCESS/FAILED, last_run_at, created_at)
  - `DataPipeline` (id, name, steps JSON [{ source, transformation, destination }], status ACTIVE/INACTIVE/ERROR, created_at)
  - `StreamingJob` (id, name, source: kafka/kinesis/pulsar, destination, status ACTIVE/INACTIVE/ERROR, created_at)
  - `BatchJob` (id, name, schedule, status IDLE/RUNNING/SUCCESS/FAILED, last_run_at)
  - `AiTrainingDataset` (id, name, description, source, size_bytes, format, is_active, created_at)
  - `SelfServiceAnalytics` (id, name, query, visualization_type: table/chart/dashboard, config JSON, created_by, created_at)
  - `DataCatalogSharing` (id, catalog_id, shared_with_user_id/tenant_id, permission: view/edit, expires_at, created_at) — complements DataCatalogSharing
  - `EnterpriseReport` (id, name, type, data JSON, generated_at, created_by) — complements BiReport
  - Reuses `DataCatalog`, `DataQualityReport`, `BiReport`, `AnalyticsEvent`, `ProductAnalytics`

- **Step 170 — Integration Gateway & Operational Governance:**
  - `ApiGateway` (id, name, endpoint, target_service, config JSON { rate_limit, auth, cors }, is_active, created_at)
  - `ApiLifecycle` (id, api_id, version, stage: design/development/testing/production/deprecated, status DRAFT/PUBLISHED/DEPRECATED, published_at, created_at)
  - `ApiMarketplace` (id, api_id, name, description, pricing JSON, is_public, created_at) — complements ExtensionMarketplace
  - `ApiAnalytics` (id, api_id, period, calls_count, avg_latency, error_rate, created_at)
  - `ApiMonetization` (id, api_id, pricing_model: free/freemium/paid/usage_based, price, currency, created_at)
  - `WebhookGateway` (id, name, url, events String[], secret, is_active, created_at) — complements WebhookEndpoint
  - `EventStreaming` (id, topic, type: kafka/kinesis/pulsar, partitions, retention_days, is_active, created_at)
  - `ServiceMesh` (id, service_name, mesh_config JSON { circuit_breaker, retry, timeout }, is_active, created_at)
  - `MessageBroker` (id, name, type: rabbitmq/kafka/sqs, config JSON, is_active, created_at)
  - `IntegrationDesigner` (id, name, flow JSON [{ source, transformation, destination }], status DRAFT/PUBLISHED, created_by, created_at)
  - `PartnerPortal` (id, partner_id, name, apis String[], status ACTIVE/INACTIVE, created_at)
  - `FutureCryptography` (id, algorithm, type: classic/post_quantum, status ACTIVE/DEPRECATED/MIGRATING, migration_plan JSON, created_at) — crypto-agility, post-quantum readiness, key-rotation framework, algorithm migration
  - `Adr` (id, title, context, decision, consequences, status PROPOSED/ACCEPTED/DEPRECATED/SUPERSEDED, tags, created_by, created_at) — complements ArchitectureDecision
  - `SecureDevelopmentLifecycle` (id, phase: requirements/design/coding/testing/deployment, practices JSON, checklist JSON, created_at)
  - `ThreatModel` (id, system, diagram_url, threats JSON [{ type, description, mitigation }], created_at) — STRIDE analysis, attack trees
  - `ChangeManagement` (id, title, type, description, status DRAFT/PENDING/APPROVED/REJECTED/COMPLETED, requested_by, approved_by, created_at)
  - `ReleaseManagement` (id, version, notes, status DRAFT/SCHEDULED/DEPLOYED/ROLLED_BACK, deployed_at, created_by)
  - `IncidentResponsePlaybook` (id, name, incident_type, steps JSON, is_active, created_at)
  - `BusinessContinuityPlan` (id, name, description, rto_minutes, rpo_minutes, steps JSON, is_active, last_tested_at)
  - `CapacityPlanning` (id, service, current_capacity, predicted_capacity, growth_rate, period, created_at)
  - `SloSliSla` (id, service, slo_type: availability/latency/throughput/error_budget, target, current, period, status MEETING/BREACH)
  - `Runbook` (id, title, category: deployment/rollback/backup/restore/capacity/maintenance, steps JSON, is_active, created_at)
  - `ProductionReadinessReview` (id, service, checklist JSON, status PENDING/PASSED/FAILED, reviewer_id, reviewed_at, created_at)
  - Reuses `ArchitectureDecision`, `ApiKey`, `WebhookEndpoint`, `FeatureFlag`, `BackupRecord`, `DisasterRecoveryPlan`, `OperationalAlert`, `Workflow`

## 2. Backend — Services (flat per convention)

- `taxIntelligence.service.ts` (161) — `validateTaxJurisdiction`, `calculateTax` (VAT/GST/sales/digital/excise/customs/import/export/withholding/marketplace-facilitator + multi-country rules + jurisdictions + exemptions + reverse charge + inclusive/exclusive), `generateTaxInvoice`, `generateCreditNote`, `taxReport`, `auditLog`, `aiTaxRecommendation` (suggested rate). Pure helpers `isInclusivePricing`, `reverseChargeApplicable`, `calculateTaxAmount`, `taxExemptionCheck`.
- `financialCrime.service.ts` (162) — `screenSanctions`, `screenPep`, `screenAdverseMedia`, `monitorTransaction`, `detectSuspiciousActivity`, `riskScoring` (kyc/aml/sanctions/pep/adverse_media/transaction/behavior/network), `networkAnalysis` same_device/same_ip/same_address/family/business, `fraudRingDetection` member_user_ids pattern confidence, `caseManagement` open/investigating/resolved/closed + priority. Pure `sanctionsMatch`, `pepMatch`, `adverseMediaMatch`, `transactionRiskScore`, `networkRiskScore`.
- `supplyChain.service.ts` (163) — `planProcurement`, `integrateManufacturing`, `forecastSupply` lead-time/supply, `optimizeInventory`, `analyticsProcurement`, `scorecardVendor` quality/delivery/cost/overall, `aiSupplyForecast`. Pure `leadTimeForecast`, `inventoryOptimization`, `vendorScorecard`.
- `logisticsNetwork.service.ts` (164) — `integrateCourier` DHL/FEDEX/UPS/local/custom, `manageFleet`, `manageDriver`, `optimizeRoute` nearest-neighbor + AI, `scheduleDelivery`, `trackDelivery` real-time, `proofOfDelivery`, `deliveryAnalytics`, `coldChain` temperature/humidity alert, `crossBorder` customs, `reverseLogistics`. Pure `optimizeRoute`, `etaCalculation`, `coldChainAlert`.
- `procurement.service.ts` (165, enhance existing) — supplier registration, RFI/RFQ/RFP, tender management, bid evaluation, purchase approvals, contract management, supplier performance, procurement dashboards. Pure `evaluateBid` score/criteria, `approvalWorkflow` level/status, `contractStatus`.
- `governmentEdition.service.ts` (166) — government procurement, public tenders, multi-agency workflows, regulatory reporting, public records retention, accessibility compliance, digital evidence preservation, regulatory audit trails, compliance profiles, public sector dashboards. Pure `multiAgencyWorkflow`, `publicRecordsRetention`, `accessibilityCompliance`.
- `learningPlatform.service.ts` (167) — vendor academy, customer learning center, staff training, AI learning assistant, certification programs, assessments, digital certificates, learning paths, progress tracking, CE credits, learning analytics. Pure `learningProgressPct`, `assessmentScore`, `ceCredits`, `certificationEligibility`.
- `communityPlatform.service.ts` (168) — discussion forums, product/vendor/customer communities, Q&A, knowledge sharing, reputation system, badges, events, webinars, community moderation, AI community assistant. Pure `reputationScore`, `badgeEarned`, `moderationAction`, `eventAttendance`.
- `dataPlatform.service.ts` (169) — data lake/warehouse, ETL/ELT, streaming/batch processing, AI training datasets, self-service analytics, data catalog/sharing, governance integration, enterprise reporting. Pure `etlStatus`, `pipelineHealth`, `datasetSize`, `selfServiceQuery`, `dataSharingPermission`.
- `integrationGateway.service.ts` (170) — enterprise API gateway, API lifecycle mgmt, API marketplace/analytics/monetization, webhooks, event streaming, service mesh, message brokers, integration designer, partner portal; future cryptography crypto-agility/post-quantum readiness/key-rotation framework/algorithm migration; operational governance ADRs/SDL/threat modeling/change/release management/incident response playbooks/BC plans/DR procedures/capacity planning/SLOs/SLIs/SLAs/runbooks/production readiness reviews. Pure `apiGatewayRouting`, `lifecycleStage`, `marketplacePricing`, `eventStreamingConfig`, `serviceMeshConfig`, `cryptoAgility`, `adrStatus`, `sdlChecklist`, `threatModel`, `changeManagement`, `releaseManagement`, `incidentPlaybook`, `bcPlan`, `capacityPlanning`, `sloSla` evaluation.

## 3. Backend — Controllers & Routes

- `taxIntelligence.controller.ts` + `taxIntelligence.routes.ts` → `/api/v1/tax/jurisdictions`, `/rules`, `/exemptions`, `/invoices`, `/credit-notes`, `/reports`, `/audit-logs`, `/ai-recommendations`
- `financialCrime.controller.ts` + `financialCrime.routes.ts` → `/api/v1/financial-crime/checks`, `/aml-monitoring`, `/suspicious-activities`, `/cases`, `/risk-scoring`, `/network-analysis`, `/fraud-rings`
- `supplyChain.controller.ts` + `supplyChain.routes.ts` → `/api/v1/supply-chain/suppliers`, `/contracts`, `/procurement-plans`, `/manufacturing-orders`, `/forecasts`, `/inventory-optimization`, `/scorecards`
- `logisticsNetwork.controller.ts` + `logisticsNetwork.routes.ts` → `/api/v1/logistics/couriers`, `/fleets`, `/drivers`, `/routes`, `/schedules`, `/tracking`, `/cold-chain`, `/cross-border`, `/reverse`, `/analytics`
- `procurement.controller.ts` (enhance) + `procurement.routes.ts` → `/api/v1/procurement/registrations`, `/rfi-rfq-rfp`, `/tenders`, `/bids`, `/evaluations`, `/approvals`, `/contracts`, `/performance`, `/dashboard`
- `governmentEdition.controller.ts` + `governmentEdition.routes.ts` → `/api/v1/government/procurement`, `/public-tenders`, `/multi-agency-workflows`, `/regulatory-reports`, `/public-records`, `/accessibility-compliance`, `/digital-evidence`, `/audit-trails`, `/compliance-profiles`, `/dashboard`
- `learningPlatform.controller.ts` + `learningPlatform.routes.ts` → `/api/v1/learning/paths`, `/programs`, `/enrollments`, `/progress`, `/assessments`, `/results`, `/certificates`, `/ce-credits`, `/academies`, `/ai-assistant`, `/analytics`
- `communityPlatform.controller.ts` + `communityPlatform.routes.ts` → `/api/v1/community/groups`, `/events`, `/webinars`, `/reputation`, `/badges`, `/moderation`, `/ai-assistant`, `/qa`, `/forums` (existing) + communities
- `dataPlatform.controller.ts` + `dataPlatform.routes.ts` → `/api/v1/data-platform/lakes`, `/warehouses`, `/etl-jobs`, `/pipelines`, `/streaming-jobs`, `/batch-jobs`, `/ai-datasets`, `/self-service`, `/catalog-sharing`, `/reports`
- `integrationGateway.controller.ts` + `integrationGateway.routes.ts` → `/api/v1/integration-gateway/gateways`, `/lifecycle`, `/marketplace`, `/analytics`, `/monetization`, `/webhooks`, `/event-streaming`, `/service-mesh`, `/brokers`, `/designer`, `/partner-portal`, `/cryptography`, `/adrs`, `/sdl`, `/threat-models`, `/change-management`, `/release-management`, `/incident-playbooks`, `/bc-plans`, `/capacity-planning`, `/slo-sli-sla`, `/runbooks`, `/production-readiness`

- `routes/index.ts` mount: `/tax`, `/financial-crime`, `/supply-chain`, `/logistics`, `/procurement` (existing enhance), `/government`, `/learning`, `/community` (existing enhance), `/data-platform`, `/integration-gateway`

## 4. Backend — Tests (Vitest, pure helpers)

- `taxIntelligence.test.ts` — validateTaxJurisdiction, calculateTax inclusive/exclusive, reverseChargeApplicable, taxExemptionCheck, invoice generation, credit note, report, audit log, AI recommendation
- `financialCrime.test.ts` — sanctionsMatch, pepMatch, adverseMediaMatch, transactionRiskScore, networkRiskScore, case management status, risk scoring factors, network analysis same_device/same_ip, fraud ring detection pattern
- `supplyChain.test.ts` — leadTimeForecast, inventoryOptimization, vendorScorecard quality/delivery/cost/overall, procurement planning, supply forecasting
- `logisticsNetwork.test.ts` — courier integration, fleet/driver mgmt, optimizeRoute nearest-neighbor + AI, etaCalculation, delivery tracking, coldChainAlert temperature/humidity, cross-border customs, reverse logistics, delivery analytics
- `procurement.test.ts` — supplier registration, RFI/RFQ/RFP, tender management, bid evaluation score/criteria, purchase approvals, contract management, supplier performance, procurement dashboards
- `governmentEdition.test.ts` — multiAgencyWorkflow, publicRecordsRetention, accessibilityCompliance WCAG, digital evidence preservation, regulatory audit trails, compliance profiles
- `learningPlatform.test.ts` — learningProgressPct, assessmentScore, ceCredits, certificationEligibility, vendor academy, customer learning center, staff training, AI learning assistant, certification programs, learning paths
- `communityPlatform.test.ts` — reputationScore, badgeEarned, moderationAction warn/remove/ban/feature, eventAttendance, community groups, Q&A, knowledge sharing, community moderation, AI assistant
- `dataPlatform.test.ts` — etlStatus, pipelineHealth, datasetSize, selfServiceQuery, dataSharingPermission, data lake/warehouse, ETL/ELT, streaming/batch, AI training datasets, enterprise reporting
- `integrationGateway.test.ts` — apiGatewayRouting, lifecycleStage design/development/testing/production/deprecated, marketplacePricing, eventStreamingConfig, serviceMeshConfig, cryptoAgility post-quantum readiness/key-rotation/algorithm migration, adrStatus PROPOSED/ACCEPTED/DEPRECATED/SUPERSEDED, sdlChecklist, threatModel STRIDE/attack trees, changeManagement, releaseManagement, incidentPlaybook, bcPlan, capacityPlanning, sloSla evaluation

All pure, no DB.

## 5. Frontend — App Router Pages & Components

- `components/tax/TaxIntelligenceManager.tsx` — jurisdictions country_code/state_code/city/tax_type VAT/GST/SALES/DIGITAL/EXCISE/WITHHOLDING/CUSTOMS/IMPORT/EXPORT/marketplace-facilitator/rate/is_active, exemptions user/vendor/exemption_type/certificate_number/valid_from/valid_until, reverse charge, inclusive/exclusive pricing, auto-calculation, invoices invoice_number/tax_type/amount/rate/jurisdiction_id/issued_at/status DRAFT/ISSUED/CANCELLED, credit notes invoice_id/amount/reason, reporting period/jurisdiction/total_tax/status, audit history, e-invoicing, AI tax recommendations suggested_rate/reason/confidence

- `components/financialCrime/FinancialCrimeDashboard.tsx` — AML/KYC/KYB/CDD/EDD/sanctions/PEP/adverse media screening, transaction monitoring amount/currency/risk_score/status FLAGGED/CLEARED, suspicious activity type money_laundering/fraud/sanctions/pep/adverse_media/description/status OPEN/INVESTIGATING/CLOSED/ESCALATED/risk_level/assigned_to, case management case_number/check_id/status OPEN/INVESTIGATING/RESOLVED/CLOSED/priority LOW/MED/HIGH/CRITICAL, risk scoring score/factors kyc/aml/sanctions/pep/adverse_media/transaction/behavior/network/level, network analysis related_user_ids/relationship_type same_device/same_ip/same_address/family/business/risk_score, fraud ring detection ring_id/member_user_ids/pattern/confidence, AI behavioral analytics, financial crime dashboards

- `components/supplyChain/SupplyChainManager.tsx` — suppliers name/email/phone/category/rating/is_verified/lead_time_days/capacity/location, procurement planning items required_date/status DRAFT/APPROVED/COMPLETED, manufacturing integration product_id/quantity/status PLANNED/IN_PROGRESS/COMPLETED/CANCELLED/start/end, POs supplier contracts lead-time/supply forecasting predicted_demand/confidence/factors, inventory optimization current_stock/optimal_stock/reorder_point/suggested_order_qty, procurement analytics total_spend/savings/supplier_count/po_count/avg_lead_time, vendor scorecards quality/delivery/cost/overall, AI supply forecasting

- `components/logistics/LogisticsNetworkManager.tsx` — courier integrations DHL/FEDEX/UPS/local/custom config, fleet vehicle_type/capacity/status ACTIVE/INACTIVE/MAINTENANCE, driver user_id/fleet_id/license_number/status/rating, route optimization waypoints lat/lng/order_id/eta/distance/duration/optimized, delivery scheduling order_id/driver_id/fleet_id/scheduled_at/status SCHEDULED/IN_TRANSIT/DELIVERED/CANCELLED, real-time tracking lat/lng/status/timestamp, proof of delivery, delivery analytics driver/period/deliveries_count/on_time_rate/avg_delivery_time/rating, cold chain temperature/humidity/is_alert, cross-border origin_country/destination_country/customs_status PENDING/CLEARED/HELD/REJECTED/duties, reverse logistics order_id/return_request_id/reason/status, AI route optimization

- `components/procurement/ProcurementPlatformManager.tsx` — supplier registration company_name/contact_email/phone/category/documents/status PENDING/APPROVED/REJECTED, RFI/RFQ/RFP type/title/description/items/budget/deadline/status OPEN/QUOTED/AWARDED/CLOSED, tender management title/description/type open/selective/direct/status DRAFT/PUBLISHED/EVALUATING/AWARDED/CLOSED/deadline, bid evaluation bid_id/evaluator_id/score/criteria/comments, purchase approvals purchase_order_id/request_id/approver_id/level/status PENDING/APPROVED/REJECTED/comments, contract management supplier_id/contract_number/title/type/start_date/end_date/value/status DRAFT/ACTIVE/EXPIRED/TERMINATED/file_url, supplier performance period/quality/delivery/cost/responsiveness/overall, procurement dashboards total_spend/savings/supplier_count/po_count/avg_lead_time

- `components/government/GovernmentEditionManager.tsx` — government procurement title/agency/procurement_type/value/deadline/status, public tenders tender_number/title/agency/description/value/deadline/status OPEN/CLOSED/AWARDED, multi-agency workflows name/agencies/steps agency/action/order/status DRAFT/ACTIVE/COMPLETED, regulatory reporting regulation/agency/period/data/status DRAFT/SUBMITTED/APPROVED, public records retention record_type/title/content/retention_until/is_public, accessibility compliance entity_type/entity_id/wcag_version/level A/AA/AAA/status PASS/FAIL/issues, digital evidence preservation case_id/evidence_type/file_url/hash/preserved_at/chain_of_custody, regulatory audit trails entity_type/entity_id/action/actor/details/timestamp, sector-specific compliance profiles sector government/healthcare/finance/education/regulations/requirements, public sector dashboards period/procurement_count/tender_count/compliance_score/accessibility_score

- `components/learning/LearningPlatformManager.tsx` — vendor academy name/description/modules/is_active, customer learning center name/description/articles/is_active, staff training title/description/department/required_for_roles/is_mandatory, AI learning assistant user_id/query/response/context, certification programs name/description/modules/passing_score/is_active, assessments title/questions q/options/answer/points/passing_score/duration_min, digital certificates program_id/user_id/certificate_code/score/issued_at/expires_at/template_url, learning paths name/description/courses/duration_hours/is_active, progress tracking user_id/program_id/course_id/progress_pct/completed_lessons/is_completed/last_position, CE credits user_id/program_id/credits/issued_at/expires_at, learning analytics program_id/enrollments/completions/avg_score/avg_time_to_complete/satisfaction/period

- `components/community/CommunityPlatformManager.tsx` — discussion forums ForumCategory/ForumTopic/ForumPost, product/vendor/customer communities CommunityGroup name/slug/description/type product/vendor/customer/is_private/member_count/created_by, Q&A QaItem question/answer/category/is_answered/views/created_by, knowledge sharing, reputation system ReputationScore user_id/score/level NEWBIE/CONTRIBUTOR/EXPERT/LEADER/badges, badges Badge name/slug/description/icon_url/criteria, UserBadge user_id/badge_id/earned_at, events CommunityEvent group_id/title/description/event_type discussion/webinar/meetup/start_time/end_time/location/is_virtual/created_by, webinars CommunityWebinar event_id/host_id/meeting_url/recording_url/attendees_count, community moderation CommunityModeration target_type topic/post/user/target_id/action warn/remove/ban/feature/moderator_id/reason, AI community assistant AiCommunityAssistant query/response/context, Q&A, knowledge sharing, reputation, badges, events, webinars, moderation, AI assistant

- `components/dataPlatform/DataPlatformManager.tsx` — data lake/warehouse DataLake name/type s3/gcs/azure/location/config/is_active, DataWarehouse name/type redshift/bigquery/snowflake/postgres/connection/is_active, ETL/ELT EtlJob name/type ETL/ELT/source/destination/schedule/status IDLE/RUNNING/SUCCESS/FAILED/last_run_at, DataPipeline name/steps source/transformation/destination/status ACTIVE/INACTIVE/ERROR, streaming/batch processing StreamingJob source kafka/kinesis/pulsar/destination/status, BatchJob name/schedule/status, AI training datasets AiTrainingDataset name/description/source/size_bytes/format/is_active, self-service analytics SelfServiceAnalytics name/query/visualization_type table/chart/dashboard/config/created_by, data catalog/sharing DataCatalogSharing catalog_id/shared_with_user_id/tenant_id/permission view/edit/expires_at, governance integration DataCatalog/DataQualityReport, enterprise reporting EnterpriseReport name/type/data/generated_at/created_by

- `components/integrationGateway/IntegrationGatewayManager.tsx` — enterprise API gateway ApiGateway name/endpoint/target_service/config rate_limit/auth/cors/is_active, API lifecycle mgmt ApiLifecycle api_id/version/stage design/development/testing/production/deprecated/status DRAFT/PUBLISHED/DEPRECATED/published_at, API marketplace/analytics/monetization ApiMarketplace api_id/name/description/pricing/is_public + ApiAnalytics api_id/period/calls_count/avg_latency/error_rate + ApiMonetization api_id/pricing_model free/freemium/paid/usage_based/price/currency, webhooks WebhookGateway name/url/events/secret/is_active + WebhookEndpoint, event streaming EventStreaming topic/type kafka/kinesis/pulsar/partitions/retention_days/is_active, service mesh ServiceMesh service_name/mesh_config circuit_breaker/retry/timeout/is_active, message brokers MessageBroker name/type rabbitmq/kafka/sqs/config/is_active, integration designer IntegrationDesigner name/flow source/transformation/destination/status DRAFT/PUBLISHED/created_by, partner portal PartnerPortal partner_id/name/apis/status ACTIVE/INACTIVE, future cryptography FutureCryptography algorithm/type classic/post_quantum/status ACTIVE/DEPRECATED/MIGRATING/migration_plan crypto-agility/post-quantum readiness/key-rotation framework/algorithm migration, operational governance ADRs title/context/decision/consequences/status PROPOSED/ACCEPTED/DEPRECATED/SUPERSEDED/tags, SDL SecureDevelopmentLifecycle phase requirements/design/coding/testing/deployment/practices/checklist, threat modeling ThreatModel system/diagram_url/threats type/description/mitigation STRIDE analysis/attack trees, change/release management ChangeManagement title/type/description/status DRAFT/PENDING/APPROVED/REJECTED/COMPLETED/requested_by/approved_by + ReleaseManagement version/notes/status DRAFT/SCHEDULED/DEPLOYED/ROLLED_BACK/deployed_at/created_by, incident response playbooks IncidentResponsePlaybook name/incident_type/steps/is_active, BC plans BusinessContinuityPlan name/description/rto_minutes/rpo_minutes/steps/is_active/last_tested_at, DR procedures DisasterRecoveryPlan, capacity planning CapacityPlanning service/current_capacity/predicted_capacity/growth_rate/period, SLOs/SLIs/SLAs SloSliSla service/slo_type availability/latency/throughput/error_budget/target/current/period/status MEETING/BREACH, runbooks Runbook title/category deployment/rollback/backup/restore/capacity/maintenance/steps/is_active, production readiness reviews ProductionReadinessReview service/checklist/status PENDING/PASSED/FAILED/reviewer_id/reviewed_at

## 6. Shared / Lib

- `frontend/src/lib/taxTypes.ts` — tax types VAT/GST/SALES/DIGITAL/EXCISE/WITHHOLDING/CUSTOMS/IMPORT/EXPORT/marketplace-facilitator, jurisdictions, exemptions, reverse charge, inclusive/exclusive
- `frontend/src/lib/financialCrimeTypes.ts` — check types KYC/KYB/AML/SANCTIONS/PEP/ADVERSE_MEDIA, risk levels LOW/MED/HIGH/CRITICAL, case statuses
- `frontend/src/lib/supplyChainTypes.ts` — supplier categories, lead time, procurement plan statuses, manufacturing statuses, inventory optimization
- `frontend/src/lib/logisticsTypes.ts` — courier names DHL/FEDEX/UPS/local/custom, vehicle types, delivery statuses, customs statuses, cold chain alerts
- `frontend/src/lib/procurementTypes.ts` — RFI/RFQ/RFP types, tender types, bid statuses, approval statuses, contract statuses, performance metrics
- `frontend/src/lib/governmentTypes.ts` — procurement types, tender statuses, agency types, compliance sectors, record types, accessibility levels
- `frontend/src/lib/learningTypes.ts` — program types, assessment types, certification types, CE credit types, learning path types, progress statuses
- `frontend/src/lib/communityTypes.ts` — community types product/vendor/customer, event types discussion/webinar/meetup, reputation levels NEWBIE/CONTRIBUTOR/EXPERT/LEADER, badge criteria, moderation actions
- `frontend/src/lib/dataPlatformTypes.ts` — lake types s3/gcs/azure, warehouse types redshift/bigquery/snowflake/postgres, ETL types ETL/ELT, streaming types kafka/kinesis/pulsar, batch types, dataset formats, visualization types table/chart/dashboard, sharing permissions view/edit
- `frontend/src/lib/integrationGatewayTypes.ts` — gateway types, lifecycle stages design/development/testing/production/deprecated, pricing models free/freemium/paid/usage_based, event streaming types kafka/kinesis/pulsar, service mesh config, future crypto types classic/post_quantum, ADR statuses PROPOSED/ACCEPTED/DEPRECATED/SUPERSEDED, SDL phases requirements/design/coding/testing/deployment, threat model types, change/release statuses, playbook types, BC plan types, capacity planning, SLO/SLI/SLA types

## 7. Why this structure (per global rules)

- **Vertical step:** each domain service+controller+route+UI together (Tax Intelligence = service + controller + route + TaxIntelligenceManager UI).
- **Extend-don't-rebuild:** Tax Intelligence reuses TaxRule/TaxJurisdiction/Order/Product + TaxInvoice/CreditNote/Report/AuditLog/AiRecommendation; Financial Crime reuses ComplianceCheck/FraudAlert/SecurityEvent/RiskScore + AmlTransactionMonitoring/SuspiciousActivity/FinancialCrimeCase/RiskScoring/NetworkAnalysis/FraudRingDetection; Supply Chain reuses Supplier/ProcurementRequest/PurchaseOrder/Warehouse/ProductInventory/ProductBatch + SupplierContract/ProcurementPlan/ManufacturingOrder/SupplyForecast/InventoryOptimization/VendorScorecard; Logistics reuses Shipment/ShipmentStatusHistory/Order/Product/Warehouse/Supplier/ReturnRequest + CourierIntegration/Fleet/Driver/DeliveryRoute/DeliverySchedule/DeliveryTracking/ColdChainLog/CrossBorderShipment/ReverseLogistics/DeliveryAnalytics; Procurement reuses Supplier/ProcurementRequest/PurchaseOrder/B2BAccount + SupplierRegistration/RfiRfqRfp/Tender/Bid/BidEvaluation/PurchaseApproval/ContractManagement/SupplierPerformance/ProcurementDashboard; Government reuses LegalDocument/ComplianceReport/AccessibilityAudit/ArchitectureDecision + GovernmentProcurement/PublicTender/MultiAgencyWorkflow/RegulatoryReport/PublicRecord/AccessibilityCompliance/DigitalEvidence/RegulatoryAuditTrail/ComplianceProfile/PublicSectorDashboard; Learning reuses CertificationProgram/Certificate/CourseLesson/CourseChapter/CourseEnrollment/AiAgent + LearningPath/Assessment/AssessmentResult/DigitalCertificate/CeCredit/VendorAcademy/CustomerLearningCenter/StaffTraining/AiLearningAssistant/LearningAnalytics; Community reuses ForumCategory/ForumTopic/ForumPost/CommunityProduct/CommunityMember/CommunityPost/FaqItem + CommunityGroup/CommunityEvent/CommunityWebinar/ReputationScore/Badge/UserBadge/CommunityModeration/AiCommunityAssistant/QaItem; Data Platform reuses DataCatalog/DataQualityReport/BiReport/AnalyticsEvent/ProductAnalytics + DataLake/DataWarehouse/EtlJob/DataPipeline/StreamingJob/BatchJob/AiTrainingDataset/SelfServiceAnalytics/DataCatalogSharing/EnterpriseReport; Integration Gateway reuses ArchitectureDecision/ApiKey/WebhookEndpoint/FeatureFlag/BackupRecord/DisasterRecoveryPlan/OperationalAlert/Workflow + ApiGateway/ApiLifecycle/ApiMarketplace/ApiAnalytics/ApiMonetization/WebhookGateway/EventStreaming/ServiceMesh/MessageBroker/IntegrationDesigner/PartnerPortal/FutureCryptography/Adr/SecureDevelopmentLifecycle/ThreatModel/ChangeManagement/ReleaseManagement/IncidentResponsePlaybook/BusinessContinuityPlan/CapacityPlanning/SloSliSla/Runbook/ProductionReadinessReview.
- **Additive, backward-compatible:** all new tables FK to existing with CASCADE where appropriate, no FK from existing to new — safe to drop. Enum additions additive. All new endpoints additive.
- **Pure helpers unit-tested:** validateTaxJurisdiction, calculateTax inclusive/exclusive + reverse charge + exemptions, generateTaxInvoice, generateCreditNote, taxReport, auditLog, aiTaxRecommendation, sanctionsMatch, pepMatch, adverseMediaMatch, transactionRiskScore, networkRiskScore, leadTimeForecast, inventoryOptimization, vendorScorecard, courier integration, fleet/driver mgmt, optimizeRoute nearest-neighbor + AI, etaCalculation, coldChainAlert temperature/humidity, cross-border customs, reverse logistics, delivery analytics, supplier registration, RFI/RFQ/RFP, tender management, bid evaluation score/criteria, purchase approvals, contract management, supplier performance, procurement dashboards, multiAgencyWorkflow, publicRecordsRetention, accessibilityCompliance WCAG, digital evidence preservation, regulatory audit trails, compliance profiles, learningProgressPct, assessmentScore, ceCredits, certificationEligibility, vendor academy, customer learning center, staff training, AI learning assistant, certification programs, learning paths, reputationScore, badgeEarned, moderationAction warn/remove/ban/feature, eventAttendance, etlStatus, pipelineHealth, datasetSize, selfServiceQuery, dataSharingPermission, apiGatewayRouting, lifecycleStage, marketplacePricing, eventStreamingConfig, serviceMeshConfig, cryptoAgility, adrStatus, sdlChecklist, threatModel, changeManagement, releaseManagement, incidentPlaybook, bcPlan, capacityPlanning, sloSla evaluation — Vitest without DB.
- **No new payments ledger/wallet/search stack:** Tax Intelligence tax calculation reuses existing Order/Product/TaxRule; Financial Crime transaction monitoring reuses existing PaymentTransaction/WalletLedger; Supply Chain inventory reuses existing ProductInventory/Warehouse; Logistics tracking reuses existing Shipment; Procurement POs reuses existing PurchaseOrder; Government procurement reuses existing procurement; Learning certificates reuses existing Certificate; Community reputation reuses existing ReputationScore; Data Platform lake/warehouse reuses existing DataCatalog; Integration Gateway routing reuses existing ApiGateway.

## 8. Documentation

- `SESSION_TRACKER.md` — Session 18 progress: Steps 161-170 with sub-features checklist
- `ARCH_DECISION_LOG.md` — Session 18 decisions: Tax Intelligence multi-country rules/jurisdictions/exemptions/reverse charge/inclusive/exclusive/auto-calculation/tax invoices/credit notes/reporting/audit history/e-invoicing/AI recommendations; Financial Crime AML/KYC/KYB/CDD/EDD/sanctions/PEP/adverse media/transaction monitoring/suspicious-activity/case management/risk scoring/network analysis/fraud-ring detection/AI behavioral analytics/dashboards; Supply Chain suppliers/procurement planning/manufacturing/POs/supplier contracts/lead-time/supply forecasting/inventory optimization/procurement analytics/vendor scorecards/AI supply forecasting; Logistics courier integrations/fleet/driver/route optimization/delivery scheduling/real-time tracking/proof of delivery/delivery analytics/cold chain/cross-border/reverse logistics/AI route optimization; Procurement supplier registration/RFI/RFQ/RFP/tender/bid evaluation/purchase approvals/contract management/supplier performance/dashboards; Government procurement/public tenders/multi-agency workflows/regulatory reporting/public records retention/accessibility compliance/digital evidence preservation/regulatory audit trails/compliance profiles/public sector dashboards; Learning vendor academy/customer learning center/staff training/AI learning assistant/certification programs/assessments/digital certificates/learning paths/progress tracking/CE credits/learning analytics; Community discussion forums/product/vendor/customer communities/Q&A/knowledge sharing/reputation system/badges/events/webinars/community moderation/AI community assistant; Data Platform data lake/warehouse/ETL/ELT/streaming/batch/AI training datasets/self-service analytics/data catalog/sharing/governance integration/enterprise reporting; Integration Gateway enterprise API gateway/API lifecycle/API marketplace/analytics/monetization/webhooks/event streaming/service mesh/message brokers/integration designer/partner portal + future cryptography crypto-agility/post-quantum readiness/key-rotation/algorithm migration + operational governance ADRs/SDL/threat modeling/change/release management/incident response playbooks/BC plans/DR procedures/capacity planning/SLOs/SLIs/SLAs/runbooks/production readiness reviews.
