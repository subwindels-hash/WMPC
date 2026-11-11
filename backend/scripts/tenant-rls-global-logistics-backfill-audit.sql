-- ============================================================
-- Global logistics registry (20261105100000_global_logistics_registry)
-- — backfill audit
--
-- global_logistics_country_grants  per-user country authorisation (the
--                                  security boundary enforced in RLS as
--                                  well as the API)
-- global_logistics_agents          registered delivery agents
-- global_logistics_agent_rates     per-country/per-level price cards
-- global_logistics_audit           actor trail for grant/agent changes
--
-- The first two are keyed to a user account; the rates and the audit rows
-- are platform-global. All four ship ENABLE + FORCE RLS in the same
-- migration with explicit country_scope policies (a country filter cannot
-- escape the policy — see the migration). A grant attributed to the wrong
-- agent would let one person read another's authorisation surface, so the
-- mismatches below must be read before being written off.
--
-- SELECT-only: this file never mutates rows.
--   global_logistics_country_grants  INHERITABLE_OR_DECISION -- grants keep their user
--   global_logistics_agents          INHERITABLE_OR_DECISION -- agents keep their user
--   global_logistics_agent_rates     PLATFORM_GLOBAL          -- price card, no subject
--   global_logistics_audit           PLATFORM_GLOBAL          -- actor trail
-- ============================================================

-- 1. Grants and agents whose user account no longer exists (would only be
--    possible if the FK were dropped; the columns are the link).
SELECT 'global_logistics_country_grants' AS table_name, COUNT(*) AS orphaned_rows
FROM "global_logistics_country_grants" g
WHERE NOT EXISTS (SELECT 1 FROM "users" u WHERE u."id" = g."user_id");

SELECT 'global_logistics_agents' AS table_name, COUNT(*) AS orphaned_rows
FROM "global_logistics_agents" a
WHERE NOT EXISTS (SELECT 1 FROM "users" u WHERE u."id" = a."user_id");

-- 2. Total row counts, as context.
SELECT 'global_logistics_country_grants' AS table_name, COUNT(*) AS total_rows FROM "global_logistics_country_grants"
UNION ALL
SELECT 'global_logistics_agents' AS table_name, COUNT(*) AS total_rows FROM "global_logistics_agents"
UNION ALL
SELECT 'global_logistics_agent_rates' AS table_name, COUNT(*) AS total_rows FROM "global_logistics_agent_rates"
UNION ALL
SELECT 'global_logistics_audit' AS table_name, COUNT(*) AS total_rows FROM "global_logistics_audit";

-- 3. Grants for agents that are not registered agents (a grant without the
--    agent row it authorises — the case the country_scope policy exists to
--    keep out of the runtime's reach).
SELECT 'global_logistics_country_grants' AS table_name, COUNT(*) AS grant_without_agent_rows
FROM "global_logistics_country_grants" g
WHERE NOT EXISTS (
  SELECT 1 FROM "global_logistics_agents" a WHERE a."user_id" = g."user_id"
);
