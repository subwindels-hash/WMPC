-- ============================================================
-- WMPC Rollback — Events / Community / Learning Module RLS (P3)
-- Emergency disable for: events, event_tickets, ticket_purchases,
-- event_waitlists, appointments, stream_sessions, learning_paths,
-- learning_progresses, learning_analytics, community_webinars.
-- ============================================================
ALTER TABLE "events" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "events";
ALTER TABLE "event_tickets" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "event_tickets";
ALTER TABLE "ticket_purchases" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "ticket_purchases";
ALTER TABLE "event_waitlists" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "event_waitlists";
ALTER TABLE "appointments" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "appointments";
ALTER TABLE "stream_sessions" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "stream_sessions";
ALTER TABLE "learning_paths" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "learning_paths";
ALTER TABLE "learning_progresses" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "learning_progresses";
ALTER TABLE "learning_analytics" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "learning_analytics";
ALTER TABLE "community_webinars" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "community_webinars";
