-- ============================================================
-- WMPC Additive Migration — Tenant RLS Communication & File Isolation
-- Session: P0 Chat / Notification / File Isolation (2026-08-12)
--
-- FOLLOWS: baseline regeneration (tenant_id columns added to the
-- Prisma schema and regenerated into 000000000000_baseline) THEN
-- this additive migration applies RLS infrastructure to the 6
-- communication/media tables WITHOUT further baseline change.
--
-- Tables covered (6): conversations, conversation_participants,
--   chat_messages, chat_attachments, notifications, notification_inboxes
--
-- Depends on helpers app_current_tenant_id() / app_is_super_admin()
-- and role wmpc_runtime created by 20260811000000_tenant_rls_foundation.
--
-- Pattern (identical to P0 core commerce): ENABLE RLS (not FORCE) so the
-- base owner Prisma client keeps working while wmpc_runtime tenant
-- transactions are isolated. FORCE + withTenantContext adoption is the
-- documented final hardening step.
-- ============================================================

GRANT USAGE ON SCHEMA public TO wmpc_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO wmpc_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO wmpc_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO wmpc_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO wmpc_runtime;

-- ---------- conversations ----------
ALTER TABLE "conversations" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "conversations";
CREATE POLICY tenant_isolation ON "conversations" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- conversation_participants ----------
ALTER TABLE "conversation_participants" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred.
DROP POLICY IF EXISTS tenant_isolation ON "conversation_participants";
CREATE POLICY tenant_isolation ON "conversation_participants" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- chat_messages ----------
ALTER TABLE "chat_messages" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred.
DROP POLICY IF EXISTS tenant_isolation ON "chat_messages";
CREATE POLICY tenant_isolation ON "chat_messages" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- chat_attachments ----------
ALTER TABLE "chat_attachments" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred.
DROP POLICY IF EXISTS tenant_isolation ON "chat_attachments";
CREATE POLICY tenant_isolation ON "chat_attachments" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- notifications ----------
ALTER TABLE "notifications" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred.
DROP POLICY IF EXISTS tenant_isolation ON "notifications";
CREATE POLICY tenant_isolation ON "notifications" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- notification_inboxes ----------
ALTER TABLE "notification_inboxes" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred.
DROP POLICY IF EXISTS tenant_isolation ON "notification_inboxes";
CREATE POLICY tenant_isolation ON "notification_inboxes" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
