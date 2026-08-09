# Session 19 — Platform Intelligence, Governance & Experience (Steps 171–180) — Folder/File Structure (created/modified)

**Global Rule Compliance:** structure shown before code. Session 19 = 10 vertical slices (schema + service + controller + routes + deep-UI manager + tests per step), all additive, deployable after every step.

## 1. Backend — Prisma schema (additive, 449 → 487 models)

Inserted before the Session 20 block, placeholders (`CalendarEvent`, `DynamicForm`/`FormSubmission`, `SecretEntry`, `ArchitectureDecision`) kept and extended:

| Step | New models | Purpose |
|---|---|---|
| 171 Search Intelligence | `SearchIndex` (entity_type/entity_id/content/embedding vector-ready), `SearchSynonym`, `SearchSuggestion`, `SavedSearch`, `SearchAnalytics` | Full-text/semantic/vector/hybrid search + NL enterprise search across existing entity owners (Steps 145/151/184/186/126/188) — no new entity tables |
| 172 Consent & Privacy | `ConsentRecord` (GRANTED/REVOKED/EXPIRED, versioning), `ConsentVersion` (type+version unique, effective_from), `PrivacyRequest` (EXPORT/DELETION/CORRECTION/RESTRICT) | Preference center + self-service GDPR/NDPR requests; retention/right-to-access remains Step 147 |
| 173 Scheduling & Calendar | `CalendarResource` (ROOM/EQUIPMENT/STAFF/VEHICLE/VENUE), `CalendarAvailability` (day_of_week 0-6 + windows), `RecurringRule` (DAILY/WEEKLY/MONTHLY/YEARLY), `CalendarSync` (google/outlook/apple/ical) | Calendar engine reused by Step 129 Appointment Bookings + vendor availability + delivery scheduling |
| 174 Forms & Workflow Builder | `FormTemplate` (slug unique, category, fields JSON, version) | Drag-drop builder templates; DynamicForm/FormSubmission already exist |
| 175 Secrets & Key Mgmt | `EncryptionKey` (symmetric/asymmetric/signing, status incl. COMPROMISED), `CertificateEntry` (fingerprint, VALID/EXPIRING/EXPIRED/REVOKED), `RotationPolicy` (rotation_days, next_rotation) | Vault + keys + certs + auto-rotation (BullMQ); reuses Session 3 HMAC + Step 170 cryptoAgility |
| 176 FinOps | `CostItem` (category/amount/period), `CostForecast` (category+period unique, confidence), `BudgetAlert` (threshold_pct/triggered), `FinOpsDashboard` (period unique) | Cost analysis/forecast/budget alerts over existing ledger + BI Step 138 + Observability Step 148 |
| 177 Identity Verification Marketplace | `VerificationProvider` (provider_type/cost_per_check/avg_latency_ms/success_rate), `VerificationAttempt` (check_type PENDING→VERIFIED/FAILED/REVIEW), `VerificationDocument` (passport/…/status) | Provider-agnostic KYC/KYB/gov-ID/face/liveness/AML marketplace; AML reuses Step 162 screeners |
| 178 Trust & Reputation | `TrustScore` (CUSTOMER/VENDOR unique, 0-100, level), `TrustFactor` (weight/value/score), `TrustAdjustment` (delta/reason/source ai|system|admin|dispute), `TrustAuditLog` (before/after) | Explainable AI-updated trust with full audit trail; reuses Step 168 community reputation discipline |
| 179 Experimentation | `Experiment` (status DRAFT→RUNNING→…→ROLLED_BACK, traffic_pct), `ExperimentVariant` (weight/conversions/impressions), `ExperimentMetric` (p_value/significant), `ExperimentDashboard` (period unique) | A/B + multivariate + auto-rollback; reuses Feature Flags Step 153 + CMS A/B Step 142 |
| 180 Governance Repository | `MetadataSchema` (entity_type/fields JSON/version) + `MetadataField`, `GovernancePolicy` (category/status DRAFT→ENFORCED), `Sop` (steps JSON), `ComplianceChecklist` (regulation GDPR/NDPR/PCI-DSS/SOC2/ISO27001…), `RiskRegister` (likelihood×impact score 1-25), `TechnologyRadar` (quadrant/ring ADOPT/TRIAL/ASSESS/HOLD) | Metadata + governance + architecture repository; ADRs already at ArchitectureDecision |

All FK to product/order/user are ON DELETE CASCADE; no FK from existing tables to new; backward compatible. Schema valid via WASM parser ✅ (stub-engine offline fallback), client generated.

## 2. Backend — services (10 NEW files)

| File | Pure helpers (testable, no DB) | Prisma wrappers |
|---|---|---|
| `searchIntelligence.service.ts` | normalizeQuery, tokenize, expandSynonyms, spellCheck (Levenshtein), hybridScore, rankResults, successRate, popularQueries, autocompleteSuggest | indexEntity (upsert by entity), listSearchIndexes, createSynonym, createSuggestion, saveSearch, recordSearchAnalytics |
| `consentPrivacy.service.ts` | canGrant, revokeAllowed, consentValid, grantSummary, privacyRequestStatus | upsertConsent, listConsents, createConsentVersion, createPrivacyRequest, listPrivacyRequests, completePrivacyRequest |
| `schedulingCalendar.service.ts` | hasConflict, findFirstFreeSlot, isInAvailability, recurringOccurrences, capacityUtilization, timezoneConvert (Intl) | createResource, listResources, upsertAvailability, listAvailability, addRecurringRule, createCalendarSync, listCalendarSyncs |
| `formsBuilder.service.ts` | validateSubmission, evaluateConditional, validateFieldValue (email/phone/number/min/max/pattern), multiStepProgress, aiGenerateForm | createTemplate, listTemplates, createFormFromTemplate |
| `secretsKeyManagement.service.ts` | encryptSecret/decryptSecret (AES-256-GCM via node crypto), generateApiKey, rotationDue, nextRotationDate, certificateStatus, policyCompliant | storeSecret (upsert), listSecrets, createEncryptionKey, listEncryptionKeys, createCertificate, listCertificates, createRotationPolicy, listRotationPolicies |
| `finOps.service.ts` | categoryTotals, costForecast (avg/linear), budgetStatus, cac, roi, vendorProfitability | recordCost, listCosts, upsertForecast (category_period), upsertBudgetAlert (by category) |
| `identityVerification.service.ts` | providerScore, bestProvider, failoverChain, costOptimization, verificationStatus, aiProviderRecommendation | registerProvider, listProviders, createAttempt, listAttempts, attachDocument |
| `trustReputation.service.ts` | trustLevel, clampScore, weightedTrustScore, factorImpact, disputePenalty, deliveryFactor, explainScore | upsertTrustScore (entity unique), listTrustScores, addTrustFactor, recordAdjustment, logTrustAudit |
| `experimentation.service.ts` | assignVariant (deterministic hash buckets), conversionRate, liftPercent, significant, recommendRollback, trafficEligible, experimentHealth | createExperiment, listExperiments, addVariant, recordMetric, updateExperimentStatus |
| `governanceRepository.service.ts` | riskScore (likelihood×impact 1-25), riskLevel, checklistProgress, policyVersion, validateMetadata, radarRingApproval, complianceSummary | createMetadataSchema, listMetadataSchemas, createPolicy, listPolicies, createSop, listSops, createChecklist, listChecklists, createRisk, listRisks, addRadarEntry, listRadar |

## 3. Backend — controllers + routes (10 NEW pairs) + mounts in `routes/index.ts`

| Mount prefix | Controller | Routes |
|---|---|---|
| `/search-intelligence` | `searchIntelligence.controller.ts` | POST/GET /index, POST /synonyms, /suggestions, /saved, /analytics |
| `/consent-center` | `consentPrivacy.controller.ts` | POST/GET /consents, POST /consent-versions, POST/GET /privacy-requests |
| `/calendar` | `schedulingCalendar.controller.ts` | POST/GET /resources, /availability, POST /recurring, POST/GET /syncs |
| `/forms-builder` | `formsBuilder.controller.ts` | POST/GET /templates, POST /forms/from-template |
| `/secrets` | `secretsKeyManagement.controller.ts` | POST/GET /secrets, /keys, /certificates, /rotation-policies (SUPER_ADMIN/ADMIN) |
| `/finops` | `finOps.controller.ts` | POST/GET /costs, POST /forecasts, /budget-alerts (ADMIN/SUPER_ADMIN) |
| `/identity-verification` | `identityVerification.controller.ts` | POST/GET /providers, /attempts, POST /documents |
| `/trust-reputation` | `trustReputation.controller.ts` | POST/GET /scores, POST /factors, /adjustments, /audit |
| `/experiments` | `experimentation.controller.ts` | POST/GET /experiments, POST /variants, /metrics, PATCH /experiments/:id/status |
| `/governance-repository` | `governanceRepository.controller.ts` | POST/GET /metadata-schemas, /policies, /sops, /checklists, /risks, /technology-radar (writes ADMIN/SUPER_ADMIN) |

All behind `authenticate`, zod-validated, standard `{ success, data, meta }` envelope.

## 4. Frontend — 10 deep-UI managers + 10 route pages

Each manager: real API wiring (wmpc_access_token), create-forms posting real records, rendered lists, documentation panels naming exact models/fields, and client-side mirrors of the pure helpers kept 1:1 with the backend services (verified by the test suite).

| Component | Page | Live API wiring |
|---|---|---|
| `searchIntelligence/SearchIntelligenceManager.tsx` | `/search-intelligence` | index list + create, hybrid ranking demo, spell-check |
| `consentPrivacy/ConsentCenter.tsx` | `/consent-center` | consents list + grant/revoke, privacy requests |
| `schedulingCalendar/CalendarPlatform.tsx` | `/calendar` | resources + availability + syncs, free-slot finder, capacity |
| `formsBuilder/FormBuilder.tsx` | `/forms-builder` | templates + AI-generated fields, live field validation |
| `secretsKeyManagement/SecretsManager.tsx` | `/secrets` | secrets + keys + certificates + rotation policies |
| `finOps/FinOpsDashboard.tsx` | `/finops` | cost items + forecast + budget gauge + CAC/ROI |
| `identityVerification/IdentityVerificationMarketplace.tsx` | `/identity-verification` | providers + ranking + failover chain + attempts |
| `trustReputation/TrustReputationCenter.tsx` | `/trust-reputation` | scores + weighted factors + delivery factor live calc |
| `experimentation/ExperimentationCenter.tsx` | `/experiments` | experiments + variant assignment + lift/significance/rollback |
| `governanceRepository/GovernanceRepository.tsx` | `/governance-repository` | schemas + policies + risks + radar + SOPs/checklists |

## 5. Tests

| File | Action | Why |
|---|---|---|
| `backend/tests/session19Expanded.test.ts` | **NEW** | 53 pure-helper tests covering all ten Steps 171–180 against actual service exports (no DB): query normalization/synonyms/spell-check/ranking/CTR/autocomplete; consent state machine/validity/summary; conflict/free-slot/recurrence/capacity/timezone; submission/conditional/field validation/multi-step/AI forms; encrypt-decrypt roundtrip + wrong-key failure/API keys/rotation/certificates/policy compliance; category totals/forecast/budget/CAC/ROI/margin; provider scoring/best/failover/cost optimization/verification/AI recommendation; trust levels/clamping/weighted/deltas/penalties/explainability; variant bucketing/lift/significance/rollback/traffic/health; risk scoring/checklist progress/policy versions/metadata/radar approval/compliance summary. |

## 6. Docs

| File | Action | Why |
|---|---|---|
| `SESSION_19_FOLDER_STRUCTURE.md` | **NEW** | This file — structure + rationale per Global Rules. |
| `SESSION_TRACKER.md` | EDIT | Header status → Session 19 complete; Future Sessions row 19 (487 models / 63 enums, 483 tests). |
| `ARCH_DECISION_LOG.md` | EDIT | Session 19 entry appended. |

## Verification (final)

- `cd backend && npm run build` — tsc ✅
- `cd backend && npm test` — **483 passing (47 files)**, +53 new
- `cd frontend && npm run build` — Next.js build ✅, 114 static pages incl. all 10 new routes
- `npm run typecheck` + `npm run lint` (root orchestrator) ✅ (0 errors)
