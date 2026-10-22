CREATE TABLE IF NOT EXISTS "realtime_events" (
  "id" BIGSERIAL PRIMARY KEY,
  "event_id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" INTEGER,
  "event_type" TEXT NOT NULL,
  "entity_type" TEXT NOT NULL,
  "entity_id" INTEGER,
  "target_user_ids" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
  "target_roles" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "target_tenant" BOOLEAN NOT NULL DEFAULT FALSE,
  "is_public" BOOLEAN NOT NULL DEFAULT FALSE,
  "payload" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "last_error" TEXT,
  "locked_until" TIMESTAMPTZ,
  "published_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "realtime_events_event_id_key" UNIQUE ("event_id")
);
CREATE INDEX IF NOT EXISTS "realtime_events_tenant_id_id_idx" ON "realtime_events" ("tenant_id", "id");
CREATE INDEX IF NOT EXISTS "realtime_events_delivery_idx" ON "realtime_events" ("published_at", "locked_until", "id");
CREATE INDEX IF NOT EXISTS "realtime_events_target_user_ids_gin_idx" ON "realtime_events" USING GIN ("target_user_ids");
CREATE INDEX IF NOT EXISTS "realtime_events_target_roles_gin_idx" ON "realtime_events" USING GIN ("target_roles");

GRANT SELECT, INSERT, UPDATE, DELETE ON "realtime_events" TO wmpc_runtime;
GRANT USAGE, SELECT ON SEQUENCE "realtime_events_id_seq" TO wmpc_runtime;

ALTER TABLE "realtime_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "realtime_events" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "realtime_events";
CREATE POLICY tenant_isolation ON "realtime_events" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
    OR NULLIF(current_setting('app.service_identity', true), '') = 'realtime.outbox'
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
    OR NULLIF(current_setting('app.service_identity', true), '') = 'realtime.outbox'
  );

-- Public catalog invalidations are replayable from every tenant context.
-- This SELECT-only policy does not allow tenant clients to insert or mutate
-- public event rows; writes remain tenant-stamped or outbox-service scoped.
DROP POLICY IF EXISTS realtime_public_read ON "realtime_events";
CREATE POLICY realtime_public_read ON "realtime_events" FOR SELECT TO wmpc_runtime
  USING ("is_public" = TRUE);

-- CONTROL_ADMIN is a platform-wide read-only role in the existing API. Let it
-- replay only rows explicitly addressed to that role, while preserving the
-- tenant/user filters for every other role.
DROP POLICY IF EXISTS realtime_control_admin_read ON "realtime_events";
CREATE POLICY realtime_control_admin_read ON "realtime_events" FOR SELECT TO wmpc_runtime
  USING (
    NULLIF(current_setting('app.platform_role', true), '') = 'CONTROL_ADMIN'
    AND "target_roles" @> ARRAY['CONTROL_ADMIN']::TEXT[]
  );
