-- ============================================================
-- Visual Store & Page Builder phase 2 — ROLLBACK (reverse order)
-- Drops the media library index and the A/B testing tables. Uploaded files
-- on disk and the documents themselves are untouched.
-- ============================================================
DROP TABLE IF EXISTS "builder_experiment_variants";
DROP TABLE IF EXISTS "builder_experiments";
DROP TABLE IF EXISTS "builder_media_assets";
DROP TYPE IF EXISTS "BuilderExperimentStatus";
