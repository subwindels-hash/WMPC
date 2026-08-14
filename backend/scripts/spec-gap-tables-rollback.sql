-- ============================================================
-- Rollback for 20260814000000_spec_gap_tables.
--
-- Drops the six spec-gap tables in FK-safe order (children before parents).
-- Safe to run repeatedly. Because the forward migration is purely additive,
-- this restores the schema exactly as it was at 20260813020000.
--
-- Usage: psql "$DATABASE_URL" -f scripts/spec-gap-tables-rollback.sql
-- ============================================================

BEGIN;

-- Children first.
DROP TABLE IF EXISTS "meeting_recordings" CASCADE;
DROP TABLE IF EXISTS "workflow_forms" CASCADE;

-- Then parents / standalone tables.
DROP TABLE IF EXISTS "meetings" CASCADE;
DROP TABLE IF EXISTS "shared_documents" CASCADE;
DROP TABLE IF EXISTS "search_merchandising_rules" CASCADE;
DROP TABLE IF EXISTS "search_queries" CASCADE;

COMMIT;
