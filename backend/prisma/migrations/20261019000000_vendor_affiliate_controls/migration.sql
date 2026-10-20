-- Vendor-managed affiliate commissions, per-product eligibility and affiliate moderation.
-- Historical commission terms are snapshotted on affiliate_referrals and are never rewritten.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "affiliate_status" "AffiliateStatus" NOT NULL DEFAULT 'ACTIVE';

ALTER TABLE "affiliate_programs"
  ADD COLUMN IF NOT EXISTS "calculation_method" TEXT NOT NULL DEFAULT 'PERCENTAGE';

ALTER TABLE "products"
  ADD COLUMN IF NOT EXISTS "affiliate_enabled" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS "affiliate_approved" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS "affiliate_commission_rate" DECIMAL(5,2),
  ADD COLUMN IF NOT EXISTS "affiliate_calculation_method" TEXT,
  ADD COLUMN IF NOT EXISTS "affiliate_terms" TEXT;

ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "affiliate_code" TEXT;

ALTER TABLE "affiliate_links" ADD COLUMN IF NOT EXISTS "product_id" INTEGER;
ALTER TABLE "affiliate_links" DROP CONSTRAINT IF EXISTS "affiliate_links_program_id_affiliate_id_key";
DROP INDEX IF EXISTS "affiliate_links_program_id_affiliate_id_key";
CREATE UNIQUE INDEX IF NOT EXISTS "affiliate_links_program_id_affiliate_id_product_id_key"
  ON "affiliate_links"("program_id", "affiliate_id", "product_id");
-- Preserve idempotent generic links while allowing one product-specific link per affiliate/product.
CREATE UNIQUE INDEX IF NOT EXISTS "affiliate_links_generic_program_affiliate_key"
  ON "affiliate_links"("program_id", "affiliate_id") WHERE "product_id" IS NULL;
CREATE INDEX IF NOT EXISTS "affiliate_links_product_id_idx" ON "affiliate_links"("product_id");

ALTER TABLE "affiliate_referrals"
  ADD COLUMN IF NOT EXISTS "product_id" INTEGER,
  ADD COLUMN IF NOT EXISTS "vendor_id" INTEGER,
  ADD COLUMN IF NOT EXISTS "calculation_method" TEXT,
  ADD COLUMN IF NOT EXISTS "eligible_base" DECIMAL(12,2),
  ADD COLUMN IF NOT EXISTS "currency" CHAR(3);
CREATE INDEX IF NOT EXISTS "affiliate_referrals_product_id_idx" ON "affiliate_referrals"("product_id");
CREATE INDEX IF NOT EXISTS "affiliate_referrals_vendor_id_idx" ON "affiliate_referrals"("vendor_id");
-- PostgreSQL permits multiple null product IDs in legacy rows; new order-line rows are unique.
CREATE UNIQUE INDEX IF NOT EXISTS "affiliate_referrals_link_order_product_key"
  ON "affiliate_referrals"("link_id", "order_id", "product_id");
