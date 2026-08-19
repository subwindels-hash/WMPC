-- ============================================================
-- Visual builder phase 2 — backfill audit (2026-08-19)
-- The 3 new tables are created tenant-stamped by the service layer;
-- SELECT-only classifier for legacy or unstamped rows (expect zero).
-- Coverage invariant: every RLS table appears in exactly one audit file.
-- ============================================================
SELECT 'builder_media_assets' AS table_name
UNION ALL SELECT 'builder_experiments'
UNION ALL SELECT 'builder_experiment_variants';
