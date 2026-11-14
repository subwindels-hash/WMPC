-- ============================================================
-- WINDELS Barcode & Label Studio (20261113120000_barcode_label_studio)
-- — backfill audit
--
-- barcode_label_templates     saved label/business-card templates owned by
--                              one user (scope SELF/TEAM/SHARED; SHARED is
--                              Super Admin only). A NULL-tenant row would be
--                              invisible to every tenant's template library.
-- barcode_generation_records   generation history metadata only (kind,
--                              symbology, lengths, status — never a payload).
--                              Drift here leaks whose studio is active, not
--                              what was encoded.
-- barcode_bulk_jobs           CSV bulk jobs and their per-row results
--                              (counts, status, claim/completion state). A
--                              NULL-tenant row could be claimed by another
--                              tenant's worker loop.
--
-- All three carry a nullable tenant_id (INTEGER) and a NOT NULL user_id, and
-- ship ENABLE + FORCE RLS with the standard tenant_isolation policy in the
-- same migration. Rows are written under the caller's tenant GUC, so on a
-- fresh database every count below is 0 / 0 / 0.
--
-- SELECT-only: this file never mutates rows. Buckets follow
-- scripts/pg-evidence/backfill-classify.mjs.
--   barcode_label_templates     INHERITABLE(fk) -- from users.tenant_id (user_id)
--   barcode_generation_records  INHERITABLE(fk) -- from users.tenant_id (user_id)
--   barcode_bulk_jobs           INHERITABLE(fk) -- from users.tenant_id (user_id)
-- ============================================================

-- 1. Rows with no tenant attribution (expect 0 on a fresh install).
SELECT 'barcode_label_templates' AS table_name, COUNT(*) AS null_tenant_rows
FROM "barcode_label_templates" WHERE "tenant_id" IS NULL;

-- 2. Generation-history rows with no tenant attribution.
SELECT 'barcode_generation_records' AS table_name, COUNT(*) AS null_tenant_rows
FROM "barcode_generation_records" WHERE "tenant_id" IS NULL;

-- 3. Bulk-job rows with no tenant attribution.
SELECT 'barcode_bulk_jobs' AS table_name, COUNT(*) AS null_tenant_rows
FROM "barcode_bulk_jobs" WHERE "tenant_id" IS NULL;

-- 4. Total row counts, as context for the unattributed numbers above.
SELECT 'barcode_label_templates' AS table_name, COUNT(*) AS total_rows FROM "barcode_label_templates"
UNION ALL
SELECT 'barcode_generation_records' AS table_name, COUNT(*) AS total_rows FROM "barcode_generation_records"
UNION ALL
SELECT 'barcode_bulk_jobs' AS table_name, COUNT(*) AS total_rows FROM "barcode_bulk_jobs";

-- 5. Rows whose tenant disagrees with the owner they point at (expect 0):
--    a template, history row or bulk job must sit in the SAME tenant as its
--    user; a mismatch would mean a cross-tenant studio write slipped through
--    RLS or the session's tenant stamp was wrong.
SELECT 'barcode_label_templates' AS table_name, COUNT(*) AS tenant_mismatch_rows
FROM "barcode_label_templates" t
JOIN "users" u ON u."id" = t."user_id"
WHERE t."tenant_id" IS DISTINCT FROM u."tenant_id";

-- 6. Same owner check for generation history.
SELECT 'barcode_generation_records' AS table_name, COUNT(*) AS tenant_mismatch_rows
FROM "barcode_generation_records" r
JOIN "users" u ON u."id" = r."user_id"
WHERE r."tenant_id" IS DISTINCT FROM u."tenant_id";

-- 7. Same owner check for bulk jobs — the claim path is tenant-scoped, so a
--    disagreeing row could be visible to the wrong tenant's worker.
SELECT 'barcode_bulk_jobs' AS table_name, COUNT(*) AS tenant_mismatch_rows
FROM "barcode_bulk_jobs" b
JOIN "users" u ON u."id" = b."user_id"
WHERE b."tenant_id" IS DISTINCT FROM u."tenant_id";
