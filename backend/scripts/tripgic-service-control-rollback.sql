-- Rollback for 20261101130000_tripgic_service_control.
-- Destructive to TripGic operational logs and optional switches. Export evidence
-- first. Existing flight orders/payments/ledger rows are deliberately retained.
BEGIN;
SELECT set_config('app.platform_role', 'SUPER_ADMIN', true);
SELECT set_config('app.tenant_id', '', true);
-- Fail closed before removing the control plane. The old speculative adapter
-- must not be re-enabled by a rollback.
UPDATE "flight_suppliers" SET "is_enabled" = false, "status" = 'DISABLED',
  "contract_verified_at" = NULL, "contract_verified_by" = NULL WHERE "code" = 'TRIPGIC';
DROP TABLE IF EXISTS "tripgic_api_logs";
DROP TABLE IF EXISTS "tripgic_service_configs";
ALTER TABLE "flight_supplier_secrets"
  DROP COLUMN IF EXISTS "sandbox_encrypted_bundle",
  DROP COLUMN IF EXISTS "live_encrypted_bundle",
  DROP COLUMN IF EXISTS "sandbox_rotated_at",
  DROP COLUMN IF EXISTS "live_rotated_at";
DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261101130000_tripgic_service_control';
COMMIT;
