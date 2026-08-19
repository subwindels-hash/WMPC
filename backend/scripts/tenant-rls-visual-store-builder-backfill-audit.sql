-- ============================================================
-- Visual Store & Page Builder — backfill audit (2026-08-19)
-- The 4 builder tables are created tenant-stamped by the service layer
-- (withTenantId on every insert); this is the SELECT-only classifier for any
-- legacy or unstamped rows (expect zero). Coverage invariant: every RLS table
-- appears in exactly one audit file (tests/tenantRlsBackfillAuditCoverage).
-- ============================================================
SELECT 'builder_documents' AS table_name
UNION ALL SELECT 'builder_document_versions'
UNION ALL SELECT 'builder_components'
UNION ALL SELECT 'builder_themes';
