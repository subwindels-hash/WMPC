# WMPC Embedded PostgreSQL Evidence — 2026-08-13 (unfinished-modules execution)

> Second evidence run on a **real PostgreSQL 17.10 server** (embedded-postgres
> npm binaries). This run executes the work produced by the unfinished-modules
> completion batch against the real engine: the marketplace RFQ module's
> migrations + RLS, the FORCE-RLS cutover artifacts (full apply → verify →
> rollback → re-apply cycle), and the analytics-writer schema support.
> **Staging-class evidence, not production certification** — the provisioned
> staging re-run remains the sign-off gate (PRODUCTION_READINESS.md §3).

## 1. Environment

| Item | Value |
|---|---|
| PostgreSQL | **17.10** (x86_64-pc-linux-gnu), real server on 127.0.0.1:5432 |
| Bootstrap | `backend/scripts/pg-evidence/start-embedded-pg.mjs` (NEW — previously the server startup was undocumented ad-hoc) |
| App role | `wmpc` LOGIN CREATEROLE, member of `wmpc_runtime` WITH INHERIT + WITH SET |
| Database | `wmpc` owner `wmpc` |
| Reproduce | `node backend/scripts/pg-evidence/start-embedded-pg.mjs` → `DATABASE_URL=… node backend/scripts/pg-evidence/apply-migrations.mjs` → verify/negative suites below |

## 2. Migration deploy — 62/62 applied on a FRESH database

Includes the new modules: `20260812100000_marketplace_rfq`,
`20260812100100_api_analytics_unique`, the four homepage-variant migrations and
the three homepage-variant seeds.

```
Applied: 62  Skipped (already applied): 0
RLS state: 647 tables ENABLE RLS, 29 FORCE RLS, 647 tenant_isolation policies, 667 public tables
```

**Finding (fixed this run) — RFQ migration drift:** `20260812100000_marketplace_rfq`
failed on a fresh database with `type "RfqStatus" already exists` — the
regenerated baseline already creates the two new enums, so the additive
migration's unconditional `CREATE TYPE` collided (same drift class as the
`animal_livestock_commerce` fix). Fixed with idempotent DO-block enum creation
(`IF NOT EXISTS (SELECT 1 FROM pg_type …)`); the table DDL was also aligned
byte-for-byte with the baseline generator output (incl. `matched_vendors NOT
NULL DEFAULT ARRAY[]::INTEGER[]`). A fresh-database re-run then passed 62/62.

## 3. tenant-rls-verify.sql — executed on real PostgreSQL

```
CENSUS: 647 tables ENABLE RLS · 29 FORCE RLS · 647 tenant_isolation policies · 667 public tables
```

Matches the updated contract (647 tenant-bound tables = 645 + marketplace RFQ pair).

## 4. Two-tenant negative tests — 20/20 PASS (incl. full-FORCE state)

The existing `two-tenant-negative-tests.mjs` suite passes both pre-cutover and
post-cutover. One data-count pin updated: the platform homepage seed now holds
**5 rows** (all five homepage variants) — previously pinned to 1.

## 5. FORCE-RLS cutover — APPLIED on the real engine (full cycle)

Using the generated `scripts/force-rls-cutover.sql` (phase-5b grants for the
`wmpc` role + 618 flips across 9 guardrail-ordered domains):

| Step | Result |
|---|---|
| Apply cutover | ✅ `force-rls-cutover.sql` executed (618 tables) |
| Post-cutover state | **647 FORCE / 0 ENABLE-only** |
| Two-tenant negative tests under full FORCE | **20/20 PASS** |
| Rollback | ✅ `force-rls-cutover-rollback.sql` executed → **29 FORCE / 618 ENABLE** |
| Re-apply | ✅ → **647 FORCE** |

This proves both directions of the generated artifacts on real PostgreSQL and
satisfies the phase-6 semantic evidence for all 647 tenant-bound tables.

## 6. Marketplace RFQ — dedicated two-tenant negative tests (NEW): 9/9 PASS

`scripts/pg-evidence/rfq-negative-tests.mjs` (new) seeds RFQs + quotes for
tenants 1 & 2 and asserts on the FORCE'd database:

```
PASS  RFQ read isolation (T1 sees only its own rows)
PASS  RFQ cross-tenant INSERT denied
PASS  RFQ NULL-tenant INSERT denied
PASS  RFQ cross-tenant UPDATE denied (rowCount=0)
PASS  RFQ cross-tenant DELETE denied (rowCount=0)
PASS  RFQ no-GUC session reads zero rows (FORCE)
PASS  RFQ SUPER_ADMIN bypass reads all rows
PASS  RFQ one-quote-per-vendor unique enforced ((rfq_id, vendor_id))
PASS  RFQ tables are FORCE RLS
```

## 7. Backfill classifier dry-run

`backfill-classify.mjs` across 647 RLS tables: the only NULL-tenant rows are
the **5 `homepages` platform seed rows** (platform-global, module-10
classification — leave NULL). No other unattributed rows on the fresh DB.

## 8. Analytics-writer schema smoke

`api_analytics` `(api_id, period)` unique index verified live: two upserts on
the same period accumulate into a single row (`calls_count = 20`), proving the
idempotent upsert semantics the writer relies on.

## 9. Summary

- 62/62 migrations on a fresh DB (RFQ drift fixed).
- 647 policies verified; full-FORCE cutover applied, negative-tested, rolled
  back and re-applied on the real engine.
- RFQ tables proven isolated under FORCE (9/9).
- Remaining for production sign-off: the same scripts on the **provisioned
  staging instance** + the 31 `describeDb` Prisma-engine suites
  (`WMPC_RUN_DB_TESTS=1`, native-engine egress still blocked in-sandbox).
