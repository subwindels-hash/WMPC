-- Rollback for 20260813020000_campaign_announcement_clicks.
-- NOTE: restoring NOT NULL requires no campaign-only rows to exist. Delete
-- them first (they are analytics rows for config-driven bars).
DELETE FROM "announcement_clicks" WHERE "announcement_id" IS NULL;
DROP INDEX IF EXISTS "announcement_clicks_campaign_created_at_idx";
ALTER TABLE "announcement_clicks" DROP COLUMN IF EXISTS "campaign";
ALTER TABLE "announcement_clicks" ALTER COLUMN "announcement_id" SET NOT NULL;
