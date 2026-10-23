-- Configurable authentication providers — SELECT-only legacy tenant-attribution
-- audit for the one tenant-bound table in this module.
--
-- oauth_identities carries the tenant of the account it is linked to; a link
-- created for a platform-global (tenantless) account is intentionally NULL and
-- is visible under the SUPER_ADMIN policy branch. Expect zero rows: every
-- identity is written inside a tenant-scoped transaction.
SELECT 'oauth_identities' AS table_name;
