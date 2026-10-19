-- Make Classic Storefront the platform default and switch existing
-- installations to it. Saved configurations for every theme are preserved;
-- admins can switch again from the Homepage Manager (their choice wins).
-- This runs after the earlier B2B/Classic/Premium activation migrations so
-- Classic Storefront is the final default on a fully migrated database.
BEGIN;

-- Homepages are platform-global, including under FORCE ROW LEVEL SECURITY.
SELECT set_config('app.platform_role', 'SUPER_ADMIN', true);

-- Register the Classic Storefront row for installations that never seeded it.
-- Inserted inactive; the activation step below decides which row is live.
INSERT INTO "homepages" (
  "name", "template", "config", "is_active", "is_default", "is_archived", "created_at", "updated_at"
)
VALUES (
  'Classic Storefront',
  'CLASSIC',
  '{"hero":true,"categoryRail":true,"dealsRail":false}',
  false,
  false,
  false,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("name") DO NOTHING;

DO $$
DECLARE
  target_id INTEGER;
BEGIN
  SELECT "id" INTO target_id
  FROM "homepages"
  WHERE "name" = 'Classic Storefront' AND "template" = 'CLASSIC';

  -- Fail rather than silently clearing the current homepage if the target is missing.
  IF target_id IS NULL THEN
    RAISE EXCEPTION 'Classic Storefront homepage is missing';
  END IF;

  UPDATE "homepages"
  SET "is_active" = false,
      "is_default" = false,
      "activated_by" = NULL,
      "updated_at" = CURRENT_TIMESTAMP
  WHERE "is_active" OR "is_default" OR "activated_by" IS NOT NULL;

  UPDATE "homepages"
  SET "is_active" = true,
      "is_default" = true,
      "is_archived" = false,
      "updated_at" = CURRENT_TIMESTAMP
  WHERE "id" = target_id;
END $$;

COMMIT;
