-- Full Promotion / Marketing Engine completion.
-- Additive order linkage for promotions; existing discount columns remain.
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "promotion_id" INTEGER;
ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "orders_promotion_id_fkey";
ALTER TABLE "orders" ADD CONSTRAINT "orders_promotion_id_fkey" FOREIGN KEY ("promotion_id") REFERENCES "promotions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX IF NOT EXISTS "orders_promotion_id_idx" ON "orders"("promotion_id");

-- PromotionUsage may reference the order that consumed it.
ALTER TABLE "promotion_usages" ADD COLUMN IF NOT EXISTS "order" INTEGER;
ALTER TABLE "campaigns" ADD COLUMN IF NOT EXISTS "promotion_id" INTEGER;
ALTER TABLE "campaigns" DROP CONSTRAINT IF EXISTS "campaigns_promotion_id_fkey";
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_promotion_id_fkey" FOREIGN KEY ("promotion_id") REFERENCES "promotions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX IF NOT EXISTS "campaigns_promotion_id_idx" ON "campaigns"("promotion_id");
