# WMPC — Test Report

**Session:** 4 — Marketplace Frontend: Storefront & Vendor Experience (Steps 26–35)
**Date:** 2026-08-03
**Run via:** root `package.json` orchestrator — `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.

---

## Summary

| Gate | Command | Result |
|---|---|---|
| Lint | `npm run lint` | ✅ PASS (exit 0; 1 pre-existing non-blocking warning) |
| Type check | `npm run typecheck` | ✅ PASS (exit 0, both apps) |
| Unit tests | `npm test` | ✅ PASS — **51 / 51 tests, 10 files** |
| Build | `npm run build` | ✅ PASS (backend `tsc` + frontend `next build`) |

---

## Unit tests (backend, Vitest)

| File | Tests | Covers |
|---|---|---|
| `tests/storefront.test.ts` | 12 | `computeWeight` (positivity, rating/sales reward, clamping), `weightedShuffle` (permutation, empty/single, distribution bias, randomness preserved), `validateHomepageConfig` (accept/reject + 400 shape) |
| `tests/vendorStore.test.ts` | 8 | 12 mandatory categories, category validation, defaults population, DELIVERY location seam, `buildStoreSettings` backfill/merge/forward-compat/malformed-input |
| `tests/financialOverview.test.ts` | 6 | `deriveFinancialMetrics` (net revenue, AOV, refund rate, divide-by-zero guard, rounding), `assertAdmin` RBAC (allow ADMIN/SUPER_ADMIN, reject others with 403) |
| `tests/shippingZone.test.ts` | 7 | `validateShippingZone` contract + optimistic-allow seam + Session 10 note; `composeOrderNotes` gift-card/location seam (null, note-only, combined, seams-only) |
| `tests/imageSearch.test.ts` | 4 | (Session 3, regression) perceptual hash Hamming distance |
| `tests/subscription-shipment.test.ts` | 3 | (Session 3, regression) billing cycles + route optimisation |
| `tests/twoFactor.test.ts` | 4 | (Session 3, regression) TOTP |
| `tests/pagination.test.ts` | 4 | (Session 3, regression) pagination helpers |
| `tests/qr.test.ts` | 2 | (Session 3, regression) QR generation |
| `tests/health.test.ts` | 1 | (Session 1, regression) health envelope |

**New Session 4 tests: 33** (storefront 12 + vendorStore 8 + financialOverview 6 + shippingZone 7). Pre-existing: 18. Total: 51.

### Notes on test design
- Pure-helper pattern: domain logic (weights, shuffle, store-settings backfill, financial derivation, order-note composition, shipping-zone contract) lives in exported pure functions and is unit-tested without a database — matching the Sessions 1–3 approach and the sandbox constraint of no live Postgres.
- The weighted-shuffle distribution tests were made **statistically robust** (average-position comparison across 200 runs; moderate weight gaps with 300-run position spreads) to avoid flakiness at probability boundaries.

---

## Build verification

- **Backend:** `tsc` compiles cleanly to `dist/` (ESM, NodeNext). 51 models / 36 enums; all new routes mount under `/api/v1`.
- **Frontend:** `next build` succeeds. New routes prerendered: `/store`, `/cart`, `/checkout`, `/vendor`; enriched `/products`, `/products/[id]`, `/dashboard/admin`, `/dashboard/super-admin`.

---

## Lint note

The repo previously had **no ESLint config in either app** (pre-existing breakage). Session 4 added `backend/eslint.config.mjs` (flat config, `typescript-eslint`) and `frontend/.eslintrc.json` (`next/core-web-vitals`), so `npm run lint` now passes. The single remaining message is a pre-existing **warning** (not an error) about the custom font in `layout.tsx`, which does not fail the gate.

---

## Reproduction

```
# from repo root
npm install --prefix backend
npm install --prefix frontend
# generate Prisma client (sandbox):
node backend/scripts/stub-engine-server.mjs 5555 &
PRISMA_ENGINES_MIRROR=http://127.0.0.1:5555 node backend/scripts/generate-client.mjs
npm run lint && npm run typecheck && npm test && npm run build
```
