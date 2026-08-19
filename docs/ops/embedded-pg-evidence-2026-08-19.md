# Embedded PostgreSQL evidence — 2026-08-19

Real **PostgreSQL 17.10** (embedded-postgres binaries, no Docker, no external
egress), started with `scripts/pg-evidence/start-embedded-pg.mjs` on port
55432. This run closes the verification gap that had been carried since the
SMM panel and Store Builder shipped: until today, **everything in those two
modules was unit-level only** — no code path had ever touched a database.

## 1. Migrations on an empty database

```
node scripts/pg-evidence/apply-migrations.mjs
→ Applied: 83   Skipped (already applied): 0
→ RLS state: 699 tables ENABLE RLS, 29 FORCE RLS, 699 tenant_isolation policies, 719 public tables
→ MIGRATION RUN COMPLETE
```

All five migrations written during this work applied cleanly on a fresh
database, in order, with the rest of the history:

| Migration | Result |
|---|---|
| `20260819090000_smm_remove_verify_action` | ✅ |
| `20260819120000_smm_panel_engine` | ✅ |
| `20260819140000_visual_store_builder` | ✅ |
| `20260819160000_smm_panel_phase2` | ✅ |
| `20260819180000_visual_builder_phase2` | ✅ |

Post-state verified directly: **719 public tables, 699 with RLS enabled, 699
`tenant_isolation` policies, 83 rows in `_prisma_migrations`** — matching the
census pinned in `tests/tenantRlsMigrationIntegrity.test.ts` exactly.

## 2. Full test suite against the real server

```
WMPC_RUN_DB_TESTS=1 DATABASE_URL=… npx vitest run
→ Test Files  237 passed (237)
→      Tests  3027 passed (3027)
```

**Zero skipped.** The 45 previously-gated suites (176 tests) executed for real
under FORCE RLS, plus the two new suites below. Without the flag the same tree
reports 190 files / 2,313 tests with the DB suites skipped, so both modes are
green.

## 3. New DB integration suites

`tests/smmPanelDb.test.ts` (10 tests) — the SMM order engine against real
money movements:

* wallet debited by exactly the quoted amount, one `SMM-<id>` ledger row;
* replayed idempotency key → same order, **no second debit**;
* per-user rate override actually changes the charge;
* mass order: bad line reported, good lines still charged;
* refund credits once and is idempotent on retry;
* subscription sweep charges one run and an immediate re-run charges nothing;
* favourites round-trip; status sync writes an event trail; avg-time sweep
  leaves thin-sample services NULL.

`tests/visualBuilderDb.test.ts` (14 tests) — the builder lifecycle:

* draft edit provably does **not** change the published tree;
* publish snapshots a version; restore lands in the draft and is itself
  snapshotted;
* a validation blocker (missing alt text) refuses to publish and leaves
  `published_tree` NULL;
* one merchant cannot read, edit or publish another merchant's document, and
  it is absent from their listing;
* published render returns **real catalog rows** while the tree stays
  data-free;
* a failing server-side condition removes the node from the payload entirely;
* unpublish keeps the published tree recoverable;
* popups only serve once published; export/import round-trips; theme tokens
  and components persist; A/B assignment is sticky and counts impressions.

## 4. Two real defects found on first contact with a database

Both were invisible to unit tests and to the type system, and both are fixed:

| Defect | Detail |
|---|---|
| **Product queries scoped by the wrong id space** | `BuilderDocument.vendor_id` is a **VendorProfile** id; `Product.vendor_id` references **users**. The query planner used the document's value directly, so a store page's product grid matched nothing — and, with colliding ids, could theoretically have matched an unrelated user's products. `QueryScope` now carries `vendorId` (profile) and `vendorUserId` (owner) as separate fields, and a widget-supplied `vendorId` is only honoured for marketplace-wide documents. |
| **Merchants could not save a designed form** | `saveForm` asserted the `edit` capability against a null document, which the permission matrix only grants for `create`/`view`/`import`. Forms are not store-scoped documents, so the correct check is `create`. |

The first is the more serious: a silent wrong-scope filter on a customer-facing
query. It survived a full unit suite, a typecheck and a production build, and
died on the first real row.

## 5. What this does and does not prove

**Proven:** the schema applies from empty, RLS is complete and enforced, every
service path exercised by 3,027 tests works against real PostgreSQL 17, and
the money paths move real balances with real ledger rows.

**Not proven:** behaviour on *provisioned staging* infrastructure (managed PG
with connection pooling, network latency, backups/PITR, and the FORCE-RLS
cutover applied to a database with existing rows). This run uses an ephemeral
in-sandbox server with an empty catalog. Item 20 on the outstanding list —
provisioned staging PostgreSQL — remains open, and the legacy tenant backfill
(item 18) still needs a production copy.
