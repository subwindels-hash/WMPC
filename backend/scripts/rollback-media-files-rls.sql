-- ============================================================
-- WMPC Rollback — Media / Files Module RLS (P3)
-- Emergency disable for: product_videos, product_documents,
-- product_360_images, product_3d_models, product_ar_assets,
-- product_ai_assets, theme_assets, assets, asset_assignments,
-- content_assets (batch migrations 09–34 cover these).
-- ============================================================
ALTER TABLE "product_videos" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "product_videos";
ALTER TABLE "product_documents" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "product_documents";
ALTER TABLE "product_360_images" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "product_360_images";
ALTER TABLE "product_3d_models" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "product_3d_models";
ALTER TABLE "product_ar_assets" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "product_ar_assets";
ALTER TABLE "product_ai_assets" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "product_ai_assets";
ALTER TABLE "theme_assets" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "theme_assets";
ALTER TABLE "assets" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "assets";
ALTER TABLE "asset_assignments" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "asset_assignments";
ALTER TABLE "content_assets" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "content_assets";
