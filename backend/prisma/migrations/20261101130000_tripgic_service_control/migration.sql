-- TripGic control plane. Additive and idempotent; no supplier is activated by
-- this migration except the primary flight switch on a fresh, unconfigured row.
-- The preceding flight migration FORCEd RLS on flight_suppliers. Deployment
-- roles must assert the platform super-admin GUC for this configuration update;
-- the SET LOCAL is transaction-scoped and cannot leak into request sessions.
SELECT set_config('app.platform_role', 'SUPER_ADMIN', true);
SELECT set_config('app.tenant_id', '', true);

ALTER TABLE "flight_supplier_secrets"
  ADD COLUMN IF NOT EXISTS "sandbox_encrypted_bundle" TEXT,
  ADD COLUMN IF NOT EXISTS "live_encrypted_bundle" TEXT,
  ADD COLUMN IF NOT EXISTS "sandbox_rotated_at" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "live_rotated_at" TIMESTAMPTZ;

-- Preserve an existing environment's credentials when upgrading. Never copy
-- sandbox credentials into production or vice versa.
UPDATE "flight_supplier_secrets" s
SET "sandbox_encrypted_bundle" = COALESCE(s."sandbox_encrypted_bundle", s."encrypted_bundle"),
    "sandbox_rotated_at" = COALESCE(s."sandbox_rotated_at", s."rotated_at")
FROM "flight_suppliers" f
WHERE f."id" = s."supplier_id" AND f."code" = 'TRIPGIC' AND f."environment" = 'sandbox';
UPDATE "flight_supplier_secrets" s
SET "live_encrypted_bundle" = COALESCE(s."live_encrypted_bundle", s."encrypted_bundle"),
    "live_rotated_at" = COALESCE(s."live_rotated_at", s."rotated_at")
FROM "flight_suppliers" f
WHERE f."id" = s."supplier_id" AND f."code" = 'TRIPGIC' AND f."environment" = 'live';

CREATE TABLE IF NOT EXISTS "tripgic_service_configs" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "service_key" TEXT NOT NULL UNIQUE,
  "is_enabled" BOOLEAN NOT NULL DEFAULT false,
  "updated_by" INTEGER,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "tripgic_service_configs_tenant_id_idx" ON "tripgic_service_configs"("tenant_id");

CREATE TABLE IF NOT EXISTS "tripgic_api_logs" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "service_key" TEXT NOT NULL,
  "environment" TEXT NOT NULL,
  "operation" TEXT NOT NULL,
  "endpoint" TEXT NOT NULL,
  "method" TEXT NOT NULL DEFAULT 'POST',
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "http_status" INTEGER,
  "latency_ms" INTEGER,
  "request_hash" TEXT,
  "response_hash" TEXT,
  "request_summary" JSONB NOT NULL DEFAULT '{}',
  "response_summary" JSONB NOT NULL DEFAULT '{}',
  "error_code" TEXT,
  "retryable" BOOLEAN NOT NULL DEFAULT false,
  "retry_count" INTEGER NOT NULL DEFAULT 0,
  "retry_of" INTEGER,
  "actor_id" INTEGER,
  "booking_ref" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "completed_at" TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS "tripgic_api_logs_tenant_id_idx" ON "tripgic_api_logs"("tenant_id");
CREATE INDEX IF NOT EXISTS "tripgic_api_logs_service_key_created_at_idx" ON "tripgic_api_logs"("service_key", "created_at");
CREATE INDEX IF NOT EXISTS "tripgic_api_logs_status_created_at_idx" ON "tripgic_api_logs"("status", "created_at");
CREATE INDEX IF NOT EXISTS "tripgic_api_logs_retry_of_idx" ON "tripgic_api_logs"("retry_of");

INSERT INTO "tripgic_service_configs" ("service_key", "is_enabled")
VALUES ('HOTELS', false), ('TRANSFERS', false), ('CARS', false), ('ACTIVITIES', false),
       ('TOUR_PACKAGES', false), ('TRAINS', false), ('VISAS', false), ('LOUNGES', false),
       ('MEET_GREET', false), ('ESIMS', false), ('FAST_TRACK', false)
ON CONFLICT ("service_key") DO NOTHING;

-- The previous adapter advertised unverified booking capabilities. Remove those
-- claims on every installation. Existing explicit disable decisions are kept.
UPDATE "flight_suppliers"
SET "priority" = 1,
    "capabilities" = '{"domestic":true,"international":true,"oneWay":true,"return":false,"multiCity":false,"ticketing":false,"cancellation":false,"refund":false,"reschedule":false,"ancillaries":false,"airlineList":false,"bookingContractVerified":false}'::jsonb,
    "supported_currencies" = '[]'::jsonb,
    "contract_verified_at" = NULL,
    "contract_verified_by" = NULL,
    "is_enabled" = CASE WHEN "status" = 'PENDING_CREDENTIALS' AND NOT EXISTS (SELECT 1 FROM "flight_supplier_secrets" WHERE "supplier_id" = "flight_suppliers"."id") THEN true ELSE "is_enabled" END,
    "notes" = 'Primary TripGic service. Search connectivity only until the full supplier contract is certified.'
WHERE "code" = 'TRIPGIC';

-- Static policy statements are intentional: the repository's RLS census checks
-- these as well as the migration loops used by older verticals.
ALTER TABLE "tripgic_service_configs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tripgic_service_configs" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "tripgic_service_configs";
CREATE POLICY tenant_isolation ON "tripgic_service_configs" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR ( "tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL) OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());
ALTER TABLE "tripgic_api_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tripgic_api_logs" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "tripgic_api_logs";
CREATE POLICY tenant_isolation ON "tripgic_api_logs" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR ( "tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL) OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());

DO $$ BEGIN
  GRANT SELECT, INSERT, UPDATE, DELETE ON "tripgic_service_configs", "tripgic_api_logs" TO wmpc_runtime;
  GRANT USAGE, SELECT ON SEQUENCE "tripgic_service_configs_id_seq", "tripgic_api_logs_id_seq" TO wmpc_runtime;
EXCEPTION WHEN undefined_object THEN NULL; END $$;
