-- Repair the seeded "Lagos Fashion Week Live" event cover.
--
-- The demo seed hotlinked a third-party stock photo on images.unsplash.com.
-- The storefront renders covers through the Next.js image optimizer, which
-- fetches remote images server-side; whenever that host is unreachable from
-- the server (egress-restricted environments, rate limiting, the photo being
-- withdrawn) /_next/image answers 500 and the event card shows a broken image
-- with the title as alt text. Point the seeded record at the event artwork
-- shipped with the web app (frontend/public/images/demo-events), matching how
-- every other demo record references local media.
--
-- Targeted and idempotent: only the seeded row still carrying the exact
-- legacy URL is touched. A cover a vendor has since changed is never
-- overwritten, no other column changes, and re-running is a no-op.
BEGIN;

-- Events are tenant-scoped; the platform role lets this maintenance update
-- see the row under FORCE ROW LEVEL SECURITY as well.
SELECT set_config('app.platform_role', 'SUPER_ADMIN', true);

UPDATE "events"
SET "cover_image_url" = '/images/demo-events/lagos-fashion-week-live.jpg',
    "updated_at" = CURRENT_TIMESTAMP
WHERE "slug" = 'lagos-fashion-week-live'
  AND "cover_image_url" = 'https://images.unsplash.com/photo-1509631179647-0177331693ae?w=800';

COMMIT;
