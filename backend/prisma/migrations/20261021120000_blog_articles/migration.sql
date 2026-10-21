-- Blog / Journal articles: explicit publication timestamps.
--
-- Additive-only. A PUBLISHED row with a future published_at is SCHEDULED and
-- must stay out of public listings, detail pages, feeds and the sitemap until
-- that instant (enforced in blog.service.ts, not by the database).
ALTER TABLE "blog_posts" ADD COLUMN IF NOT EXISTS "published_at" TIMESTAMP(3);

-- Existing published rows predate the column. Their public date was the
-- creation date, so backfill it to preserve ordering and displayed dates
-- instead of silently showing them as "unpublished date unknown".
UPDATE "blog_posts"
   SET "published_at" = "created_at"
 WHERE "status" = 'PUBLISHED' AND "published_at" IS NULL;

CREATE INDEX IF NOT EXISTS "blog_posts_status_published_at_idx"
  ON "blog_posts"("status", "published_at");
