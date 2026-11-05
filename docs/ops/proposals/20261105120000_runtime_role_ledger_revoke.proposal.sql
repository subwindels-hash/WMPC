-- Runtime role must not reach Prisma's migration ledger.
--
-- Background: several migrations run GRANT ... ON ALL TABLES IN SCHEMA public TO wmpc_runtime,
-- which also covers "_prisma_migrations". The application runtime never reads or writes that table.
-- This migration runs as the owning role and removes only the privileges the runtime role holds on it.
-- REVOKE of a privilege that is not held is a no-op, so the statement is idempotent.
-- It must remain the last statement that touches runtime grants on this table: any later migration
-- that repeats "GRANT ... ON ALL TABLES" would re-grant access.
REVOKE ALL ON TABLE "_prisma_migrations" FROM "wmpc_runtime";
