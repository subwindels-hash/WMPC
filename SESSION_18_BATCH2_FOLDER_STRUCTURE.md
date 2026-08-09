# Session 18 Batch 2 — Enterprise Operations, Governance & Global Commerce (Steps 161–170) — Folder/File Structure (created/modified)

**Global Rule Compliance:** structure shown before code. Batch 2 = frontend deep polish for the ten Batch 1 domains + the one Batch 1 gap (Procurement Platform HTTP layer) + verification. All additive; no schema changes; no new runtime deps.

## 1. Backend — Procurement Platform HTTP layer (Batch 1 gap fill)

| File | Action | Why |
|---|---|---|
| `backend/src/controllers/procurement.controller.ts` | **NEW** | Step 165 `procurement.service.ts` existed with no controller. Adds: registerSupplier, listSuppliers, createTender, listTenders, submitBid, listBids, evaluateBid, approvePurchase, createContract, listContracts, recordSupplierPerformance, dashboard — each zod-validated, standard `{ success, data }` envelope. |
| `backend/src/routes/procurement.routes.ts` | **NEW** | Auth-protected wiring for all of the above under `/procurement`. |
| `backend/src/routes/index.ts` | EDIT | Import + `router.use('/procurement', procurementRoutes)` (the `/procurement` mount was listed as done in Batch 1 but was actually missing). |
| `backend/src/services/logisticsNetwork.service.ts` | EDIT (1 line) | Removed unused `let currentIdx` to clear the single pre-existing ESLint error (`prefer-const`). |

## 2. Frontend — 10 deep-UI manager components (NEW)

All client components follow the established repo pattern: `'use client'`, real API fetch with `wmpc_access_token` from localStorage, create-forms wired to the real Batch 1 endpoints, rendered lists, and documentation panels naming the exact models/fields/pure helpers. Each also embeds a client-side mirror of its domain's pure helpers so the page is usable and demonstrable even with an empty database.

| Component | Step | Live API wiring | Pure-helper mirrors (client-side) |
|---|---|---|---|
| `frontend/src/components/tax/TaxIntelligenceManager.tsx` | 161 | GET/POST `/api/v1/tax/rules` | isInclusivePricing net/tax/gross, reverseChargeApplicable, exemption check, effective-rate |
| `frontend/src/components/financialCrime/FinancialCrimeDashboard.tsx` | 162 | GET/POST `/api/v1/financial-crime/checks`, POST `/aml-monitoring` | transactionRiskScore (amount/currency/freq/cross-border/round thresholds), networkRiskScore weights, sanctions substring matching |
| `frontend/src/components/supplyChain/SupplyChainManager.tsx` | 163 | POST `/api/v1/supply-chain/forecasts`, POST `/optimization` | leadTimeForecast avg/min/max/p95, inventoryOptimization (ceil, safety 1.5), vendorScorecard 30/30/20/20 |
| `frontend/src/components/logistics/LogisticsNetworkManager.tsx` | 164 | GET/POST `/api/v1/logistics/couriers`, POST `/routes` (real 4-stop Lagos waypoints) | etaCalculation, coldChainAlert severity LOW/MEDIUM/HIGH (2–8 °C pharma) |
| `frontend/src/components/procurement/ProcurementPlatformManager.tsx` | 165 | GET/POST `/api/v1/procurement/suppliers\|tenders\|contracts`, POST `/bids` | evaluateBid score/passed/reasons, approvalWorkflow levels |
| `frontend/src/components/government/GovernmentEditionManager.tsx` | 166 | POST `/api/v1/government/procurement`, POST `/public-tenders` | publicRecordsRetention (30-year = 10950 days), accessibilityCompliance score, multiAgencyWorkflow |
| `frontend/src/components/learning/LearningPlatformManager.tsx` | 167 | POST `/api/v1/learning/paths`, POST `/assessments` (real question payload) | learningProgressPct, assessmentScore ≥70, ceCredits, certificationEligibility 80%+passed |
| `frontend/src/components/communityPlatform/CommunityPlatformManager.tsx` | 168 | POST `/api/v1/community-platform/groups`, POST `/events` (+7d virtual webinar) | reputationScore NEWBIE→CONTRIBUTOR→EXPERT→LEADER, badgeEarned, moderationAction warn/remove/ban/feature, eventAttendance |
| `frontend/src/components/dataPlatform/DataPlatformManager.tsx` | 169 | POST `/api/v1/data-platform/lakes`, POST `/etl-jobs` (cron) | etlStatus IDLE/OVERDUE, pipelineHealth, datasetSize (1024-based), selfServiceQuery, dataSharingPermission view/edit |
| `frontend/src/components/integrationGateway/IntegrationGatewayManager.tsx` | 170 | POST `/api/v1/integration-gateway/gateways`, POST `/adrs` | apiGatewayRouting (!!auth), lifecycleStage, cryptoAgility (classic RSA → post-quantum ML-DSA/SLH-DSA), adrStatus |

Every mirror is deliberately kept 1:1 with `backend/src/services/*.service.ts` implementations so the UI demos the same math the API applies (verified by the new test suite).

## 3. Frontend — route pages

| File | Action | Why |
|---|---|---|
| `frontend/src/app/procurement/page.tsx` | **NEW** | Step 165 deep page (was listed as done but missing). |
| `frontend/src/app/tax/page.tsx` | EDIT | Render `TaxIntelligenceManager`, Step 161 deep header. |
| `frontend/src/app/financial-crime/page.tsx` | EDIT | Render `FinancialCrimeDashboard`, Step 162 deep header. |
| `frontend/src/app/supply-chain/page.tsx` | EDIT | Render `SupplyChainManager`, Step 163 deep header. |
| `frontend/src/app/logistics/page.tsx` | EDIT | Render `LogisticsNetworkManager`, Step 164 deep header. |
| `frontend/src/app/government/page.tsx` | EDIT | Render `GovernmentEditionManager`, Step 166 deep header. |
| `frontend/src/app/learning/page.tsx` | EDIT | Render `LearningPlatformManager`, Step 167 deep header. |
| `frontend/src/app/community-platform/page.tsx` | EDIT | Render `CommunityPlatformManager`, Step 168 deep header. |
| `frontend/src/app/data-platform/page.tsx` | EDIT | Render `DataPlatformManager`, Step 169 deep header. |
| `frontend/src/app/integration-gateway/page.tsx` | EDIT | Render `IntegrationGatewayManager`, Step 170 deep header. |

## 4. Tests

| File | Action | Why |
|---|---|---|
| `backend/tests/session18Expanded.test.ts` | **NEW** | 42 pure-helper tests covering all ten Steps 161–170 against the actual service exports (no DB): tax math/reverse charge/exemption/validation, sanctions/PEP/adverse media/transaction risk/network risk, lead-time/inventory/vendor scorecard, route optimization/ETA/cold chain, bid evaluation/approval levels/contract status, multi-agency/records retention/accessibility, progress/assessment/CE credits/eligibility, reputation/badges/moderation/attendance, ETL/pipeline/dataset/self-service query/sharing, gateway routing/lifecycle/pricing/crypto agility/ADR/SDL. |

## 5. Docs

| File | Action | Why |
|---|---|---|
| `SESSION_18_BATCH2_FOLDER_STRUCTURE.md` | **NEW** | This file — structure + rationale per Global Rules. |
| `SESSION_19_PLAN.md` | **NEW** | Session 19 (Steps 171–180) + Session 20 (Steps 181–190) implementation plan, incl. v4.8 AI Customer Care workforce — presented for confirmation, no code yet. |
| `SESSION_TRACKER.md` | EDIT | Header status → Session 18 complete; Future Sessions row 18 added (449 models / 63 enums, 430 tests). |
| `ARCH_DECISION_LOG.md` | EDIT | Session 18 Batch 2 entry appended (below). |

## Verification (final)

- `cd backend && npm run build` — tsc ✅
- `cd backend && npm test` — **430 passing (46 files)**, +42 new
- `cd frontend && npm run build` — Next.js build ✅, all 10 routes + `/procurement` present
- `npm run typecheck` + `npm run lint` (root orchestrator) ✅ (only pre-existing font warning)
