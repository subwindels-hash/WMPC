-- ============================================================
-- WINDELS Visual Store & Page Builder — ROLLBACK (reverse order)
-- Drops the 4 builder tables (child → parent) and their enums. The Step 93
-- pages/page_blocks tables are a separate, older system and are untouched.
-- ============================================================
DROP TABLE IF EXISTS "builder_document_versions";
DROP TABLE IF EXISTS "builder_documents";
DROP TABLE IF EXISTS "builder_components";
DROP TABLE IF EXISTS "builder_themes";
DROP TYPE IF EXISTS "BuilderDocumentStatus";
DROP TYPE IF EXISTS "BuilderDocumentKind";
