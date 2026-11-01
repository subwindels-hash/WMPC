-- ============================================================
-- AI knowledge sync ledger (20261101190000_knowledge_sync_ledger,
-- 20261101193000_knowledge_vectors, 20261101210000_knowledge_tenant_rls)
-- — backfill audit
--
-- knowledge_sync_events  append-only log of every synchronisation attempt
--                        (entity type/id, action, status, error text).
-- knowledge_sync_records current state of each indexed record, including the
--                        published/deleted flag the assistant answers from.
--
-- Both carry a nullable tenant_id and are now under ENABLE + FORCE RLS with the
-- standard tenant_isolation policy (20261101210000_knowledge_tenant_rls). A row
-- attributed to the wrong tenant would leak another tenant's catalogue state
-- into an answer, so the mismatches below are worth reading before writing them
-- off. They were installed through a PL/pgSQL FOREACH loop, which the batch
-- generator does not scan, hence this named file — same pattern as every other
-- FOREACH module (tenantRlsBackfillAuditCoverage.test.ts).
--
-- SELECT-only: this file never mutates rows.
--   knowledge_sync_events   INHERITABLE_OR_DECISION -- platform syncs leave NULL
--   knowledge_sync_records  INHERITABLE_OR_DECISION -- ditto
-- ============================================================

-- 1. Events with no tenant attribution. Platform-wide syncs legitimately leave
--    this NULL; tenant-scoped ones must not.
SELECT 'knowledge_sync_events' AS table_name, COUNT(*) AS null_tenant_rows
FROM "knowledge_sync_events" WHERE "tenant_id" IS NULL;

-- 2. Records with no tenant attribution (same reasoning as above).
SELECT 'knowledge_sync_records' AS table_name, COUNT(*) AS null_tenant_rows
FROM "knowledge_sync_records" WHERE "tenant_id" IS NULL;

-- 3. Total row counts, as context for the unattributed numbers.
SELECT 'knowledge_sync_events' AS table_name, COUNT(*) AS total_rows FROM "knowledge_sync_events"
UNION ALL
SELECT 'knowledge_sync_records' AS table_name, COUNT(*) AS total_rows FROM "knowledge_sync_records";

-- 4. product_demo_metadata — NOT part of the knowledge ledger. It is the one
--    tenant-bound table that shipped ENABLE RLS with no audit file at all
--    (PR #156), which left the repository coverage invariant one table short.
--    Covered here so the invariant is complete; move it to a demo-catalogue
--    file if that module ever grows its own audit.
SELECT 'product_demo_metadata' AS table_name, COUNT(*) AS null_tenant_rows
FROM "product_demo_metadata" WHERE "tenant_id" IS NULL;
