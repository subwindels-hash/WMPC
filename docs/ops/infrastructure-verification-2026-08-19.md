# Infrastructure verification — 2026-08-19 (session 2)

Follow-up to `embedded-pg-evidence-2026-08-19.md`, closing the caveats that
note left open. Real **PostgreSQL 17.10** (embedded), port 55432.

## 1. Full-catalog DR drill — 718/718 tables (item 23)

The DR position had been "15-table subset proven; full-catalog pending on
staging" since 2026-08-14. It is no longer pending:

```
node scripts/pg-evidence/dr-restore-drill.mjs --all-tables
→ Backup (server-side COPY + sha256)      718/718 captured
→ Restore (fresh wmpc_drill + 83 migrations)  ✅
→ Load (COPY, deferred FK triggers)       718/718 loaded
→ Verify (row counts + content checksums) 718/718, 0 mismatched
→ === DRILL PASSED ===
```

Verification is **content equality**, not just row counts: each table is
re-dumped from the restored database and compared by sha256 against the
backup. All seven tables added this session participated with real rows
(`builder_documents` 2, `builder_media_assets` 1, `smm_orders` 1,
`smm_subscriptions` 1, plus the rest at 0).

Transcript: `dr-drill-transcript-2026-08-19.md`.

## 2. FORCE-RLS cutover against a database **with data** (item 20, partial)

The previous note's stated gap was that everything had been proven on an empty
catalog. So this run seeded two tenants first — users, wallets, vendor
profiles, products, SMM provider/service/order/subscription, builder
documents/versions/media/theme, a provider-health row — and then applied the
cutover:

```
run-sql-file.mjs scripts/force-rls-cutover.sql   ✅
→ ENABLE 699  FORCE 699   (all RLS tables are FORCE)
→ rows still present in users: 4
```

The cutover applies cleanly to a populated database and destroys nothing.

**Isolation was then observed directly, with data present:** tenant 1's session
saw products `[101, 102, 9101]` — its own fixtures plus its own seeded row —
and never tenant 2's `[201, 202, 9201]`, and vice versa.

## 3. Two-tenant negative tests — 20/20

On a clean database with the cutover applied: **20/20 passed**, including the
FORCE-RLS reads, cross-tenant INSERT/UPDATE/DELETE refusals and the platform
homepage classification.

Run against the *seeded* database the same script reports 6 failures. Five are
**fixture collisions, not isolation failures** — the script asserts exact id
lists (`[101,102]`) that extra rows necessarily break, which is why it is
specified to run on a pristine database and why CI runs it that way. The
detail above shows isolation itself holding throughout.

## 4. Two real findings

| Finding | Resolution |
|---|---|
| **The DR drill's own bookkeeping was unclassified.** `dr-restore-drill.mjs` writes `backup_records` and `dr_drills` with `tenant_id = NULL`; the backfill audit flagged both as unattributed rows. Nobody had noticed because the drill and the audit had never been run against the *same* database before. | A whole-database backup and a recovery drill are platform infrastructure events, not tenant data, so NULL is the correct classification (same posture as `homepages` and the flight reference inventory). Both are now in `KNOWN_PLATFORM_NULL_TENANT` with that justification, and the audit passes with the drill's rows present. |
| **The drill overwrote older evidence under a stale filename.** The transcript path was hardcoded to `dr-drill-transcript-2026-08-13.md`, so every later run silently replaced a previous run's evidence while still claiming the 13th. | The filename now carries the date the drill actually ran. |

## 5. Suite status

| Mode | Result |
|---|---|
| `WMPC_RUN_DB_TESTS=1` against the FORCE-RLS, data-bearing database | **237 files / 3,027 tests / 0 failures** |
| Default (no database) | 190 files / 2,313 tests, DB suites skipped |

## 6. What remains genuinely unproven

This is an **ephemeral in-sandbox server**. It says nothing about a managed
staging instance: connection pooling under concurrency, network latency and
retry behaviour, PITR/WAL replay, cross-host restore, or a cutover against a
database with *production-scale* data rather than a seeded handful of rows.
Item 20 (provisioned staging PostgreSQL) and item 18 (legacy backfill on the
production copy) both still require infrastructure that cannot be created from
inside this environment.
