-- ============================================================
-- WMPC seasonal / named wishlists (Christmas homepage §47).
--
-- Additive and backwards compatible: `wishlist_items` gains an optional
-- `list_id` (NULL = the user's existing default wishlist, so every current
-- row and code path keeps working) plus price-tracking columns. A new
-- tenant-bound `wishlists` table adds naming, occasion tagging and public
-- sharing with `tenant_isolation` RLS, matching the marketplace_rfq module.
--
-- Idempotent & reversible
-- (rollback: scripts/tenant-rls-seasonal-wishlists-rollback.sql).
-- ============================================================

CREATE TABLE IF NOT EXISTS "wishlists" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "user_id" INTEGER NOT NULL,
  "name" TEXT NOT NULL,
  "occasion" TEXT,
  "is_public" BOOLEAN NOT NULL DEFAULT false,
  "share_token" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "wishlists_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "wishlists_share_token_key" ON "wishlists"("share_token");
CREATE UNIQUE INDEX IF NOT EXISTS "wishlists_user_id_name_key" ON "wishlists"("user_id", "name");
CREATE INDEX IF NOT EXISTS "wishlists_user_id_idx" ON "wishlists"("user_id");
CREATE INDEX IF NOT EXISTS "wishlists_tenant_id_idx" ON "wishlists"("tenant_id");
CREATE INDEX IF NOT EXISTS "wishlists_occasion_idx" ON "wishlists"("occasion");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'wishlists_user_id_fkey' AND table_name = 'wishlists'
  ) THEN
    ALTER TABLE "wishlists"
      ADD CONSTRAINT "wishlists_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- Additive columns on the existing wishlist_items table.
ALTER TABLE "wishlist_items" ADD COLUMN IF NOT EXISTS "list_id" INTEGER;
ALTER TABLE "wishlist_items" ADD COLUMN IF NOT EXISTS "saved_price" DECIMAL(14,2);
ALTER TABLE "wishlist_items" ADD COLUMN IF NOT EXISTS "notified_price" DECIMAL(14,2);
CREATE INDEX IF NOT EXISTS "wishlist_items_list_id_idx" ON "wishlist_items"("list_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'wishlist_items_list_id_fkey' AND table_name = 'wishlist_items'
  ) THEN
    ALTER TABLE "wishlist_items"
      ADD CONSTRAINT "wishlist_items_list_id_fkey"
      FOREIGN KEY ("list_id") REFERENCES "wishlists"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- ---- Tenant isolation (same doctrine/role as every other WMPC module) ----
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'wmpc_runtime') THEN
    CREATE ROLE wmpc_runtime NOLOGIN;
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON "wishlists" TO wmpc_runtime;
GRANT USAGE, SELECT ON SEQUENCE "wishlists_id_seq" TO wmpc_runtime;

ALTER TABLE "wishlists" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "wishlists";
CREATE POLICY tenant_isolation ON "wishlists" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());
