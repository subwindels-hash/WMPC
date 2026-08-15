-- Backfill audit for 20260815040000_ng_services_completion (SELECT-only).
-- All three tables are brand new (session 35) — starts empty; kept for
-- coverage-invariant parity (tenantRlsBackfillAuditCoverage.test.ts).
-- Classification: flight_airlines/flight_routes PLATFORM_GLOBAL(seed);
-- flight_bookings INHERITABLE(fk) — from users / nigerian_service_orders.
SELECT 'flight_airlines' AS table_name, COUNT(*) AS null_tenant_rows FROM "flight_airlines" WHERE "tenant_id" IS NULL
UNION ALL SELECT 'flight_routes', COUNT(*) FROM "flight_routes" WHERE "tenant_id" IS NULL
UNION ALL SELECT 'flight_bookings', COUNT(*) FROM "flight_bookings" WHERE "tenant_id" IS NULL;

SELECT 'flight_airlines' AS table_name, COUNT(*) AS total_rows FROM "flight_airlines"
UNION ALL SELECT 'flight_routes', COUNT(*) FROM "flight_routes"
UNION ALL SELECT 'flight_bookings', COUNT(*) FROM "flight_bookings";
