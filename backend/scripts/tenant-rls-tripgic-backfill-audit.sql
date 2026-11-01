-- ============================================================
-- TripGic travel service control plane (20261101130000_tripgic_service_control)
-- — backfill audit
--
-- tripgic_service_configs  per-tenant switch/kill-switch state for the travel
--                          supplier integration (fail-closed control plane).
-- tripgic_api_logs         request log for every TripGic call, including the
--                          refusal path when the control plane is off.
--
-- Both carry a nullable tenant_id and ship ENABLE + FORCE RLS with the standard
-- tenant_isolation policy in the same migration. A row attributed to the wrong
-- tenant would leak one tenant's travel configuration or request history to
-- another, so the mismatches below must be read before being written off.
-- A NULL tenant_id is legitimate for the platform-wide configuration row and
-- for calls made before a tenant is resolved; a non-NULL value pointing at a
-- different tenant is not.
--
-- SELECT-only: this file never mutates rows.
--   tripgic_service_configs  INHERITABLE_OR_DECISION -- platform default keeps NULL
--   tripgic_api_logs         INHERITABLE_OR_DECISION -- pre-resolution calls keep NULL
-- ============================================================

-- 1. Control-plane rows with no tenant attribution.
SELECT 'tripgic_service_configs' AS table_name, COUNT(*) AS null_tenant_rows
FROM "tripgic_service_configs" WHERE "tenant_id" IS NULL;

-- 2. Logged supplier calls with no tenant attribution.
SELECT 'tripgic_api_logs' AS table_name, COUNT(*) AS null_tenant_rows
FROM "tripgic_api_logs" WHERE "tenant_id" IS NULL;

-- 3. Total row counts, as context for the unattributed numbers.
SELECT 'tripgic_service_configs' AS table_name, COUNT(*) AS total_rows FROM "tripgic_service_configs"
UNION ALL
SELECT 'tripgic_api_logs' AS table_name, COUNT(*) AS total_rows FROM "tripgic_api_logs";

-- 4. Calls whose tenant has no configuration row — the case the policy exists
--    to prevent.
SELECT 'tripgic_api_logs' AS table_name, COUNT(*) AS orphaned_rows
FROM "tripgic_api_logs" l
WHERE l."tenant_id" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM "tripgic_service_configs" c
    WHERE c."tenant_id" IS NOT DISTINCT FROM l."tenant_id"
  );
