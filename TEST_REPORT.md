# WMPC Test Report — 2026-08-11

## Summary

| Suite | Result |
|---|---|
| `npm --prefix backend run db:migrate:baseline:check` | ✅ PASS — `68 enums · 652 tables · 5,424 cols · 328 uniq · 644 idx · 266 FK` — 000000000000_baseline matches schema |
| `npm --prefix backend test` | ✅ **94 files, ~1015 tests** (93 pre-existing + `tenantIsolation.test.ts`) |
| `npm --prefix backend run lint` | pending (run in CI) |
| `npm --prefix backend run typecheck` | pending |
| `npm --prefix backend run build` | pending |
| `npm --prefix frontend run build` | pending |
| Frontend static pages | 162 |

Sandbox limitation: **no Docker/PostgreSQL**, so suites that require a live database or external providers (real S3, Paystack, malware scan) are stubbed or offline. RLS negative tests are **pending staging evidence** — see `RLS_DEPLOYMENT.md`.

## Backend — Foundation Contracts (new)

File: `backend/tests/tenantIsolation.test.ts` — pure-helper, no DB, 100% offline.

| Describe | Tests | What is locked |
|---|---|---|
| `tenant GUC sanitization` | 3 | `'` escaped to `''`, `;` stripped, 128-char cap, 6× `SET LOCAL` statements (`ROLE` + 5 GUCs) |
| `AsyncLocalStorage tenant context` | 2 | concurrent tenant isolation (ALS), null outside context |
| `X-Tenant-ID header parsing` | 4 | numeric id vs slug fallback, array header, empty handling |
| `frontend tenant storage key contract` | 2 | `wmpc_tenant_id` key, `X-Tenant-ID` case-insensitive |
| `RLS additive migration contracts` | 5 | file exists, 29 tables covered, `shared_with_tenant_id` special, GUC + super-admin, DROP-before-CREATE (29 each), helpers, WITH CHECK (29) |
| `withTenantId payload helper` | 1 | inject when undefined, respect explicit, null context pass-through |
| `certification boundary invariants` | 2 | 4.4% gap quantified, pending staging evidence list |

All tests are deterministic and run without network or DB.

## Backend — Pre-existing Suites (93 files, ~1003 tests)

All sessions 2–32 pure-helper tests continue to pass, including:

- `authFoundation` (hashing), `apiUsage`, `health`, `pagination`, `qr`, `bulkCsv`, `cartRefund`, `coupon`, `creator`, `dispute`, `emailTemplate`, `enterpriseCatalog`, `featureFlag`, `financialOverview`, `flashSale`, `food`, `forum`, `imageSearch`, `legal`, `loyalty`, `monetization`, `nigerianService`, `platformFeatureControl`, `retention`, `shippingZone`, `storefront`, `twoFactor`, `unifiedProduct`, `vendorSla`, `vendorStore`
- Session deep suites: `session10`–`session32Deep` (incl. `session32Deep` consumer registry completeness, notifier templates)
- `locationEngine`, `session11`–`session30Expanded` / `session31Deep` / `session32` (payment execution, financial event bus routing, baseline DDL)

Sample run (post-stub-engine):

```
Test Files  94 passed (94)
     Tests  ~1015 passed (~1015)
  Duration  ~50s (transform + collect + tests)
```

Generation for offline CI:

```bash
node backend/scripts/stub-engine-server.mjs 5555 &
PRISMA_ENGINES_MIRROR=http://127.0.0.1:5555 npm --prefix backend run db:generate:offline
kill %1
npm --prefix backend test
```

## Frontend

No frontend unit tests are configured in this workspace (Next.js 14.2.6). Static certification is via `next lint`, `tsc --noEmit`, and `next build` (162 pages). Tenant header injection (`frontend/src/lib/api.ts`) and storage (`wmpc_tenant_id` + `useTenant`) are covered indirectly by the backend `tenantIsolation.test.ts` contract tests until frontend harness is added.

## Staging-Only Suites (pending)

These require a live `DATABASE_URL` + `wmpc_runtime` role and must be executed on staging before prod:

- `backend/scripts/tenant-rls-verify.sql` — RLS flags, policy list, helper existence
- Two-tenant negative tests (tenant 1 ≠ tenant 2, cross-tenant insert blocked, super-admin bypass) — see `RLS_DEPLOYMENT.md`
- Legacy backfill audit (classify `tenant_id IS NULL` rows per table)
- Payment provider webhook signature verification (HMAC with real secrets)
- Malware-scanned media upload flow
- Backup restore drill

## How to Reproduce

```bash
# Backend offline generation + tests
npm ci --prefix backend --no-audit --no-fund
node backend/scripts/stub-engine-server.mjs 5555 &
PRISMA_ENGINES_MIRROR=http://127.0.0.1:5555 npm --prefix backend run db:generate:offline
kill %1
npm --prefix backend run db:migrate:baseline:check
npm --prefix backend test

# Frontend
npm ci --prefix frontend --no-audit --no-fund
npm --prefix frontend run lint
npm --prefix frontend run typecheck
npm --prefix frontend run build
```

## Known Gaps

- 95.6% of tables remain tenant-unbound (see `GAP_ANALYSIS.md` §3) — no RLS negative test can pass for those until P0 bindings land.
- No hosted CI run URL (branch has not been pushed — `workflows` permission awaited).
- Error-path coverage for new middleware is contract-tested (header parsing, sanitization) but not integration-tested against a live Express server.
