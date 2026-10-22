-- Event-ticket retention cleanup — SELECT-only backfill classifier.
-- New rows are stamped from their associated event by the synchronizer. A
-- fresh database should return no unstamped rows; investigate any legacy NULL
-- tenant before enabling tenant-only writes. The platform cleanup worker uses
-- its explicit SUPER_ADMIN service context only for cross-tenant scheduling.
SELECT 'event_ticket_cleanups' AS table_name;
