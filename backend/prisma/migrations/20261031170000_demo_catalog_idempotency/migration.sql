BEGIN;
CREATE UNIQUE INDEX IF NOT EXISTS product_media_product_url_unique ON product_media(product_id,url);
CREATE UNIQUE INDEX IF NOT EXISTS product_attributes_product_name_unique ON product_attributes(product_id,name);
CREATE UNIQUE INDEX IF NOT EXISTS product_variation_options_unique ON product_variation_options(variation_id,name,value);
COMMIT;
