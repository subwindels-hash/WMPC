BEGIN;
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE vendor_profiles ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE products ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE products ADD COLUMN IF NOT EXISTS is_best_seller BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS product_demo_metadata (
 id SERIAL PRIMARY KEY, tenant_id INTEGER, product_id INTEGER NOT NULL UNIQUE REFERENCES products(id) ON DELETE CASCADE,
 source_key TEXT NOT NULL UNIQUE, source_version TEXT NOT NULL, occurrences JSONB NOT NULL, original_data JSONB NOT NULL,
 promoted_at TIMESTAMP(3), promoted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
 created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS product_demo_metadata_tenant_id_idx ON product_demo_metadata(tenant_id);
ALTER TABLE "product_demo_metadata" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "product_demo_metadata" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "product_demo_metadata";
CREATE POLICY tenant_isolation ON "product_demo_metadata" USING (
 tenant_id::text = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin()
) WITH CHECK (
 tenant_id::text = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin()
);
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS variation_id INTEGER REFERENCES product_variations(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS order_items_variation_id_idx ON order_items(variation_id);
CREATE UNIQUE INDEX IF NOT EXISTS product_attributes_product_name_unique ON product_attributes(product_id, name);
CREATE UNIQUE INDEX IF NOT EXISTS product_media_product_url_unique ON product_media(product_id, url);
CREATE UNIQUE INDEX IF NOT EXISTS product_variation_options_unique ON product_variation_options(variation_id, name, value);
CREATE UNIQUE INDEX IF NOT EXISTS products_sku_unique ON products(sku) WHERE sku IS NOT NULL;
CREATE INDEX IF NOT EXISTS products_demo_status_category_idx ON products(is_demo, status, category_id);
CREATE INDEX IF NOT EXISTS products_featured_status_idx ON products(is_featured, status, created_at);
CREATE INDEX IF NOT EXISTS products_best_seller_status_idx ON products(is_best_seller, status, sales_count);
CREATE INDEX IF NOT EXISTS product_categories_parent_active_idx ON product_categories(parent_id, is_active);
ALTER TABLE reviews DROP CONSTRAINT IF EXISTS reviews_demo_not_verified;
ALTER TABLE reviews ADD CONSTRAINT reviews_demo_not_verified CHECK (NOT is_demo OR (NOT is_verified_purchase AND order_id IS NULL));
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_sale_price_valid;
ALTER TABLE products ADD CONSTRAINT products_sale_price_valid CHECK (sale_price IS NULL OR (sale_price > 0 AND sale_price < price));
ALTER TABLE product_variations DROP CONSTRAINT IF EXISTS product_variations_sale_price_valid;
ALTER TABLE product_variations ADD CONSTRAINT product_variations_sale_price_valid CHECK (sale_price IS NULL OR regular_price IS NULL OR (sale_price > 0 AND sale_price < regular_price));
COMMIT;
