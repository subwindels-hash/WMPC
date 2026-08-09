# Session 24 — Part XX Batch 2: Global Readiness Center + Part XX Deep Polish (Steps 261–270) — Folder/File Structure

**Global Rule Compliance:** structure shown before code. Steps 261–270 vertical slices were delivered in Session 21; this session is (a) the **Global Readiness cross-cutting center** (the "Global Readiness" in the Part XX title) and (b) **Batch 2 deep polish** of the 10 Part XX managers.

## 1. Backend — Prisma schema (additive, 591 → 592 models)

| Model | Purpose |
|---|---|
| `GlobalReadinessScore` (period unique, dimension_scores JSON of the 10 Part XX dimensions, overall Decimal, status READY/PARTIAL/NOT_READY, computed_at) | Persists the combined global-readiness score per period |

Schema valid via WASM parser ✅ (stub-engine), client generated.

## 2. Backend — service + controller + routes

| File | Action | Key functions |
|---|---|---|
| `backend/src/services/globalReadiness.service.ts` | NEW | Pure: `READINESS_DIMENSIONS` (10), `globalReadinessScore` (overall avg, status READY≥90/PARTIAL≥70/NOT_READY, weakest/strongest), `globalCoverage` (pct/supported/missing), `crossCuttingGap` (missing standards), `certificationReadiness` (certified/pending/pct), `weakestLinkGate` (min 70 per dimension). Prisma: `upsertReadinessScore` (period unique), `listReadinessScores`. |
| `backend/src/controllers/globalReadiness.controller.ts` + `routes/globalReadiness.routes.ts` + mount | NEW | `/global-readiness` (POST/GET scores; write ADMIN/SUPER_ADMIN) |

## 3. Frontend

| File | Action | Why |
|---|---|---|
| `frontend/src/components/globalReadiness/GlobalReadinessCenter.tsx` + `app/global-readiness/page.tsx` | NEW | 10 editable dimension scores with per-dimension bars, overall gauge + status + weakest/strongest, global coverage (languages 12 / countries 54 / gateways 5), weakest-link gate, saved-score history |
| **10 Part XX managers** — `dataMesh`, `reliabilityPlatform`, `accessibilityFramework`, `i18nPlatform`, `esgIntelligence`, `decisionManagement`, `documentationArchitecture`, `certificationFramework`, `maturityModel`, `governanceCharter` | EDIT (Batch 2) | Each gains a deep-polish panel: data product catalog + contract compliance · RCA table + budget consumption · WCAG rule checklist + color-blind check · translation memory match + job progress · carbon goals + supplier ESG · decision tree walk + domain coverage · volume coverage + topic router · certification checklist + evidence · dimension levels + gap plan · bodies table + quorum demo |

## 4. Tests + Docs

| File | Action | Why |
|---|---|---|
| `backend/tests/session24Expanded.test.ts` | NEW | 4 pure tests: 10-dimension coverage, globalReadinessScore (overall/status/weakest/strongest incl. empty + thresholds), globalCoverage + crossCuttingGap, certificationReadiness + weakestLinkGate |
| `GLOBAL_READINESS.md` | NEW | Scoring model, gates, API, current state |
| `SESSION_24_FOLDER_STRUCTURE.md` | NEW | This file |
| `SESSION_TRACKER.md` / `ARCH_DECISION_LOG.md` / `TEST_REPORT.md` | EDIT | Session 24 entries |

## Verification (final)

- `cd backend && npm run build` — tsc ✅
- `cd backend && npm test` — **580 passing (52 files)**, +4 new
- `cd frontend && npm run build` — Next build ✅ (149 static pages incl. `/global-readiness`)
- `npm run typecheck` + `npm run lint` (root) ✅
