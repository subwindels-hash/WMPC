-- ============================================================
-- Campaign-attributed announcement clicks.
--
-- The seasonal homepage announcement bars (Christmas §3) are CONFIG-driven:
-- their messages live in the homepage `config.announcement` JSON, not in the
-- Announcement table, so they have no announcement id to attribute a click
-- to. This makes `announcement_id` nullable and adds a `campaign` key so
-- config-driven bars are measurable alongside DB-backed announcements.
--
-- Additive and backwards compatible: existing rows keep their
-- announcement_id; existing writers are unchanged.
-- Idempotent & reversible
-- (rollback: scripts/campaign-announcement-clicks-rollback.sql).
-- ============================================================

ALTER TABLE "announcement_clicks" ALTER COLUMN "announcement_id" DROP NOT NULL;
ALTER TABLE "announcement_clicks" ADD COLUMN IF NOT EXISTS "campaign" TEXT;
CREATE INDEX IF NOT EXISTS "announcement_clicks_campaign_created_at_idx"
  ON "announcement_clicks"("campaign", "created_at");
