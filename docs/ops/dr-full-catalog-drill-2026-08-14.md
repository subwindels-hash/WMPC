# Full-catalog DR restore drill — 667/667 tables

**Date:** 2026-08-14
**Engine:** PostgreSQL 17.10 (embedded binaries, no Docker, no egress)
**Source DB:** `wmpc_clean` (66/66 migrations + FORCE-RLS cutover, 648/648)
**Command:**

```bash
DATABASE_URL=postgresql://wmpc:wmpc_dev@127.0.0.1:55432/wmpc_clean \
PG_ADMIN_URL=postgresql://postgres:postgres@127.0.0.1:55432/postgres \
  node scripts/pg-evidence/dr-restore-drill.mjs --all-tables
```

**Result: `=== DRILL PASSED: 667/667 tables verified ===`**

---

## 1. What this closes

`PRODUCTION_READINESS.md` recorded the full-catalog DR drill as
**infrastructure-blocked**, on the basis that full dumps need `pg_dump` on
staging. Only the 15-table critical-commerce subset was exercised.

That blocker was **half-true, and the half that was false mattered.**
`pg_dump`/`pg_restore` genuinely are unavailable here — verified, not assumed:

```
$ which pg_dump pg_restore psql      # → nothing
$ ls node_modules/@embedded-postgres/linux-x64/native/bin/
initdb  pg_ctl  postgres
```

The embedded package ships three server binaries and no client tools. But the
drill never needed them. It already used **server-side `COPY … TO`**, which is
executed by the database process itself. Server-side COPY needs no client
tooling at all, so the full catalog can be proven anywhere the database runs.
The blocker was a property of the chosen tool, not of the environment.

## 2. Scope

| Mode | Tables | Use |
|---|---|---|
| default | 15 | Critical commerce subset — identity, catalog, money, orders, RFQ |
| `--all-tables` | **667** | Every base table in `public`, FK-ordered |

667 = 668 public tables − 1 (`_prisma_migrations`, re-created by the migration
runner during restore and therefore excluded by design).

## 3. FK-dependency ordering

Tables are discovered from the catalog and topologically sorted (Kahn) over the
FK graph so parents load before children. Observed backup order confirms it:

```
BACKUP  roles          …
BACKUP  tenants        …
BACKUP  users          …      ← after roles + tenants
BACKUP  products       …      ← after users
BACKUP  digital_products …    ← after products
```

Two deliberate decisions:

- **Self-references are ignored.** A row pointing at its own table cannot
  constrain *table*-level ordering, and treating it as a cycle would strand
  the table.
- **Genuine cycles are appended, never dropped.** Silently omitting a table
  from a DR drill is the worst available failure mode: the drill would report
  success while quietly not covering the data. Cyclic tables are logged and
  placed last. This catalog has none.

## 4. Verification is content equality, not row counts

Each table is verified twice: row count, **and** a sha256 checksum of the
re-dumped CSV compared against the original backup. A restore that produced the
right number of wrong rows fails.

Seeded fixture data (2 tenants, 2 roles, 2 users, 1 product, plus the 6
platform homepage seeds) survived the round trip:

```
VERIFY  roles       OK (rows=2, checksum match)
VERIFY  tenants     OK (rows=2, checksum match)
VERIFY  users       OK (rows=2, checksum match)
VERIFY  products    OK (rows=1, checksum match)
VERIFY  homepages   OK (rows=6, checksum match)
```

An earlier pass ran against an empty catalog (all `rows=0`). That is a weak
proof — checksums of empty files match trivially — so the drill was re-run with
real rows before being recorded here.

## 5. Latent bug found and fixed

The admin connection was built as:

```js
adminUrl.replace(/\/postgres$/, '/wmpc')   // hardcoded database name
```

Any source database not literally named `wmpc` was therefore backed up from the
**wrong database**. Against `wmpc_clean` it failed loudly
(`relation "ab_tests" does not exist`) — but a database that merely *had* a
schema would have produced a silent, confidently-reported false pass. Now
derived from `DATABASE_URL`:

```js
const sourceDbName = new URL(sourceUrl).pathname.replace(/^\//, '');
```

## 6. Post-drill state

`verify-rls.mjs` → **648 ENABLE · 648 FORCE · 648 policies · 668 public
tables** — the drill leaves the source posture unchanged. Fixture rows were
removed afterwards; `wmpc_clean` is back to 0 tenants / 0 users / 0 products.

## 7. What is still not proven

This drill restores into a **freshly migrated** database on the **same engine
instance**. It does not prove cross-host restore, PITR/WAL replay, backup
retention, or off-site durability — those need real infrastructure and remain
open in `PRODUCTION_READINESS.md` §4.
