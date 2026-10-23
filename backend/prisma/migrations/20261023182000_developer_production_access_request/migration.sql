-- Gift Card Public API — production access request queue.
--
-- Developers request production access from the portal; super admins review
-- the queue (listDeveloperApps) and approve/revoke via the admin API. The
-- timestamp distinguishes "requested and pending review" from accounts that
-- were never requested.

ALTER TABLE "developer_accounts"
  ADD COLUMN IF NOT EXISTS "production_access_requested_at" TIMESTAMP(3);
