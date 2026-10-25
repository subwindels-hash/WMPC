-- WMPC — Schema drift repair: vendor_profiles.cover_image_url
--
-- Prisma's VendorProfile model maps `cover_image_url`, but no migration in
-- prisma/migrations ever created that column. Because Prisma writes every
-- mapped column on INSERT, ANY vendor-profile write against a database built
-- solely from these migrations failed with:
--
--   PrismaClientKnownRequestError: The column `(not available)` does not exist
--   in the current database.
--
-- (Reproduced by tests/windelsPaymentLifecycleAuditRlsDb.test.ts with
-- WMPC_RUN_DB_TESTS=1 before this repair.) This migration is additive and
-- idempotent, so databases that already have the column — e.g. one that was
-- rebuilt with `prisma db push` during local development — are unaffected.

ALTER TABLE "vendor_profiles"
  ADD COLUMN IF NOT EXISTS "cover_image_url" TEXT;

-- Vendor storefront imagery is tenant-owned data; the table already has FORCE
-- RLS from the tenant RLS cutover, so no policy change is needed here. We only
-- make sure the new column inherits the same ownership semantics as its
-- siblings by documenting the invariant:
COMMENT ON COLUMN "vendor_profiles"."cover_image_url" IS
  'Vendor storefront cover image URL. Nullable, tenant-owned, covered by the vendor_profiles tenant_isolation policy.';
