-- Realtime event outbox — SELECT-only legacy tenant-attribution audit.
-- Producers stamp tenant_id from the source entity; platform-public rows may
-- intentionally remain NULL and are classified by the existing outbox policy.
SELECT 'realtime_events' AS table_name;
