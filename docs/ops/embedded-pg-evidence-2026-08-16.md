# Embedded-PostgreSQL Evidence — Parts XVI/XXI + full suite under FORCE (2026-08-16)

**Session:** 42/43 follow-up (module 60/61 verification) · **Branch:** `arena/01a00751-shop`
**Engine:** real PostgreSQL 17.10 via `embedded-postgres` (in-sandbox, port 55432)

## What was verified

The Parts XVI & XXI proper implementation (migration
`20260815100000_parts_xvi_xxi_commerce`: `commerce_assistant_sessions`,
`commerce_assistant_messages`, `similar_products`,
`frequently_purchased_withs`) against a real database — the offline suite
cannot exercise SQL/RLS.

## 1. Fresh-DB migration run

```
DATABASE_URL=…/wmpc node scripts/pg-evidence/apply-migrations.mjs
Applied: 77  Skipped: 0
RLS state: 685 tables ENABLE RLS, 29 FORCE RLS, 685 tenant_isolation policies, 705 public tables
```

The new migration applies cleanly **last in the chain** (lexicographic
order) — `CREATE TABLE IF NOT EXISTS` + indexes + FKs + the standard
`tenant_isolation` policy on all 4 tables.

## 2. tenant-rls-verify.sql

`verify-rls.mjs` (faithful runner): **831 rows across 13 sections**; census
**685 ENABLE · 29 FORCE · 685 policies · 705 public tables** — the 4 new
tables each carry exactly one `tenant_isolation` policy for `wmpc_runtime`.

## 3. Two-tenant negative tests (evidence DB)

```
node scripts/pg-evidence/two-tenant-negative-tests.mjs   → 20/20 PASS
node scripts/pg-evidence/parts-xvi-xxi-rls-tests.mjs     → 8/9 pre-FORCE
                                                           (FORCE check correctly skipped)
```

New module-specific negative suite (`parts-xvi-xxi-rls-tests.mjs`, added this
session): read isolation on all 4 new tables, cross-tenant INSERT denial
(sessions/similar/frequent), NULL-tenant INSERT denial, no-GUC zero rows,
SUPER_ADMIN bypass.

## 4. FORCE cutover applied

```
force-rls-cutover.sql (regenerated — 656 candidates)
FORCE tables now: 685   (all tenant-bound tables FORCE)
```

Re-run of both negative suites under full FORCE:

```
parts-xvi-xxi-rls-tests.mjs → 11/11 PASS
  (incl. FORCE: no-GUC zero rows — owner bypass closed; GUC-scoped reads own rows)
two-tenant-negative-tests.mjs → 20/20 PASS
```

## 5. FULL backend suite under FORCE (clean suite DB)

A **separate clean database** (`wmpc_suite`) per the established evidence
convention — the negative tests seed `roles(1,'VENDOR')` + tenants into the
evidence DB, which would contaminate the vitest fixtures (all suites insert
`roles(9001/9002/9003, …)` with `ON CONFLICT (id)`; a pre-existing
name-unique `VENDOR` row makes those inserts fail — same fixture-contamination
class recorded in `force-rls-cutover-evidence-2026-08-14.md` §4).

```
wmpc_suite: 77 migrations applied → force-rls-cutover.sql applied (685 FORCE)
WMPC_RUN_DB_TESTS=1 DATABASE_URL=…/wmpc_suite npx vitest run
  Test Files  222 passed (222)
  Tests       2806 passed (2806)
  0 failures
```

**Every DB-gated suite (45 files, incl. the previously-skipped 176 tests)
passes under FORCE RLS with the new tables live** — including the session-36
matrices (e2eCommerceMatrix, productTypeEngine, checkoutEntitlement,
aiProductDiscovery, giftCard*, whatsApp/telegram bridges) and the new
`partsXviXxiCommerce` suite (13 tests).

## 6. Backfill audit classifier (updated)

`flight_airlines` / `flight_routes` carry deterministic platform reference
seed rows (Nigerian airline/route inventory from
`20260815040000_ng_services_completion`) with NULL tenant — the same class as
`homepages`. Added to the `KNOWN_PLATFORM_SEEDS` /
`KNOWN_PLATFORM_NULL_TENANT` allowlists in `backfill-classify.mjs` and
`two-tenant-negative-tests.mjs` with notes. Dry-run now green (only
platform-seed tables NULL-tenant).

## Verdict

The Parts XVI/XXI module is **FORCE-RLS clean on a real database**:
migrations apply, policies hold, isolation proven both directions, and the
entire 2,806-test suite passes under full FORCE. Remaining release blockers
are unchanged operational evidence (provisioned-staging re-run with the real
Prisma CLI, hosted CI activation, provider credentials, compliance sign-offs).
