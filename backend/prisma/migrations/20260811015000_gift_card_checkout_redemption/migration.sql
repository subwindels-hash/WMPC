-- WMPC Gift Card checkout redemption.
-- Additive: orders store which gift card funded the order and how much.
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "gift_card_id" INTEGER;
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "gift_card_amount" DECIMAL(12,2) NOT NULL DEFAULT 0.00;
ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "orders_gift_card_id_fkey";
ALTER TABLE "orders" ADD CONSTRAINT "orders_gift_card_id_fkey" FOREIGN KEY ("gift_card_id") REFERENCES "gift_cards"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX IF NOT EXISTS "orders_gift_card_id_idx" ON "orders"("gift_card_id");

-- GiftCardRedemption now points back to Order for checkout-funded redemptions.
ALTER TABLE "gift_card_redemptions" ADD COLUMN IF NOT EXISTS "order" INTEGER;
