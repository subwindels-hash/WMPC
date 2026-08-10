-- ============================================================
-- WMPC Operational SQL — Rollback for Tenant RLS Communication
-- Reverses 20260811000002_tenant_rls_communication
-- (disables RLS, drops policies — data untouched).
-- ============================================================

ALTER TABLE "conversations" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "conversations";
ALTER TABLE "conversation_participants" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "conversation_participants";
ALTER TABLE "chat_messages" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "chat_messages";
ALTER TABLE "chat_attachments" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "chat_attachments";
ALTER TABLE "notifications" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "notifications";
ALTER TABLE "notification_inboxes" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "notification_inboxes";
