ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "is_demo" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS "orders_is_demo_idx" ON "orders"("is_demo");
