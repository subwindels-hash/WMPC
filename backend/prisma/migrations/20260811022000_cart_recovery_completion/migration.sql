ALTER TABLE "cart_sessions" ADD COLUMN IF NOT EXISTS "converted_at" TIMESTAMP(3);
ALTER TABLE "cart_sessions" ADD COLUMN IF NOT EXISTS "converted_order_id" INTEGER;
CREATE INDEX IF NOT EXISTS "cart_sessions_converted_order_id_idx" ON "cart_sessions"("converted_order_id");
