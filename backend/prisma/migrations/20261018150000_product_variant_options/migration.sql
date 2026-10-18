-- Vendors offer colour, size and weight options; buyers choose them and the choice is kept on the order line.
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "variant_options" JSONB;
ALTER TABLE "order_items" ADD COLUMN IF NOT EXISTS "selected_options" JSONB;
