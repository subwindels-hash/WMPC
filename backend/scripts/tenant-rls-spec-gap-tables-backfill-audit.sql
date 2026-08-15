-- Backfill audit for 20260814000000_spec_gap_tables (SELECT-only).
--
-- All six tables are brand new, so they start empty: there is no legacy row
-- set to classify. This audit is kept for coverage-invariant parity with every
-- other RLS module (tenantRlsBackfillAuditCoverage.test.ts) and to verify
-- tenant attribution once the tables carry real traffic.
--
-- Classification per the standard buckets:
--   search_queries              INHERITABLE(fk)        -- from users.tenant_id
--   search_merchandising_rules  MANUAL_QUEUE           -- authored by an admin
--   workflow_forms              INHERITABLE(fk)        -- from dynamic_forms
--   meetings                    INHERITABLE(fk)        -- from the host user
--   meeting_recordings          INHERITABLE(fk)        -- from meetings
--   shared_documents            INHERITABLE(fk)        -- from the owner user

-- 1. Rows with no tenant attribution (expect 0 on a fresh install).
SELECT 'search_queries' AS table_name, COUNT(*) AS null_tenant_rows
FROM "search_queries" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'search_merchandising_rules', COUNT(*)
FROM "search_merchandising_rules" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'workflow_forms', COUNT(*)
FROM "workflow_forms" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'meetings', COUNT(*)
FROM "meetings" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'meeting_recordings', COUNT(*)
FROM "meeting_recordings" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'shared_documents', COUNT(*)
FROM "shared_documents" WHERE "tenant_id" IS NULL;

-- 2. Inheritable attribution — a search query belongs to its user's tenant.
--    (user_id is nullable for anonymous search; those rows stay MANUAL_QUEUE.)
SELECT q.id AS search_query_id, q.tenant_id AS current_tenant, u.tenant_id AS inheritable_tenant
FROM "search_queries" q
JOIN "users" u ON u.id = q.user_id
WHERE q.tenant_id IS DISTINCT FROM u.tenant_id;

-- 3. Inheritable attribution — a workflow binding belongs to its form's tenant.
SELECT wf.id AS workflow_form_id, wf.tenant_id AS current_tenant, f.tenant_id AS inheritable_tenant
FROM "workflow_forms" wf
JOIN "dynamic_forms" f ON f.id = wf.form_id
WHERE wf.tenant_id IS DISTINCT FROM f.tenant_id;

-- 4. Inheritable attribution — a meeting belongs to its host's tenant.
SELECT m.id AS meeting_id, m.tenant_id AS current_tenant, u.tenant_id AS inheritable_tenant
FROM "meetings" m
JOIN "users" u ON u.id = m.host_id
WHERE m.tenant_id IS DISTINCT FROM u.tenant_id;

-- 5. Inheritable attribution — a recording belongs to its meeting's tenant.
SELECT r.id AS recording_id, r.tenant_id AS current_tenant, m.tenant_id AS inheritable_tenant
FROM "meeting_recordings" r
JOIN "meetings" m ON m.id = r.meeting_id
WHERE r.tenant_id IS DISTINCT FROM m.tenant_id;

-- 6. Inheritable attribution — a shared document belongs to its owner's tenant.
SELECT d.id AS document_id, d.tenant_id AS current_tenant, u.tenant_id AS inheritable_tenant
FROM "shared_documents" d
JOIN "users" u ON u.id = d.owner_id
WHERE d.tenant_id IS DISTINCT FROM u.tenant_id;

-- 7. Proposed backfills (review before executing — never run blind):
-- UPDATE "search_queries" q SET tenant_id = u.tenant_id
--   FROM "users" u WHERE u.id = q.user_id AND q.tenant_id IS NULL;
-- UPDATE "workflow_forms" wf SET tenant_id = f.tenant_id
--   FROM "dynamic_forms" f WHERE f.id = wf.form_id AND wf.tenant_id IS NULL;
-- UPDATE "meetings" m SET tenant_id = u.tenant_id
--   FROM "users" u WHERE u.id = m.host_id AND m.tenant_id IS NULL;
-- UPDATE "meeting_recordings" r SET tenant_id = m.tenant_id
--   FROM "meetings" m WHERE m.id = r.meeting_id AND r.tenant_id IS NULL;
-- UPDATE "shared_documents" d SET tenant_id = u.tenant_id
--   FROM "users" u WHERE u.id = d.owner_id AND d.tenant_id IS NULL;
-- search_merchandising_rules has no FK parent: attribute manually from the
-- authoring admin (created_by) or leave platform-global by design.
