-- ============================================================
-- WMPC Operational SQL — Gift Card Public API backfill audit
-- Added with tenant RLS for API idempotency and webhook delivery rows.
-- Read-only: run against a staging/production data copy before rollout.
-- Do not assign tenant IDs automatically until results are reviewed.
-- ============================================================

-- Per-table NULL-tenant count and total.
SELECT 'api_idempotency_keys' AS tbl,
       count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed,
       count(*) AS total
FROM api_idempotency_keys
UNION ALL
SELECT 'webhook_deliveries',
       count(*) FILTER (WHERE tenant_id IS NULL),
       count(*)
FROM webhook_deliveries
ORDER BY tbl;

-- Read-only ownership-consistency probes. These tables have no declared FK
-- constraints in the schema, so inspect both explicit tenant_id and the
-- referenced owner before deciding any repair:
--   api_idempotency_keys.api_key_id -> api_keys.id / api_keys.tenant_id
--   webhook_deliveries.endpoint_id -> webhook_endpoints.id / tenant_id
SELECT i.id, i.tenant_id AS row_tenant_id, k.tenant_id AS api_key_tenant_id
FROM api_idempotency_keys i
LEFT JOIN api_keys k ON k.id = i.api_key_id
WHERE i.tenant_id IS DISTINCT FROM k.tenant_id
ORDER BY i.id;

SELECT d.id, d.tenant_id AS row_tenant_id, e.tenant_id AS endpoint_tenant_id
FROM webhook_deliveries d
LEFT JOIN webhook_endpoints e ON e.id = d.endpoint_id
WHERE d.tenant_id IS DISTINCT FROM e.tenant_id
ORDER BY d.id;
