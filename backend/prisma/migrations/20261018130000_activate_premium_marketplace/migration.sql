-- Switch the storefront to the existing WMPC Premium Marketplace theme.
-- Keep all saved configurations and alternative themes available to admins.
-- This is a one-time activation; subsequent Homepage Manager choices win.
BEGIN;

-- Homepages are platform-global, including under FORCE ROW LEVEL SECURITY.
SELECT set_config('app.platform_role', 'SUPER_ADMIN', true);

DO $$
DECLARE
  target_id INTEGER;
BEGIN
  SELECT "id" INTO target_id
  FROM "homepages"
  WHERE "name" = 'WMPC Premium Marketplace' AND "template" = 'MARKETPLACE';

  -- The earlier registration migration supplies this row. Fail rather than
  -- silently clearing the current homepage if it is missing.
  IF target_id IS NULL THEN
    RAISE EXCEPTION 'WMPC Premium Marketplace homepage is missing';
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
