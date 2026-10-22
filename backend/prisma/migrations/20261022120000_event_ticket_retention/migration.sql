-- Event-ticket retention: public delisting first, controlled cleanup second.
-- No foreign key from cleanup state to events/tickets is intentional: deleting
-- an unsold listing must never cascade away its audit trail or purchase data.

DO $$ BEGIN
  CREATE TYPE "EventTicketListingStatus" AS ENUM ('ACTIVE', 'DELISTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE "EventTicketCleanupStatus" AS ENUM ('SCHEDULED', 'PROCESSING', 'DEFERRED', 'COMPLETED', 'FAILED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE "EventTicketCleanupPolicy" AS ENUM ('EVENT_END', 'EVENT_CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE "events" ADD COLUMN IF NOT EXISTS "time_zone" TEXT NOT NULL DEFAULT 'UTC';
ALTER TABLE "events" ADD COLUMN IF NOT EXISTS "cancelled_at" TIMESTAMP(3);
-- Legacy cancelled rows need a cancellation anchor, not their event end time.
-- updated_at is the closest existing server-side cancellation proxy; all new
-- cancellations write cancelled_at explicitly in the event service.
UPDATE "events" SET "cancelled_at" = "updated_at"
WHERE "status" = 'CANCELLED' AND "cancelled_at" IS NULL;

ALTER TABLE "event_tickets"
  ADD COLUMN IF NOT EXISTS "listing_status" "EventTicketListingStatus" NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "event_tickets" ADD COLUMN IF NOT EXISTS "delisted_at" TIMESTAMP(3);
ALTER TABLE "ticket_purchases" ADD COLUMN IF NOT EXISTS "access_revoked_at" TIMESTAMP(3);
ALTER TABLE "ticket_purchases" ADD COLUMN IF NOT EXISTS "access_revoked_reason" TEXT;

CREATE TABLE IF NOT EXISTS "event_ticket_cleanups" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "ticket_id" INTEGER NOT NULL,
  "event_id" INTEGER NOT NULL,
  "event_title" TEXT NOT NULL,
  "ticket_name" TEXT NOT NULL,
  "status" "EventTicketCleanupStatus" NOT NULL DEFAULT 'SCHEDULED',
  "policy" "EventTicketCleanupPolicy" NOT NULL,
  "retention_anchor" TIMESTAMP(3) NOT NULL,
  "retention_days" INTEGER NOT NULL,
  "time_zone" TEXT NOT NULL,
  "scheduled_for" TIMESTAMP(3) NOT NULL,
  "attempt_count" INTEGER NOT NULL DEFAULT 0,
  "last_attempt_at" TIMESTAMP(3),
  "next_retry_at" TIMESTAMP(3),
  "processing_token" TEXT,
  "lease_until" TIMESTAMP(3),
  "deferral_reason" TEXT,
  "override_reason" TEXT,
  "last_error" TEXT,
  "listing_removed_at" TIMESTAMP(3),
  "purchase_count" INTEGER NOT NULL DEFAULT 0,
  "access_revoked_count" INTEGER NOT NULL DEFAULT 0,
  "public_listing_count" INTEGER NOT NULL DEFAULT 0,
  "outcome" TEXT,
  "permanently_deleted_at" TIMESTAMP(3),
  "processed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "event_ticket_cleanups_ticket_id_key" UNIQUE ("ticket_id")
);

CREATE INDEX IF NOT EXISTS "events_status_end_time_idx" ON "events"("status", "end_time");
CREATE INDEX IF NOT EXISTS "event_tickets_listing_status_idx" ON "event_tickets"("listing_status");
CREATE INDEX IF NOT EXISTS "event_ticket_cleanups_event_id_idx" ON "event_ticket_cleanups"("event_id");
CREATE INDEX IF NOT EXISTS "event_ticket_cleanups_status_scheduled_for_idx" ON "event_ticket_cleanups"("status", "scheduled_for");
CREATE INDEX IF NOT EXISTS "event_ticket_cleanups_status_next_retry_at_idx" ON "event_ticket_cleanups"("status", "next_retry_at");
CREATE INDEX IF NOT EXISTS "event_ticket_cleanups_lease_until_idx" ON "event_ticket_cleanups"("lease_until");
CREATE INDEX IF NOT EXISTS "event_ticket_cleanups_processing_token_idx" ON "event_ticket_cleanups"("processing_token");
CREATE INDEX IF NOT EXISTS "event_ticket_cleanups_tenant_id_idx" ON "event_ticket_cleanups"("tenant_id");

GRANT SELECT, INSERT, UPDATE, DELETE ON "event_ticket_cleanups" TO wmpc_runtime;
GRANT USAGE, SELECT ON SEQUENCE "event_ticket_cleanups_id_seq" TO wmpc_runtime;
ALTER TABLE "event_ticket_cleanups" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "event_ticket_cleanups" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "event_ticket_cleanups";
CREATE POLICY tenant_isolation ON "event_ticket_cleanups" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
