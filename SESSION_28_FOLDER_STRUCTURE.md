# Session 28 — Unified Commerce Product Engine (Step 129 / v4.9 deep polish) — Folder/File Structure

**Global Rule Compliance:** structure shown before code. The 12 product types + extension tables were shipped in Session 14; this session adds the **capability registry + vendor configuration + insights** layer and deep-polish UI. No duplicate commerce systems.

## 1. Backend — Prisma schema (additive, 605 → 608 models)

| Model | Purpose |
|---|---|
| `ProductTypeCapability` | product_type unique — display_name, description, shared_capabilities JSON (17 services), specialized_features JSON, ai_features JSON, affiliate_eligible, is_active — the capability matrix per type |
| `VendorCommerceConfig` | vendor_id + product_type unique — is_enabled, affiliate_enabled, affiliate_commission_pct, affiliate_fixed_commission — per-vendor per-type commerce + affiliate control |
| `CommerceEngineInsight` | period + product_type unique — product_count, orders, gmv — product-type distribution analytics |

Schema valid via WASM parser ✅ (stub-engine), client generated.

## 2. Backend — service + controller + routes

| File | Action | Key functions |
|---|---|---|
| `backend/src/services/unifiedCommerceEngine.service.ts` | NEW | Pure: `PRODUCT_TYPES` (12), `SHARED_FOUNDATION` (17), `AI_COMMERCE_FEATURES` (11 incl. visual similarity), `SPECIALIZED` map, `capabilityMatrix` (shared+specialized+ai+affiliate per type), `affiliateEligible` (INSTALLMENT/COMMUNITY excluded), `commerceTypeValid`, `productTypeDistribution` (count+pct sorted), `sharedFoundationCoverage`, `gmvShare`. Prisma: `seedCapabilities` (12 rows), `listCapabilities`, `upsertVendorConfig`, `listVendorConfigs`, `recordInsight`, `listInsights`. |
| `backend/src/controllers/unifiedCommerceEngine.controller.ts` + `routes/unifiedCommerceEngine.routes.ts` + mount | NEW | `/commerce-engine` — 7 routes (capabilities seed/list/by-type, vendor-configs, insights) |

## 3. Frontend

| File | Action | Why |
|---|---|---|
| `frontend/src/components/unifiedCommerceEngine/UnifiedCommerceEngine.tsx` + `app/commerce-engine/page.tsx` | NEW | 12-type selector grid, shared-foundation strip (17 chips), capability matrix per selected type (shared/specialized/AI + affiliate toggle), distribution + GMV insights, financial-integration note |

## 4. Tests + Docs

| File | Action | Why |
|---|---|---|
| `backend/tests/session28Expanded.test.ts` | NEW | 8 pure tests: 12 types registered + commerceTypeValid, 17-service shared foundation for every type, specialized features per type (course/ticket/booking), affiliateEligible (enabled/disabled/zero commission/INSTALLMENT/COMMUNITY/fixed), capabilityMatrix rejects unknown, distribution pct math, sharedFoundationCoverage, gmvShare |
| `UNIFIED_COMMERCE_ENGINE.md` | NEW | Engine spec: 12 types + extension tables, shared foundation, AI features, affiliate integration, financial reuse |
| `SESSION_28_FOLDER_STRUCTURE.md` | NEW | This file |
| `SESSION_TRACKER.md` / `ARCH_DECISION_LOG.md` / `TEST_REPORT.md` | EDIT | Session 28 entries |

## Verification (final)

- `cd backend && npm run build` — tsc ✅
- `cd backend && npm test` — **617 passing (56 files)**, +8 new
- `cd frontend && npm run build` — Next build ✅ (**152 static pages** incl. `/commerce-engine`)
- `npm run typecheck` + `npm run lint` (root) ✅
