-- ============================================================
-- WMPC Rollback — Remaining Unbound Tables Batch RLS (REPAIRED)
-- Emergency disable for the 9 final tenant-bound tables covered by
-- 20260811050000_tenant_rls_batch_remaining (repaired 2026-08-12).
-- The pre-repair version of this script listed 624 phantom table
-- names (lowercased Prisma model names); it has been regenerated to
-- match the repaired migration exactly (9 real @@map table names).
-- ============================================================
ALTER TABLE "bank_transfer_instructions" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "bank_transfer_instructions";
ALTER TABLE "external_chargebacks" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "external_chargebacks";
ALTER TABLE "kill_switches" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "kill_switches";
ALTER TABLE "merchant_settlements" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "merchant_settlements";
ALTER TABLE "reconciliation_records" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "reconciliation_records";
ALTER TABLE "routing_decisions" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "routing_decisions";
ALTER TABLE "settlement_holds" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "settlement_holds";
ALTER TABLE "settlement_schedule_configs" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "settlement_schedule_configs";
ALTER TABLE "webhook_inbound_events" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "webhook_inbound_events";
