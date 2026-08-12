-- ============================================================
-- WMPC Rollback — Webhooks / Integrations Module RLS (P3)
-- ============================================================
ALTER TABLE "webhook_endpoints" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "webhook_endpoints";
ALTER TABLE "webhook_gateways" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "webhook_gateways";
ALTER TABLE "integration_connectors" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "integration_connectors";
ALTER TABLE "connector_installations" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "connector_installations";
ALTER TABLE "integration_designers" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "integration_designers";
ALTER TABLE "webhook_inbound_events" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "webhook_inbound_events";
