-- ============================================================
-- WMPC Operational SQL — P0 Communication Backfill Audit
-- Classifies legacy rows (tenant_id IS NULL) on the 6 communication
-- tables bound by 20260811000002_tenant_rls_communication.
-- Run on a COPY of production data before tenant onboarding.
-- Does NOT mutate data — reports the classification decision needed.
-- ============================================================

SELECT 'conversations' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM conversations
UNION ALL SELECT 'conversation_participants', count(*) FILTER (WHERE tenant_id IS NULL), count(*) FROM conversation_participants
UNION ALL SELECT 'chat_messages', count(*) FILTER (WHERE tenant_id IS NULL), count(*) FROM chat_messages
UNION ALL SELECT 'chat_attachments', count(*) FILTER (WHERE tenant_id IS NULL), count(*) FROM chat_attachments
UNION ALL SELECT 'notifications', count(*) FILTER (WHERE tenant_id IS NULL), count(*) FROM notifications
UNION ALL SELECT 'notification_inboxes', count(*) FILTER (WHERE tenant_id IS NULL), count(*) FROM notification_inboxes
ORDER BY tbl;

-- Suggested backfill probes (read-only):
--   conversations          → follow participants.users.tenant_id
--   conversation_participants → follow users.tenant_id
--   chat_messages          → follow conversations.tenant_id (via conversation_id)
--   chat_attachments       → follow conversations.tenant_id
--   notifications          → follow users.tenant_id (via user_id)
--   notification_inboxes   → follow notifications.tenant_id (via notification_id)

-- Rollback hint: scripts/tenant-rls-communication-rollback.sql (drops RLS, keeps data).
-- tenant_id columns remain until baseline intentionally regenerated again.
