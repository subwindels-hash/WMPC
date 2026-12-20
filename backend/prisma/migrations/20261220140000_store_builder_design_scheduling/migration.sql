-- ============================================================
-- WMPC — Store Builder (B3): scheduled publishing + A/B analytics feed.
--
-- 1. scheduled publishing: builder_documents gains a scheduled_at window so a
--    validated draft can publish at a future instant (the builder schedule
--    sweep flips it). Nullable columns only — no table rewrite.
-- 2. Document A/B experiments: the platform analytics event type gains the
--    two experiment events so builder experiments feed analytics_event
--    (the private builder counters stay the experiment's source of truth).
-- ============================================================

ALTER TABLE "builder_documents"
  ADD COLUMN "scheduled_at" TIMESTAMP(3),
  ADD COLUMN "scheduled_by" INTEGER;

CREATE INDEX "builder_documents_status_scheduled_at_idx" ON "builder_documents"("status", "scheduled_at");

ALTER TYPE "AnalyticsEventType" ADD VALUE IF NOT EXISTS 'EXPERIMENT_IMPRESSION';
ALTER TYPE "AnalyticsEventType" ADD VALUE IF NOT EXISTS 'EXPERIMENT_CONVERSION';
