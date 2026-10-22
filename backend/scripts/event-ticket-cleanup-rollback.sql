-- Rollback for 20261022120000_event_ticket_retention.
-- WARNING: this cannot restore unsold listings already permanently deleted or
-- QR access artefacts already revoked. Take/verify a backup before rollback.
DROP TABLE IF EXISTS "event_ticket_cleanups";
DROP TYPE IF EXISTS "EventTicketCleanupPolicy";
DROP TYPE IF EXISTS "EventTicketCleanupStatus";

ALTER TABLE "ticket_purchases" DROP COLUMN IF EXISTS "access_revoked_reason";
ALTER TABLE "ticket_purchases" DROP COLUMN IF EXISTS "access_revoked_at";
ALTER TABLE "event_tickets" DROP COLUMN IF EXISTS "delisted_at";
ALTER TABLE "event_tickets" DROP COLUMN IF EXISTS "listing_status";
DROP TYPE IF EXISTS "EventTicketListingStatus";
ALTER TABLE "events" DROP COLUMN IF EXISTS "cancelled_at";
ALTER TABLE "events" DROP COLUMN IF EXISTS "time_zone";
DROP INDEX IF EXISTS "events_status_end_time_idx";
