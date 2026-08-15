-- Rollback for 20260815040000_ng_services_completion (session 35).
-- Enum values cannot be dropped safely once referenced — they are left in
-- place (PostgreSQL cannot remove enum labels without recreating the type);
-- this rollback drops only the three new tables and the four additive
-- nullable columns on nigerian_service_orders.
BEGIN;
DROP TABLE IF EXISTS "flight_bookings";
DROP TABLE IF EXISTS "flight_routes";
DROP TABLE IF EXISTS "flight_airlines";
ALTER TABLE "nigerian_service_orders" DROP COLUMN IF EXISTS "renewal_count";
ALTER TABLE "nigerian_service_orders" DROP COLUMN IF EXISTS "resource_assigned_to";
ALTER TABLE "nigerian_service_orders" DROP COLUMN IF EXISTS "resource_suspended_at";
ALTER TABLE "nigerian_service_orders" DROP COLUMN IF EXISTS "resource_expires_at";
COMMIT;
