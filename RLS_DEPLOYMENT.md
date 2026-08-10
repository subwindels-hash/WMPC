# RLS Deployment Guide — Tenant Isolation Foundation (2026-08-11)

## Overview

This guide deploys and verifies the WMPC tenant Row-Level Security foundation. It is additive, idempotent, and preserves the frozen baseline migration `000000000000_baseline`.

- **Additive migration**: `backend/prisma/migrations/20260811000000_tenant_rls_foundation/migration.sql`
- **Coverage**: 29 tables with `tenant_id` / `shared_with_tenant_id` (see `GAP_ANALYSIS.md` §1)
- **Runtime contract**: `SET LOCAL ROLE "wmpc_runtime"` + `SET LOCAL "app.tenant_id" | "app.platform_role"` per request via `backend/src/config/database.ts` + `tenant.middleware.ts` + `databaseContext.middleware.ts`
- **Frontend contract**: `X-Tenant-ID` header from `localStorage.wmpc_tenant_id` (`frontend/src/lib/api.ts` interceptor)

## Prerequisites

- PostgreSQL 15+ with `tenants` table seeded (`SELECT * FROM tenants` returns at least 2 tenants)
- Environment: `DATABASE_URL` points at staging/production; `JWT_*` etc. configured
- Prisma: `npx prisma migrate deploy` is the deploy mechanism (no `migrate dev` in prod)

## Deploy

```bash
# 1) Verify source matches baseline (must pass)
npm --prefix backend run db:migrate:baseline:check
# → ✅ CHECK PASSED — checked-in baseline migration matches the schema.

# 2) Deploy migrations (baseline + additive RLS)
npx --prefix backend prisma migrate deploy
# → 000000000000_baseline ... applied
# → 20260811000000_tenant_rls_foundation ... applied

# If the database predates the baseline (already has WMPC tables),
# mark baseline as applied without re-running:
# npx --prefix backend prisma migrate resolve --applied 000000000000_baseline

# 3) Verify generation (optional offline)
node backend/scripts/stub-engine-server.mjs 5555 &
PRISMA_ENGINES_MIRROR=http://127.0.0.1:5555 npm --prefix backend run db:generate:offline
kill %1
```

## Verify (SQL)

Run the operational checklist in `backend/scripts/tenant-rls-verify.sql` against staging:

```sql
-- RLS enabled + forced on 29 tables
SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class ...

-- One policy per table
SELECT tablename, policyname, roles, cmd FROM pg_policies WHERE policyname='tenant_isolation';

-- Helpers present
SELECT proname FROM pg_proc WHERE proname IN ('app_current_tenant_id','app_is_super_admin');
```

Expected: 29 rows each for RLS and policies; both helpers exist.

## Two-Tenant Negative Tests (must be run by SRE on staging)

```sql
-- Prepare: two tenants (ids 1, 2) with one payment_intent each
INSERT INTO payment_intents (intent_key, tenant_id, amount) VALUES ('WMPC-T1', 1, 100), ('WMPC-T2', 2, 100);

-- Tenant 1 sees only its row
BEGIN; SET LOCAL ROLE "wmpc_runtime"; SET LOCAL "app.tenant_id"='1';
SELECT intent_key FROM payment_intents ORDER BY intent_key; -- expect WMPC-T1 only
RESET ROLE; ROLLBACK;

-- Tenant 2 cannot see tenant 1
BEGIN; SET LOCAL ROLE "wmpc_runtime"; SET LOCAL "app.tenant_id"='2';
SELECT * FROM payment_intents WHERE tenant_id=1; -- expect 0 rows
RESET ROLE; ROLLBACK;

-- Cross-tenant insert blocked
BEGIN; SET LOCAL ROLE "wmpc_runtime"; SET LOCAL "app.tenant_id"='1';
INSERT INTO payment_intents (intent_key, tenant_id, amount) VALUES ('WMPC-CROSS', 2, 50); -- expect error
ROLLBACK;

-- Super-admin sees all
BEGIN; SET LOCAL ROLE "wmpc_runtime"; SET LOCAL "app.platform_role"='SUPER_ADMIN';
SELECT count(*) FROM payment_intents; -- expect 2
RESET ROLE; ROLLBACK;
```

All four must pass before certification. Sandbox limitation: **no Docker/PG in current environment**, so this evidence is **pending** — do not claim production certification.

## Application Wiring

### Backend
- Request → `tenantMiddleware` (resolves `X-Tenant-ID` or subdomain, validates tenant is ACTIVE, attaches `req.tenant`/`req.tenantId`)
- → `databaseContextMiddleware` (`AsyncLocalStorage.run(ctx)`)
- → route handlers → `withTenantContext(ctx, tx => ...)` which issues `SET LOCAL ROLE` + GUCs inside an interactive transaction
- Services use `withTenantId(data)` to stamp new rows and `getCurrentTenantId()` for reads where applicable

### Frontend
- Tenant selected in UI via `useTenant()` / `setSelectedTenantId()` (`frontend/src/lib/tenantStorage.ts`)
- Every `api` (axios) request injects `X-Tenant-ID` from `localStorage.wmpc_tenant_id`
- No tenant_id in JSON bodies is trusted for authorization (header is authority)

## Rollback

```sql
-- Disable RLS and drop policies (preserves data)
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT tablename FROM pg_policies WHERE policyname='tenant_isolation' LOOP
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', r.tablename);
    EXECUTE format('ALTER TABLE %I DISABLE ROW LEVEL SECURITY', r.tablename);
  END LOOP;
END $$;

DROP FUNCTION IF EXISTS app_current_tenant_id();
DROP FUNCTION IF EXISTS app_is_super_admin();
DROP VIEW IF EXISTS rls_tenant_coverage;
```

Then redeploy without the additive migration:

```bash
npx --prefix backend prisma migrate resolve --rolled-back 20260811000000_tenant_rls_foundation
```

## Observability

- RLS violations surface as `42501 insufficient_privilege` or silent 0-row results (SELECT) and `new row violates row-level security policy` (INSERT). Log these at the error handler and alert on spikes.
- After deploy, run `EXPLAIN (ANALYZE, BUFFERS)` on tenant-scoped queries to verify `Index Scan using ... tenant_id` is chosen (indexes already exist per schema: `@@index([tenant_id, ...])`).

## Known Limitations

- 29 / 652 tables isolated (4.4%). Cross-tenant writes on the remaining 623 tables are **not** RLS-protected until P0 commerce bindings land (see `GAP_ANALYSIS.md` §3).
- Baseline `db:migrate:baseline:check` still passes because this migration is pure SQL (no schema change). Future additive `tenant_id` columns **will** cause the check to fail until the baseline is intentionally regenerated — owner approval required.
- No S3/R2, no live payment provider, no malware scanner — those integrations remain stubbed.

## References

- Migration SQL: `backend/prisma/migrations/20260811000000_tenant_rls_foundation/migration.sql`
- Runtime: `backend/src/config/database.ts`, `backend/src/middleware/tenant.middleware.ts`, `backend/src/middleware/databaseContext.middleware.ts`, `backend/src/index.ts`
- Operational SQL: `backend/scripts/tenant-rls-verify.sql`
- Tests: `backend/tests/tenantIsolation.test.ts`
