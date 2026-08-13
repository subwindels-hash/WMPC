-- Rollback for 20260813010000_seasonal_wishlists.
-- Drops the named-wishlist surface. `wishlist_items` rows are preserved:
-- only the additive columns are removed, so the default wishlist is intact.
DROP POLICY IF EXISTS tenant_isolation ON "wishlists";
ALTER TABLE "wishlists" DISABLE ROW LEVEL SECURITY;

ALTER TABLE "wishlist_items" DROP CONSTRAINT IF EXISTS "wishlist_items_list_id_fkey";
DROP INDEX IF EXISTS "wishlist_items_list_id_idx";
ALTER TABLE "wishlist_items" DROP COLUMN IF EXISTS "notified_price";
ALTER TABLE "wishlist_items" DROP COLUMN IF EXISTS "saved_price";
ALTER TABLE "wishlist_items" DROP COLUMN IF EXISTS "list_id";

DROP TABLE IF EXISTS "wishlists";
