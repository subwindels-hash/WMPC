-- Website AI knowledge ledger (docs/AI_KNOWLEDGE_SYSTEM.md §7).
--
-- `search_indexes` holds the CURRENT searchable snapshot of a record. It says
-- nothing about why a record is missing, how many times synchronization failed,
-- which source table it came from, or what changed in the last revision — which
-- is exactly what an operator needs when a listing "isn't showing up".
--
-- These two tables add that history:
--   knowledge_sync_records — one row per indexed entity: source table, version,
--                            hash, sync status, attempts, last error, publication
--                            and deletion state.
--   knowledge_sync_events  — append-only log of every synchronization attempt.

CREATE TABLE IF NOT EXISTS "knowledge_sync_records" (
  "id"              SERIAL PRIMARY KEY,
  "tenant_id"       INTEGER,
  "entity_type"     TEXT NOT NULL,
  "entity_id"       INTEGER NOT NULL,
  "source_table"    TEXT,
  "vendor_id"       INTEGER,
  "label"           TEXT,
  "canonical_url"   TEXT,
  "version"         INTEGER NOT NULL DEFAULT 0,
  "content_hash"    TEXT,
  "sync_status"     TEXT NOT NULL DEFAULT 'PENDING',
  "attempts"        INTEGER NOT NULL DEFAULT 0,
  "last_error"      TEXT,
  "is_published"    BOOLEAN NOT NULL DEFAULT TRUE,
  "is_deleted"      BOOLEAN NOT NULL DEFAULT FALSE,
  "last_indexed_at" TIMESTAMP(3),
  "created_at"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS "knowledge_sync_records_entity_key"
  ON "knowledge_sync_records" ("entity_type", "entity_id");
CREATE INDEX IF NOT EXISTS "knowledge_sync_records_status_idx"
  ON "knowledge_sync_records" ("sync_status");
CREATE INDEX IF NOT EXISTS "knowledge_sync_records_type_idx"
  ON "knowledge_sync_records" ("entity_type", "sync_status");
CREATE INDEX IF NOT EXISTS "knowledge_sync_records_tenant_idx"
  ON "knowledge_sync_records" ("tenant_id");
CREATE INDEX IF NOT EXISTS "knowledge_sync_records_vendor_idx"
  ON "knowledge_sync_records" ("vendor_id");

CREATE TABLE IF NOT EXISTS "knowledge_sync_events" (
  "id"           SERIAL PRIMARY KEY,
  "tenant_id"    INTEGER,
  "entity_type"  TEXT NOT NULL,
  "entity_id"    INTEGER NOT NULL,
  "action"       TEXT NOT NULL,
  "status"       TEXT NOT NULL,
  "version"      INTEGER,
  "content_hash" TEXT,
  "detail"       TEXT,
  "error"        TEXT,
  "created_at"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "knowledge_sync_events_entity_idx"
  ON "knowledge_sync_events" ("entity_type", "entity_id", "created_at");
CREATE INDEX IF NOT EXISTS "knowledge_sync_events_recent_idx"
  ON "knowledge_sync_events" ("created_at");
CREATE INDEX IF NOT EXISTS "knowledge_sync_events_status_idx"
  ON "knowledge_sync_events" ("status", "created_at");
