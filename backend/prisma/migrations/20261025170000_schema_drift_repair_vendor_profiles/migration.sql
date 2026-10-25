-- ============================================================
-- Schema drift repair (Session 40, 2026-10-25)
--
-- `VendorProfile.cover_image_url` exists in prisma/schema.prisma but no
-- migration ever created the column. Prisma selects every scalar of a related
-- model, so `user.create({ include: { vendor_profile: true } })` (registration,
-- and therefore every Session 40 acceptance test) fails on a database built
-- from the migrations with:
--
--   P2022  column vendor_profiles.cover_image_url does not exist
--
-- Additive and idempotent — existing rows keep NULL.
-- ============================================================

ALTER TABLE "vendor_profiles"
  ADD COLUMN IF NOT EXISTS "cover_image_url" TEXT;
