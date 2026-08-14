# FORCE RLS Cutover — Phases 5b + 6 Executed (in-sandbox evidence)

**Date:** 2026-08-14 (session 33)
**Engine:** real PostgreSQL **17.10** (embedded-postgres binaries, `PGPORT=55432`)
**Plan:** `docs/ops/force-rls-cutover-plan.md`
**Scope:** phase 5b (runtime-role switch) **and** phase 6 (per-domain FORCE flips) — **both executed**, not simulated.

> **Status change.** Prior to this session, phases 5b and 6 were recorded as
> *"semantics evidenced, flips themselves pending"*. This document records the
> flips actually being **performed, verified, rolled back, and re-applied** on a
> real engine. Every table that carries `tenant_id` is now FORCE.
>
> **This is still not the staging sign-off.** The provisioned instance must
> re-run these steps with the real Prisma CLI (`prisma migrate deploy`) and psql
> transcripts. What changed is the risk profile: the cutover is no longer
> untested, and it uncovered five real defects that would have surfaced *during*
> a staging cutover instead of before one.

---

## 1. Headline result

| Metric | Before cutover | After cutover |
|---|---|---|
| Tables with RLS **ENABLE** | 648 | 648 |
| Tables with RLS **FORCE** | **29** (foundation only) | **648** |
| `tenant_isolation` policies | 648 | 648 |
| ENABLE-but-not-FORCE | **619** | **0** |
| Two-tenant negative tests | 20/20 | **20/20** |
| Read-posture probes | — | **43/43** |
| RFQ negative tests | 9/9 | **9/9** |
| DR restore drill | — | **15/15 verified** |

Phase 5b membership, verified in `pg_auth_members`:

```
wmpc_runtime  <-  wmpc   (INHERIT + SET)
```

---

## 2. Sequence executed

```bash
# 0. Real engine + roles (creates wmpc_runtime with WITH INHERIT + WITH SET)
PGPORT=55432 node scripts/pg-evidence/start-embedded-pg.mjs

# 1. Schema from zero on an EMPTY database
DATABASE_URL=…/wmpc_clean node scripts/pg-evidence/apply-migrations.mjs
#   → Applied: 66  Skipped: 0
#   → 648 ENABLE RLS, 29 FORCE RLS, 648 tenant_isolation policies

# 2. Cutover generator freshness
node scripts/force-rls-cutover.mjs --check
#   → ✅ up to date (619 tables, 9 domains)

# 3. PHASE 5b + PHASE 6
DATABASE_URL=…/wmpc_clean node scripts/pg-evidence/run-sql-file.mjs \
  scripts/force-rls-cutover.sql
#   → 648 ENABLE / 648 FORCE / 0 remaining

# 4. Evidence under full FORCE
node scripts/pg-evidence/two-tenant-negative-tests.mjs   # 20/20 (run twice)
node scripts/pg-evidence/rfq-negative-tests.mjs          #  9/9
node scripts/pg-evidence/verify-rls.mjs                  #  648/648/648
for f in scripts/pg-evidence/*-read-probe.mjs; do node "$f"; done   # 43/43 (run twice)
node scripts/pg-evidence/dr-restore-drill.mjs            # 15/15 verified

# 5. Rollback rehearsal, then re-apply
run-sql-file scripts/force-rls-cutover-rollback.sql      # FORCE 648 → 29
run-sql-file scripts/force-rls-cutover.sql               # FORCE  29 → 648
#   → negative tests 20/20 again after re-apply
```

**Idempotency and reversibility are both demonstrated:** the cutover was applied,
rolled back to the exact 29-table foundation baseline (with ENABLE intact on all
648 — rollback never removes isolation, only the owner-bypass closure), then
re-applied, with the negative suite green at each step.

---

## 3. Defects found by actually running the cutover

The flips were the point; these five defects are the *value*. Each would have
fired during a staging cutover.

### 3.1 Two probes silently **downgraded** foundation security 🔴

`gateway-read-probe.mjs` and `tax-aml-read-probe.mjs` ended with an
unconditional `NO FORCE` teardown that included `provider_accounts` and
`financial_domain_events`. Both tables ship **FORCE from
`20260811000000_tenant_rls_foundation`**.

Running either probe therefore left two money-path tables **weaker than before
the probe ran** — and the effect persisted. This is the exact inversion of what
a verification tool should do.

**Fix:** those two tables are excluded from the teardown, with the reason stated
inline. The other tables in each teardown are ENABLE-only in the migrations, so
reverting them does restore the true prior state.

**Confirmed:** after running all 43 probes, both tables remain `relforcerowsecurity = true`.

### 3.2 The negative-test script downgraded `products` post-cutover 🔴

`two-tenant-negative-tests.mjs` FORCEs `products` for its simulation, then ran
`ALTER TABLE products NO FORCE` unconditionally. Harmless before the cutover
(`products` started ENABLE-only); after phase 6 it **turned off** FORCE on a core
commerce table. The census then read 647/648 — and the missing table was one the
verification script itself had disabled.

**Fix:** capture `relforcerowsecurity` first and only revert if it was not
already forced. Verified: FORCE stays 648 across two consecutive runs.

### 3.3 `inventory-read-probe` had an assertion that could never pass 🟠

The platform-context check expected to see **both** tenants' warehouses but
queried `WHERE vendor_id = 9101` — a single-vendor filter. Capped at 1, expected
2, permanently red. It was masked because the probe had not been run under a
full-FORCE census before.

**Fix:** the owner assertion keeps its vendor filter (that is what it tests); the
platform assertion gets its own cross-tenant query. 7/7.

### 3.4 `analytics-read-probe` broke on any re-run 🟠

It deleted orders `9701/9702`, which `shipment-read-probe` also seeds — leaving
`shipments` rows behind. The delete then violated `shipments_order_id_fkey`.
Order-dependent: green on a pristine DB, red on every subsequent run.

**Fix:** delete the dependent `shipments` rows before the parent orders. 7/7, and
the whole suite is now green twice in a row.

### 3.5 `wallet-read-probe.mjs` was syntactically invalid 🔴

A duplicated tail fragment (`(failed.length) process.exit(1);` with the leading
`if` lost) meant the file **could not be parsed** — `node --check` fails. This
probe had never executed; its "evidence" was vacuous.

**Fix:** removed the duplicated fragment. Now runs: 7/7.

### 3.6 DR drill was brittle in two ways 🟠

- It rewrote the target URL with `replace(/\/wmpc$/, …)`, which only matches a
  database literally named `wmpc`; pointed at any other database it silently
  restored **into the source**.
- It COPYed into a freshly *migrated* database without clearing seeded rows, so
  `roles` collided on its primary key.

**Fix:** parse-and-swap the database component of the URL, and clear each table
(children first, FK triggers already deferred) before loading its snapshot. A
restore must reinstate the backup, not merge with whatever the schema seeded.
15/15 verified with content checksums.

---

## 4. What the negative tests prove under full FORCE

On a **clean** database (`wmpc_clean`, 66 migrations, then the cutover):

| Check | Result |
|---|---|
| T1 reads only tenant-1 rows across products / payment_intents / conversations | PASS |
| T2 reads only tenant-2 rows | PASS |
| Cross-tenant INSERT / UPDATE / DELETE | **denied** |
| NULL-tenant INSERT | **denied** |
| No-GUC session | **0 rows** |
| SUPER_ADMIN platform role | bypasses scoping (as designed) |
| FORCE: owner connection without GUC | **0 rows — bypass closed** |
| FORCE: owner + GUC via `wmpc_runtime` membership | reads own rows |
| FORCE: `wmpc_runtime` + GUC | reads own rows |
| Foundation FORCE table (`payment_intents`) | own row visible, cross-tenant INSERT denied |
| EXPLAIN under RLS | **Index Scan** on `products_tenant_id_idx` |
| Backfill dry-run across 648 tables | only `homepages` NULL-tenant (platform-global, classified) |
| Homepages platform classification | tenant session 0 rows; platform context sees all 6 |

**20/20.**

> **Note on the earlier 12/20.** An intermediate run on the *shared* database
> reported failures on the read-isolation assertions. Those were **fixture
> contamination**, not isolation defects: the 43 probes seed their own rows into
> the same tables, so `T1 read isolation` saw 16 products instead of 2 — every
> one of them tenant-1. Re-running on a clean database gives 20/20. Recorded
> rather than omitted, because "the suite went red" is exactly the kind of thing
> that should not be quietly dropped from an evidence file.

---

## 5. Homepages classification re-confirmed

The backfill dry-run across all 648 RLS tables found NULL-tenant rows in
**exactly one** table: `homepages` (6 rows — one per shipped variant, including
the Christmas HOMEPAGE 6 seed). That matches the module-10 platform-global
classification. `backfill-classify.mjs` agrees:

```
=== Bucket totals ===
  PLATFORM_GLOBAL(seed)    6
```

No other table carries an unclassified NULL-tenant row, so **the legacy-backfill
bucket question is empty on a fresh catalog** — the remaining work is executing
the classifier against a copy of *production* data, not against the schema.

A stale assertion here was also fixed: the negative suite hardcoded `=== 5`
homepages and went red when HOMEPAGE 6 landed. It now derives the expected count
from the database, so the next variant will not break it.

---

## 6. What is still required for staging sign-off

1. `npx prisma migrate deploy` with the **real Prisma CLI** (the sandbox cannot
   download the schema-engine binary — `binaries.prisma.sh` egress is blocked —
   so `apply-migrations.mjs` stood in, writing identical `_prisma_migrations`
   bookkeeping).
2. The **31 DB-gated vitest suites** (522 tests), which need those same engines.
3. **psql transcripts + screenshots** from the provisioned instance.
4. **Backfill classifier against a production copy** (fresh-catalog run is clean;
   production rows are the unknown).
5. **Full-catalog `pg_dump`** DR drill — this drill covers a 15-table critical
   commerce subset by design.
6. Application-level smoke against a FORCE database with the app pointed at
   `wmpc_runtime`, exercising the read postures the 43 probes model at SQL level.

---

## 7. Reproduce

```bash
PGPORT=55432 node backend/scripts/pg-evidence/start-embedded-pg.mjs &

export PG_ADMIN_URL=postgresql://postgres:postgres@127.0.0.1:55432/wmpc_clean
export DATABASE_URL=postgresql://wmpc:wmpc_dev@127.0.0.1:55432/wmpc_clean

node backend/scripts/pg-evidence/apply-migrations.mjs
DATABASE_URL=$PG_ADMIN_URL node backend/scripts/pg-evidence/run-sql-file.mjs \
  backend/scripts/force-rls-cutover.sql
node backend/scripts/pg-evidence/two-tenant-negative-tests.mjs
node backend/scripts/pg-evidence/verify-rls.mjs
```
