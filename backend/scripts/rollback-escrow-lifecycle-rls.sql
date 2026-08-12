-- ============================================================
-- WMPC Rollback — Escrow / Order Lifecycle Module RLS (P3)
-- Emergency disable for escrow_events (covered in batch migrations).
-- ============================================================
ALTER TABLE "escrow_events" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "escrow_events";
