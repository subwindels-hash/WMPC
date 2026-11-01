-- ============================================================
-- WMPC Flight Booking Platform — multi-supplier integration
-- 2026-10-31
--
-- Additive and idempotent. Nothing in this migration touches the
-- legacy `flight_airlines` / `flight_routes` / `flight_bookings`
-- tables used by `/api/v1/ng/flights`.
--
-- The rows seeded here are configuration, not claims:
--   * every supplier starts DISABLED with status PENDING_CREDENTIALS;
--   * every supplier/airline coverage row starts UNVERIFIED.
-- A supplier may only be enabled for a market after its credentials
-- are stored and a real probe verifies coverage (see
-- `npm run flights:verify`).
-- ============================================================

-- ---------- 1. Suppliers ----------
CREATE TABLE IF NOT EXISTS "flight_suppliers" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "kind" TEXT NOT NULL DEFAULT 'AGGREGATOR',
  "status" TEXT NOT NULL DEFAULT 'PENDING_CREDENTIALS',
  "environment" TEXT NOT NULL DEFAULT 'sandbox',
  "base_url" TEXT,
  "priority" INTEGER NOT NULL DEFAULT 100,
  "timeout_ms" INTEGER NOT NULL DEFAULT 15000,
  "capabilities" JSONB NOT NULL DEFAULT '{}',
  "supported_currencies" JSONB NOT NULL DEFAULT '[]',
  "commission_percent" DECIMAL(6,3) NOT NULL DEFAULT 0,
  "markup_percent" DECIMAL(6,3) NOT NULL DEFAULT 0,
  "markup_fixed" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "is_enabled" BOOLEAN NOT NULL DEFAULT false,
  "contract_verified_at" TIMESTAMP(3),
  "contract_verified_by" INTEGER,
  "credential_rotation_days" INTEGER NOT NULL DEFAULT 90,
  "last_health_at" TIMESTAMP(3),
  "last_health_status" TEXT,
  "last_health_latency_ms" INTEGER,
  "last_error" TEXT,
  "notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "flight_suppliers_code_key" ON "flight_suppliers" ("code");
CREATE INDEX IF NOT EXISTS "flight_suppliers_tenant_id_idx" ON "flight_suppliers" ("tenant_id");
CREATE INDEX IF NOT EXISTS "flight_suppliers_is_enabled_status_idx" ON "flight_suppliers" ("is_enabled", "status");

-- ---------- 2. Encrypted supplier credentials ----------
CREATE TABLE IF NOT EXISTS "flight_supplier_secrets" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "supplier_id" INTEGER NOT NULL REFERENCES "flight_suppliers"("id") ON DELETE CASCADE,
  "encrypted_bundle" TEXT NOT NULL,
  "key_version" TEXT NOT NULL DEFAULT 'v1',
  "field_names" JSONB NOT NULL DEFAULT '[]',
  "rotated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "rotated_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "flight_supplier_secrets_supplier_id_key" ON "flight_supplier_secrets" ("supplier_id");
CREATE INDEX IF NOT EXISTS "flight_supplier_secrets_tenant_id_idx" ON "flight_supplier_secrets" ("tenant_id");

-- ---------- 3. Supplier ↔ airline coverage evidence ----------
CREATE TABLE IF NOT EXISTS "flight_supplier_airlines" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "supplier_id" INTEGER NOT NULL REFERENCES "flight_suppliers"("id") ON DELETE CASCADE,
  "airline_code" TEXT NOT NULL,
  "airline_name" TEXT NOT NULL,
  "domestic" BOOLEAN NOT NULL DEFAULT false,
  "international" BOOLEAN NOT NULL DEFAULT false,
  "coverage_status" TEXT NOT NULL DEFAULT 'UNVERIFIED',
  "evidence" JSONB NOT NULL DEFAULT '{}',
  "verified_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "flight_supplier_airlines_supplier_id_airline_code_key"
  ON "flight_supplier_airlines" ("supplier_id", "airline_code");
CREATE INDEX IF NOT EXISTS "flight_supplier_airlines_tenant_id_idx" ON "flight_supplier_airlines" ("tenant_id");
CREATE INDEX IF NOT EXISTS "flight_supplier_airlines_airline_code_coverage_status_idx"
  ON "flight_supplier_airlines" ("airline_code", "coverage_status");

-- ---------- 4. Airline profiles (logos, domestic flag) ----------
CREATE TABLE IF NOT EXISTS "flight_airline_profiles" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "iata_code" TEXT NOT NULL,
  "icao_code" TEXT,
  "name" TEXT NOT NULL,
  "country_code" TEXT NOT NULL,
  "logo_url" TEXT,
  "is_domestic_ng" BOOLEAN NOT NULL DEFAULT false,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "flight_airline_profiles_iata_code_key" ON "flight_airline_profiles" ("iata_code");
CREATE INDEX IF NOT EXISTS "flight_airline_profiles_tenant_id_idx" ON "flight_airline_profiles" ("tenant_id");
CREATE INDEX IF NOT EXISTS "flight_airline_profiles_is_domestic_ng_is_active_idx"
  ON "flight_airline_profiles" ("is_domestic_ng", "is_active");

-- ---------- 5. Airports ----------
CREATE TABLE IF NOT EXISTS "flight_airports" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "city" TEXT NOT NULL,
  "country_code" TEXT NOT NULL,
  "timezone" TEXT NOT NULL DEFAULT 'Africa/Lagos',
  "is_domestic_ng" BOOLEAN NOT NULL DEFAULT false,
  "latitude" DECIMAL(10,7),
  "longitude" DECIMAL(10,7),
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "flight_airports_code_key" ON "flight_airports" ("code");
CREATE INDEX IF NOT EXISTS "flight_airports_tenant_id_idx" ON "flight_airports" ("tenant_id");
CREATE INDEX IF NOT EXISTS "flight_airports_country_code_is_active_idx" ON "flight_airports" ("country_code", "is_active");

-- ---------- 6. Markup / commission rules ----------
CREATE TABLE IF NOT EXISTS "flight_markup_rules" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "supplier_id" INTEGER REFERENCES "flight_suppliers"("id") ON DELETE CASCADE,
  "airline_code" TEXT,
  "origin" TEXT,
  "destination" TEXT,
  "cabin" TEXT,
  "category" TEXT,
  "commission_percent" DECIMAL(6,3) NOT NULL DEFAULT 0,
  "markup_percent" DECIMAL(6,3) NOT NULL DEFAULT 0,
  "markup_fixed" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "priority" INTEGER NOT NULL DEFAULT 100,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "flight_markup_rules_tenant_id_idx" ON "flight_markup_rules" ("tenant_id");
CREATE INDEX IF NOT EXISTS "flight_markup_rules_is_active_priority_idx" ON "flight_markup_rules" ("is_active", "priority");

-- ---------- 7. Searches ----------
CREATE TABLE IF NOT EXISTS "flight_search_requests" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "search_ref" TEXT NOT NULL,
  "user_id" INTEGER,
  "query" JSONB NOT NULL DEFAULT '{}',
  "trip_type" TEXT NOT NULL,
  "origin" TEXT NOT NULL,
  "destination" TEXT NOT NULL,
  "depart_date" DATE NOT NULL,
  "return_date" DATE,
  "cabin" TEXT NOT NULL DEFAULT 'ECONOMY',
  "adults" INTEGER NOT NULL DEFAULT 1,
  "children" INTEGER NOT NULL DEFAULT 0,
  "infants" INTEGER NOT NULL DEFAULT 0,
  "currency" CHAR(3) NOT NULL DEFAULT 'NGN',
  "category" TEXT NOT NULL DEFAULT 'DOMESTIC',
  "status" TEXT NOT NULL DEFAULT 'COMPLETED',
  "suppliers_queried" JSONB NOT NULL DEFAULT '[]',
  "suppliers_succeeded" JSONB NOT NULL DEFAULT '[]',
  "suppliers_failed" JSONB NOT NULL DEFAULT '[]',
  "offer_count" INTEGER NOT NULL DEFAULT 0,
  "duration_ms" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "flight_search_requests_search_ref_key" ON "flight_search_requests" ("search_ref");
CREATE INDEX IF NOT EXISTS "flight_search_requests_tenant_id_idx" ON "flight_search_requests" ("tenant_id");
CREATE INDEX IF NOT EXISTS "flight_search_requests_user_id_created_at_idx" ON "flight_search_requests" ("user_id", "created_at");
CREATE INDEX IF NOT EXISTS "flight_search_requests_origin_destination_depart_date_idx"
  ON "flight_search_requests" ("origin", "destination", "depart_date");

-- ---------- 8. Offers (live supplier snapshots) ----------
CREATE TABLE IF NOT EXISTS "flight_offers" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "search_id" INTEGER NOT NULL,
  "supplier_id" INTEGER NOT NULL REFERENCES "flight_suppliers"("id") ON DELETE CASCADE,
  "offer_ref" TEXT NOT NULL,
  "supplier_offer_id" TEXT NOT NULL,
  "airline_code" TEXT NOT NULL,
  "airline_name" TEXT NOT NULL,
  "airline_logo_url" TEXT,
  "trip_type" TEXT NOT NULL,
  "cabin" TEXT NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'DOMESTIC',
  "currency" CHAR(3) NOT NULL,
  "base_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "tax_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "supplier_total" DECIMAL(14,2) NOT NULL,
  "markup_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "commission_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "total_amount" DECIMAL(14,2) NOT NULL,
  "charge_currency" CHAR(3) NOT NULL DEFAULT 'NGN',
  "charge_amount" DECIMAL(14,2) NOT NULL,
  "fx_rate" DECIMAL(18,8) NOT NULL DEFAULT 1,
  "fare_brand" TEXT,
  "baggage" JSONB NOT NULL DEFAULT '{}',
  "fare_rules" JSONB NOT NULL DEFAULT '{}',
  "itinerary" JSONB NOT NULL DEFAULT '[]',
  "segments" JSONB NOT NULL DEFAULT '[]',
  "passenger_counts" JSONB NOT NULL DEFAULT '{}',
  "seats_remaining" INTEGER,
  "is_available" BOOLEAN NOT NULL DEFAULT true,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "raw" JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "flight_offers_offer_ref_key" ON "flight_offers" ("offer_ref");
CREATE INDEX IF NOT EXISTS "flight_offers_tenant_id_idx" ON "flight_offers" ("tenant_id");
CREATE INDEX IF NOT EXISTS "flight_offers_search_id_idx" ON "flight_offers" ("search_id");
CREATE INDEX IF NOT EXISTS "flight_offers_supplier_id_is_available_idx" ON "flight_offers" ("supplier_id", "is_available");
CREATE INDEX IF NOT EXISTS "flight_offers_airline_code_idx" ON "flight_offers" ("airline_code");

-- ---------- 9. Booking orders ----------
CREATE TABLE IF NOT EXISTS "flight_booking_orders" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "booking_ref" TEXT NOT NULL,
  "idempotency_key" TEXT NOT NULL,
  "user_id" INTEGER NOT NULL,
  "search_id" INTEGER,
  "offer_id" INTEGER,
  "supplier_id" INTEGER NOT NULL REFERENCES "flight_suppliers"("id"),
  "status" TEXT NOT NULL DEFAULT 'AWAITING_PAYMENT',
  "payment_status" TEXT NOT NULL DEFAULT 'PENDING',
  "trip_type" TEXT NOT NULL,
  "cabin" TEXT NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'DOMESTIC',
  "currency" CHAR(3) NOT NULL,
  "supplier_currency" CHAR(3) NOT NULL,
  "supplier_total" DECIMAL(14,2) NOT NULL,
  "base_fare" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "taxes" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "markup" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "commission" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "service_fee" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "total_amount" DECIMAL(14,2) NOT NULL,
  "charge_currency" CHAR(3) NOT NULL,
  "charge_amount" DECIMAL(14,2) NOT NULL,
  "fx_rate" DECIMAL(18,8) NOT NULL DEFAULT 1,
  "payment_method" TEXT,
  "payment_reference" TEXT,
  "payment_transaction_id" INTEGER,
  "paid_at" TIMESTAMP(3),
  "payment_verified_at" TIMESTAMP(3),
  "supplier_order_id" TEXT,
  "supplier_booking_ref" TEXT,
  "supplier_status" TEXT,
  "pnr" TEXT,
  "ticket_numbers" JSONB NOT NULL DEFAULT '[]',
  "ticketed_at" TIMESTAMP(3),
  "confirmed_at" TIMESTAMP(3),
  "cancelled_at" TIMESTAMP(3),
  "failure_code" TEXT,
  "failure_reason" TEXT,
  "contact" JSONB NOT NULL DEFAULT '{}',
  "passengers" JSONB NOT NULL DEFAULT '[]',
  "itinerary" JSONB NOT NULL DEFAULT '[]',
  "segments" JSONB NOT NULL DEFAULT '[]',
  "baggage" JSONB NOT NULL DEFAULT '{}',
  "fare_rules" JSONB NOT NULL DEFAULT '{}',
  "policy" JSONB NOT NULL DEFAULT '{}',
  "offer_snapshot" JSONB NOT NULL DEFAULT '{}',
  "supplier_reference" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "flight_booking_orders_booking_ref_key" ON "flight_booking_orders" ("booking_ref");
CREATE UNIQUE INDEX IF NOT EXISTS "flight_booking_orders_idempotency_key_key" ON "flight_booking_orders" ("idempotency_key");
CREATE UNIQUE INDEX IF NOT EXISTS "flight_booking_orders_payment_reference_key" ON "flight_booking_orders" ("payment_reference");
CREATE UNIQUE INDEX IF NOT EXISTS "flight_booking_orders_pnr_key" ON "flight_booking_orders" ("pnr");
CREATE INDEX IF NOT EXISTS "flight_booking_orders_tenant_id_idx" ON "flight_booking_orders" ("tenant_id");
CREATE INDEX IF NOT EXISTS "flight_booking_orders_user_id_status_idx" ON "flight_booking_orders" ("user_id", "status");
CREATE INDEX IF NOT EXISTS "flight_booking_orders_supplier_id_status_idx" ON "flight_booking_orders" ("supplier_id", "status");
CREATE INDEX IF NOT EXISTS "flight_booking_orders_status_created_at_idx" ON "flight_booking_orders" ("status", "created_at");
CREATE INDEX IF NOT EXISTS "flight_booking_orders_pnr_idx" ON "flight_booking_orders" ("pnr");

-- ---------- 10. Tickets ----------
CREATE TABLE IF NOT EXISTS "flight_tickets" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "booking_id" INTEGER NOT NULL REFERENCES "flight_booking_orders"("id") ON DELETE CASCADE,
  "passenger_index" INTEGER NOT NULL,
  "passenger_name" TEXT NOT NULL,
  "passenger_type" TEXT NOT NULL,
  "ticket_number" TEXT NOT NULL,
  "pnr" TEXT,
  "airline_code" TEXT NOT NULL,
  "flight_number" TEXT,
  "status" TEXT NOT NULL DEFAULT 'ISSUED',
  "issued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "document_number" TEXT,
  "raw" JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "flight_tickets_ticket_number_key" ON "flight_tickets" ("ticket_number");
CREATE INDEX IF NOT EXISTS "flight_tickets_tenant_id_idx" ON "flight_tickets" ("tenant_id");
CREATE INDEX IF NOT EXISTS "flight_tickets_booking_id_idx" ON "flight_tickets" ("booking_id");

-- ---------- 11. Booking timeline ----------
CREATE TABLE IF NOT EXISTS "flight_booking_events" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "booking_id" INTEGER NOT NULL REFERENCES "flight_booking_orders"("id") ON DELETE CASCADE,
  "event" TEXT NOT NULL,
  "detail" JSONB NOT NULL DEFAULT '{}',
  "actor" TEXT NOT NULL DEFAULT 'SYSTEM',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "flight_booking_events_tenant_id_idx" ON "flight_booking_events" ("tenant_id");
CREATE INDEX IF NOT EXISTS "flight_booking_events_booking_id_created_at_idx" ON "flight_booking_events" ("booking_id", "created_at");

-- ---------- 12. Payments (one row per attempt; reference is idempotent) ----------
CREATE TABLE IF NOT EXISTS "flight_payments" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "booking_id" INTEGER NOT NULL REFERENCES "flight_booking_orders"("id") ON DELETE CASCADE,
  "user_id" INTEGER NOT NULL,
  "method" TEXT NOT NULL,
  "gateway" TEXT,
  "reference" TEXT NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL,
  "currency" CHAR(3) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "provider_transaction_id" TEXT,
  "payment_transaction_id" INTEGER,
  "authorization_url" TEXT,
  "verified_at" TIMESTAMP(3),
  "failure_reason" TEXT,
  "metadata" JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "flight_payments_reference_key" ON "flight_payments" ("reference");
CREATE INDEX IF NOT EXISTS "flight_payments_tenant_id_idx" ON "flight_payments" ("tenant_id");
CREATE INDEX IF NOT EXISTS "flight_payments_booking_id_status_idx" ON "flight_payments" ("booking_id", "status");

-- ---------- 13. Supplier transactions (audit + reconciliation) ----------
CREATE TABLE IF NOT EXISTS "flight_supplier_transactions" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "booking_id" INTEGER,
  "supplier_id" INTEGER NOT NULL REFERENCES "flight_suppliers"("id") ON DELETE CASCADE,
  "operation" TEXT NOT NULL,
  "idempotency_key" TEXT,
  "supplier_reference" TEXT,
  "status" TEXT NOT NULL,
  "request_hash" TEXT,
  "response_hash" TEXT,
  "amount" DECIMAL(14,2),
  "currency" CHAR(3),
  "latency_ms" INTEGER,
  "error_code" TEXT,
  "error_message" TEXT,
  "reconciliation_status" TEXT NOT NULL DEFAULT 'PENDING',
  "reconciled_at" TIMESTAMP(3),
  "reconciled_by" INTEGER,
  "metadata" JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "flight_supplier_transactions_tenant_id_idx" ON "flight_supplier_transactions" ("tenant_id");
CREATE INDEX IF NOT EXISTS "flight_supplier_transactions_supplier_id_created_at_idx" ON "flight_supplier_transactions" ("supplier_id", "created_at");
CREATE INDEX IF NOT EXISTS "flight_supplier_transactions_booking_id_idx" ON "flight_supplier_transactions" ("booking_id");
CREATE INDEX IF NOT EXISTS "flight_supplier_transactions_reconciliation_status_idx" ON "flight_supplier_transactions" ("reconciliation_status");

-- ---------- 14. Refund / cancellation / reschedule requests ----------
CREATE TABLE IF NOT EXISTS "flight_refund_requests" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "booking_id" INTEGER NOT NULL REFERENCES "flight_booking_orders"("id") ON DELETE CASCADE,
  "user_id" INTEGER NOT NULL,
  "type" TEXT NOT NULL DEFAULT 'REFUND',
  "status" TEXT NOT NULL DEFAULT 'REQUESTED',
  "reason" TEXT,
  "requested_amount" DECIMAL(14,2),
  "approved_amount" DECIMAL(14,2),
  "currency" CHAR(3) NOT NULL DEFAULT 'NGN',
  "supplier_reference" TEXT,
  "refund_reference" TEXT,
  "admin_id" INTEGER,
  "admin_note" TEXT,
  "metadata" JSONB NOT NULL DEFAULT '{}',
  "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processed_at" TIMESTAMP(3),
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "flight_refund_requests_tenant_id_idx" ON "flight_refund_requests" ("tenant_id");
CREATE INDEX IF NOT EXISTS "flight_refund_requests_booking_id_status_idx" ON "flight_refund_requests" ("booking_id", "status");
CREATE INDEX IF NOT EXISTS "flight_refund_requests_status_requested_at_idx" ON "flight_refund_requests" ("status", "requested_at");

-- ---------- 15. Flight revenue ledger ----------
CREATE TABLE IF NOT EXISTS "flight_ledger_entries" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "booking_id" INTEGER NOT NULL,
  "entry_type" TEXT NOT NULL,
  "debit" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "credit" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "currency" CHAR(3) NOT NULL DEFAULT 'NGN',
  "amount_ngn" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "reference" TEXT NOT NULL,
  "description" TEXT,
  "metadata" JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "flight_ledger_entries_reference_key" ON "flight_ledger_entries" ("reference");
CREATE INDEX IF NOT EXISTS "flight_ledger_entries_tenant_id_idx" ON "flight_ledger_entries" ("tenant_id");
CREATE INDEX IF NOT EXISTS "flight_ledger_entries_booking_id_idx" ON "flight_ledger_entries" ("booking_id");
CREATE INDEX IF NOT EXISTS "flight_ledger_entries_entry_type_created_at_idx" ON "flight_ledger_entries" ("entry_type", "created_at");

-- ---------- 16. Supplier catalogue seed (all disabled, no credentials) ----------
INSERT INTO "flight_suppliers"
  ("code", "name", "kind", "status", "environment", "base_url", "priority", "timeout_ms",
   "capabilities", "supported_currencies", "notes")
VALUES
  ('DUFFEL', 'Duffel', 'NDC', 'PENDING_CREDENTIALS', 'sandbox', 'https://api.duffel.com', 10, 20000,
   '{"domestic": true, "international": true, "oneWay": true, "return": true, "multiCity": true, "ticketing": true, "cancellation": true, "refund": true, "reschedule": true, "ancillaries": true, "airlineList": true}',
   '["NGN","USD","EUR","GBP","AED"]',
   'Primary international NDC/GDS/LCC aggregator. Test mode uses Duffel Airways; live mode needs an approved Duffel account. Airline coverage must be probed — npm run flights:verify.'),
  ('TRIPGIC', 'Tripgic', 'AGGREGATOR', 'PENDING_CREDENTIALS', 'sandbox', NULL, 20, 30000,
   '{"domestic": true, "international": true, "oneWay": true, "return": true, "multiCity": true, "ticketing": true, "cancellation": true, "refund": true, "reschedule": false, "ancillaries": true, "airlineList": false}',
   '["NGN","USD","EUR","GBP"]',
   'GDS+NDC+LCC aggregator (700+ airline connections claimed). Full documented lifecycle incl. issue-ticket. Base URL and apikey/secretecode are issued at onboarding.'),
  ('TRIPS', 'Trips.ng Airline Vending', 'DOMESTIC', 'PENDING_CREDENTIALS', 'sandbox', 'https://api.staging.trips.ng', 30, 30000,
   '{"domestic": true, "international": true, "oneWay": true, "return": true, "multiCity": true, "ticketing": true, "cancellation": true, "refund": true, "reschedule": false, "ancillaries": false, "airlineList": false}',
   '["NGN","USD"]',
   'Nigerian airline vending/ticketing system with documented domestic and international endpoints and PNR/ticket issuance. Commercial onboarding required.'),
  ('TRAVU', 'Travu Africa', 'AGGREGATOR', 'PENDING_CREDENTIALS', 'sandbox', NULL, 60, 30000,
   '{"domestic": true, "international": true, "oneWay": true, "return": false, "multiCity": false, "ticketing": false, "cancellation": false, "refund": false, "reschedule": false, "ancillaries": false, "airlineList": false}',
   '["NGN"]',
   'Nigerian travel aggregator. Public flight documentation is beta/partial (bus API is the mature product); adapter is implemented defensively and must not be enabled until contract verification.'),
  ('TRAVELPORT', 'Travelport TripServices', 'GDS', 'PENDING_CREDENTIALS', 'sandbox', 'https://api.travelport.com', 40, 30000,
   '{"domestic": true, "international": true, "oneWay": true, "return": true, "multiCity": true, "ticketing": true, "cancellation": true, "refund": true, "reschedule": true, "ancillaries": true, "airlineList": true}',
   '["NGN","USD","EUR","GBP","AED"]',
   'GDS (400+ airlines). Requires an agency account plus IATA/ARC ticketing accreditation. Contract implemented against TripServices REST.'),
  ('SABRE', 'Sabre Dev Studio', 'GDS', 'PENDING_CREDENTIALS', 'sandbox', 'https://api.cert.sabre.com', 50, 30000,
   '{"domestic": true, "international": true, "oneWay": true, "return": true, "multiCity": true, "ticketing": false, "cancellation": true, "refund": false, "reschedule": false, "ancillaries": false, "airlineList": false}',
   '["NGN","USD","EUR","GBP"]',
   'GDS. Bargain Finder Max search + revalidate + PNR create. Ticket issuance requires ARC/IATA accreditation and is intentionally not executed by WMPC.'),
  ('AMADEUS', 'Amadeus Self-Service', 'GDS', 'PENDING_CREDENTIALS', 'sandbox', 'https://test.api.amadeus.com', 55, 30000,
   '{"domestic": true, "international": true, "oneWay": true, "return": true, "multiCity": true, "ticketing": true, "cancellation": true, "refund": false, "reschedule": false, "ancillaries": false, "airlineList": false}',
   '["NGN","USD","EUR","GBP"]',
   'Amadeus for Developers self-service. Flight Offers Search + Pricing + Flight Create Orders.'),
  ('SANDBOX', 'WMPC Contract Sandbox (test only)', 'SANDBOX', 'DISABLED', 'sandbox', NULL, 999, 5000,
   '{"domestic": true, "international": true, "oneWay": true, "return": true, "multiCity": true, "ticketing": true, "cancellation": true, "refund": true, "reschedule": true, "ancillaries": false, "airlineList": true, "testOnly": true}',
   '["NGN","USD"]',
   'Deterministic supplier-contract simulator used ONLY by automated tests and local development. Never enable in production.')
ON CONFLICT ("code") DO NOTHING;

-- ---------- 17. Airline profiles (IATA) ----------
INSERT INTO "flight_airline_profiles"
  ("iata_code", "icao_code", "name", "country_code", "logo_url", "is_domestic_ng")
VALUES
  ('P4', 'APK', 'Air Peace', 'NG', 'https://images.kiwi.com/airlines/64/P4.png', true),
  ('QI', 'IAN', 'Ibom Air', 'NG', 'https://images.kiwi.com/airlines/64/QI.png', true),
  ('U5', 'UNA', 'United Nigeria Airlines', 'NG', 'https://images.kiwi.com/airlines/64/U5.png', true),
  ('AJ', 'NIG', 'Aero Contractors', 'NG', 'https://images.kiwi.com/airlines/64/AJ.png', true),
  ('EK', 'UAE', 'Emirates', 'AE', 'https://images.kiwi.com/airlines/64/EK.png', false),
  ('QR', 'QTR', 'Qatar Airways', 'QA', 'https://images.kiwi.com/airlines/64/QR.png', false),
  ('TK', 'THY', 'Turkish Airlines', 'TR', 'https://images.kiwi.com/airlines/64/TK.png', false),
  ('ET', 'ETH', 'Ethiopian Airlines', 'ET', 'https://images.kiwi.com/airlines/64/ET.png', false),
  ('BA', 'BAW', 'British Airways', 'GB', 'https://images.kiwi.com/airlines/64/BA.png', false),
  ('AF', 'AFR', 'Air France', 'FR', 'https://images.kiwi.com/airlines/64/AF.png', false),
  ('KL', 'KLM', 'KLM Royal Dutch Airlines', 'NL', 'https://images.kiwi.com/airlines/64/KL.png', false),
  ('LH', 'DLH', 'Lufthansa', 'DE', 'https://images.kiwi.com/airlines/64/LH.png', false),
  ('MS', 'MSR', 'EgyptAir', 'EG', 'https://images.kiwi.com/airlines/64/MS.png', false),
  ('KQ', 'KQA', 'Kenya Airways', 'KE', 'https://images.kiwi.com/airlines/64/KQ.png', false),
  ('WB', 'RWD', 'RwandAir', 'RW', 'https://images.kiwi.com/airlines/64/WB.png', false),
  ('AT', 'RAM', 'Royal Air Maroc', 'MA', 'https://images.kiwi.com/airlines/64/AT.png', false),
  ('SA', 'SAA', 'South African Airways', 'ZA', 'https://images.kiwi.com/airlines/64/SA.png', false),
  ('ET', 'ETH', 'Ethiopian Airlines', 'ET', 'https://images.kiwi.com/airlines/64/ET.png', false)
ON CONFLICT ("iata_code") DO NOTHING;

-- ---------- 18. Airport catalogue ----------
INSERT INTO "flight_airports" ("code", "name", "city", "country_code", "timezone", "is_domestic_ng", "latitude", "longitude")
VALUES
  ('LOS', 'Murtala Muhammed International Airport', 'Lagos', 'NG', 'Africa/Lagos', true, 6.5774, 3.3212),
  ('ABV', 'Nnamdi Azikiwe International Airport', 'Abuja', 'NG', 'Africa/Lagos', true, 9.0068, 7.2632),
  ('PHC', 'Port Harcourt International Airport', 'Port Harcourt', 'NG', 'Africa/Lagos', true, 5.0155, 6.9496),
  ('KAN', 'Mallam Aminu Kano International Airport', 'Kano', 'NG', 'Africa/Lagos', true, 12.0476, 8.5246),
  ('ENU', 'Akanu Ibiam International Airport', 'Enugu', 'NG', 'Africa/Lagos', true, 6.4743, 7.5619),
  ('IBA', 'Ibadan Airport', 'Ibadan', 'NG', 'Africa/Lagos', true, 7.3625, 3.9783),
  ('BNI', 'Benin Airport', 'Benin City', 'NG', 'Africa/Lagos', true, 6.3170, 5.5995),
  ('CBQ', 'Margaret Ekpo International Airport', 'Calabar', 'NG', 'Africa/Lagos', true, 4.9760, 8.3472),
  ('QRW', 'Warri Airport', 'Warri', 'NG', 'Africa/Lagos', true, 5.5982, 5.8180),
  ('SKO', 'Sadiq Abubakar III International Airport', 'Sokoto', 'NG', 'Africa/Lagos', true, 13.0059, 5.2476),
  ('KAD', 'Kaduna International Airport', 'Kaduna', 'NG', 'Africa/Lagos', true, 10.6960, 7.3201),
  ('JOS', 'Yakubu Gowon Airport', 'Jos', 'NG', 'Africa/Lagos', true, 9.6397, 8.8690),
  ('ILR', 'Ilorin International Airport', 'Ilorin', 'NG', 'Africa/Lagos', true, 8.4932, 4.5945),
  ('MXJ', 'Minna Airport', 'Minna', 'NG', 'Africa/Lagos', true, 9.6522, 6.4623),
  ('YOL', 'Yola Airport', 'Yola', 'NG', 'Africa/Lagos', true, 9.2575, 12.4304),
  ('MIU', 'Maiduguri International Airport', 'Maiduguri', 'NG', 'Africa/Lagos', true, 11.8553, 13.0809),
  ('KAT', 'Katsina Airport', 'Katsina', 'NG', 'Africa/Lagos', true, 13.0078, 7.6605),
  ('AKR', 'Akure Airport', 'Akure', 'NG', 'Africa/Lagos', true, 7.2467, 5.3010),
  ('ABB', 'Asaba International Airport', 'Asaba', 'NG', 'Africa/Lagos', true, 6.2042, 6.6656),
  ('OWE', 'Sam Mbakwe International Cargo Airport', 'Owerri', 'NG', 'Africa/Lagos', true, 5.4271, 7.2064),
  ('QUO', 'Akwa Ibom International Airport', 'Uyo', 'NG', 'Africa/Lagos', true, 4.8725, 7.9990),
  ('ZAR', 'Zaria Airport', 'Zaria', 'NG', 'Africa/Lagos', true, 11.1302, 7.6858),
  ('BCU', 'Sir Abubakar Tafawa Balewa Airport', 'Bauchi', 'NG', 'Africa/Lagos', true, 10.4828, 9.7440),
  ('GMO', 'Gombe Lawanti International Airport', 'Gombe', 'NG', 'Africa/Lagos', true, 10.2989, 10.9000),
  ('DKA', 'Katsina Airport (Dutsin-Ma)', 'Dutsin-Ma', 'NG', 'Africa/Lagos', true, 12.0000, 7.5000),
  ('DXB', 'Dubai International Airport', 'Dubai', 'AE', 'Asia/Dubai', false, 25.2532, 55.3657),
  ('DOH', 'Hamad International Airport', 'Doha', 'QA', 'Asia/Qatar', false, 25.2731, 51.6081),
  ('IST', 'Istanbul Airport', 'Istanbul', 'TR', 'Europe/Istanbul', false, 41.2753, 28.7519),
  ('ADD', 'Bole International Airport', 'Addis Ababa', 'ET', 'Africa/Addis_Ababa', false, 8.9779, 38.7993),
  ('LHR', 'Heathrow Airport', 'London', 'GB', 'Europe/London', false, 51.4700, -0.4543),
  ('LGW', 'Gatwick Airport', 'London', 'GB', 'Europe/London', false, 51.1537, -0.1821),
  ('JFK', 'John F. Kennedy International Airport', 'New York', 'US', 'America/New_York', false, 40.6413, -73.7781),
  ('CDG', 'Charles de Gaulle Airport', 'Paris', 'FR', 'Europe/Paris', false, 49.0097, 2.5479),
  ('AMS', 'Schiphol Airport', 'Amsterdam', 'NL', 'Europe/Amsterdam', false, 52.3105, 4.7683),
  ('FRA', 'Frankfurt Airport', 'Frankfurt', 'DE', 'Europe/Berlin', false, 50.0379, 8.5622),
  ('JNB', 'O.R. Tambo International Airport', 'Johannesburg', 'ZA', 'Africa/Johannesburg', false, -26.1367, 28.2411),
  ('CPT', 'Cape Town International Airport', 'Cape Town', 'ZA', 'Africa/Johannesburg', false, -33.9715, 18.6021),
  ('ACC', 'Kotoka International Airport', 'Accra', 'GH', 'Africa/Accra', false, 5.6052, -0.1668),
  ('NBO', 'Jomo Kenyatta International Airport', 'Nairobi', 'KE', 'Africa/Nairobi', false, -1.3192, 36.9278),
  ('CAI', 'Cairo International Airport', 'Cairo', 'EG', 'Africa/Cairo', false, 30.1219, 31.4056),
  ('IST', 'Istanbul Airport', 'Istanbul', 'TR', 'Europe/Istanbul', false, 41.2753, 28.7519),
  ('RUH', 'King Khalid International Airport', 'Riyadh', 'SA', 'Asia/Riyadh', false, 24.9576, 46.6988),
  ('JED', 'King Abdulaziz International Airport', 'Jeddah', 'SA', 'Asia/Riyadh', false, 21.6796, 39.1565),
  ('AUH', 'Zayed International Airport', 'Abu Dhabi', 'AE', 'Asia/Dubai', false, 24.4330, 54.6511),
  ('DEL', 'Indira Gandhi International Airport', 'Delhi', 'IN', 'Asia/Kolkata', false, 28.5562, 77.1000),
  ('BOM', 'Chhatrapati Shivaji Maharaj International Airport', 'Mumbai', 'IN', 'Asia/Kolkata', false, 19.0896, 72.8656),
  ('CAN', 'Guangzhou Baiyun International Airport', 'Guangzhou', 'CN', 'Asia/Shanghai', false, 23.3924, 113.2988),
  ('SIN', 'Changi Airport', 'Singapore', 'SG', 'Asia/Singapore', false, 1.3644, 103.9915),
  ('YYZ', 'Toronto Pearson International Airport', 'Toronto', 'CA', 'America/Toronto', false, 43.6777, -79.6248),
  ('GRU', 'São Paulo/Guarulhos International Airport', 'São Paulo', 'BR', 'America/Sao_Paulo', false, -23.4356, -46.4731),
  ('IST', 'Istanbul Airport', 'Istanbul', 'TR', 'Europe/Istanbul', false, 41.2753, 28.7519),
  ('MAD', 'Adolfo Suárez Madrid–Barajas Airport', 'Madrid', 'ES', 'Europe/Madrid', false, 40.4719, -3.5626),
  ('FCO', 'Leonardo da Vinci–Fiumicino Airport', 'Rome', 'IT', 'Europe/Rome', false, 41.8003, 12.2389)
ON CONFLICT ("code") DO NOTHING;

-- ---------- 19. Supplier ↔ airline coverage BELIEFS (all UNVERIFIED) ----------
-- These rows describe what the supplier publicly claims. They are NOT
-- coverage proof. `flights:verify` flips a row to VERIFIED only when a live
-- search for that airline returns bookable inventory.
INSERT INTO "flight_supplier_airlines"
  ("supplier_id", "airline_code", "airline_name", "domestic", "international", "coverage_status")
SELECT s."id", v."airline_code", v."airline_name", v."domestic", v."international", 'UNVERIFIED'
FROM "flight_suppliers" s
JOIN (VALUES
  ('DUFFEL', 'P4', 'Air Peace', true, false),
  ('DUFFEL', 'QI', 'Ibom Air', true, false),
  ('DUFFEL', 'U5', 'United Nigeria Airlines', true, false),
  ('DUFFEL', 'AJ', 'Aero Contractors', true, false),
  ('DUFFEL', 'EK', 'Emirates', false, true),
  ('DUFFEL', 'QR', 'Qatar Airways', false, true),
  ('DUFFEL', 'TK', 'Turkish Airlines', false, true),
  ('DUFFEL', 'ET', 'Ethiopian Airlines', false, true),
  ('TRIPGIC', 'P4', 'Air Peace', true, false),
  ('TRIPGIC', 'QI', 'Ibom Air', true, false),
  ('TRIPGIC', 'U5', 'United Nigeria Airlines', true, false),
  ('TRIPGIC', 'AJ', 'Aero Contractors', true, false),
  ('TRIPGIC', 'EK', 'Emirates', false, true),
  ('TRIPGIC', 'QR', 'Qatar Airways', false, true),
  ('TRIPGIC', 'TK', 'Turkish Airlines', false, true),
  ('TRIPGIC', 'ET', 'Ethiopian Airlines', false, true),
  ('TRIPS', 'P4', 'Air Peace', true, false),
  ('TRIPS', 'QI', 'Ibom Air', true, false),
  ('TRIPS', 'U5', 'United Nigeria Airlines', true, false),
  ('TRIPS', 'AJ', 'Aero Contractors', true, false),
  ('TRIPS', 'EK', 'Emirates', false, true),
  ('TRIPS', 'QR', 'Qatar Airways', false, true),
  ('TRIPS', 'TK', 'Turkish Airlines', false, true),
  ('TRIPS', 'ET', 'Ethiopian Airlines', false, true),
  ('TRAVU', 'P4', 'Air Peace', true, false),
  ('TRAVU', 'QI', 'Ibom Air', true, false),
  ('TRAVU', 'U5', 'United Nigeria Airlines', true, false),
  ('TRAVU', 'AJ', 'Aero Contractors', true, false),
  ('TRAVU', 'EK', 'Emirates', false, true),
  ('TRAVU', 'QR', 'Qatar Airways', false, true),
  ('TRAVU', 'TK', 'Turkish Airlines', false, true),
  ('TRAVU', 'ET', 'Ethiopian Airlines', false, true),
  ('TRAVELPORT', 'P4', 'Air Peace', true, false),
  ('TRAVELPORT', 'QI', 'Ibom Air', true, false),
  ('TRAVELPORT', 'U5', 'United Nigeria Airlines', true, false),
  ('TRAVELPORT', 'AJ', 'Aero Contractors', true, false),
  ('TRAVELPORT', 'EK', 'Emirates', false, true),
  ('TRAVELPORT', 'QR', 'Qatar Airways', false, true),
  ('TRAVELPORT', 'TK', 'Turkish Airlines', false, true),
  ('TRAVELPORT', 'ET', 'Ethiopian Airlines', false, true),
  ('SABRE', 'EK', 'Emirates', false, true),
  ('SABRE', 'QR', 'Qatar Airways', false, true),
  ('SABRE', 'TK', 'Turkish Airlines', false, true),
  ('SABRE', 'ET', 'Ethiopian Airlines', false, true),
  ('AMADEUS', 'EK', 'Emirates', false, true),
  ('AMADEUS', 'QR', 'Qatar Airways', false, true),
  ('AMADEUS', 'TK', 'Turkish Airlines', false, true),
  ('AMADEUS', 'ET', 'Ethiopian Airlines', false, true),
  ('SANDBOX', 'P4', 'Air Peace', true, false),
  ('SANDBOX', 'QI', 'Ibom Air', true, false),
  ('SANDBOX', 'U5', 'United Nigeria Airlines', true, false),
  ('SANDBOX', 'AJ', 'Aero Contractors', true, false),
  ('SANDBOX', 'EK', 'Emirates', false, true),
  ('SANDBOX', 'QR', 'Qatar Airways', false, true),
  ('SANDBOX', 'TK', 'Turkish Airlines', false, true),
  ('SANDBOX', 'ET', 'Ethiopian Airlines', false, true)
) AS v("supplier_code", "airline_code", "airline_name", "domestic", "international")
  ON s."code" = v."supplier_code"
ON CONFLICT ("supplier_id", "airline_code") DO NOTHING;

-- ---------- 20. Default platform markup (editable in admin) ----------
INSERT INTO "flight_markup_rules"
  ("supplier_id", "origin", "destination", "cabin", "category", "markup_percent", "markup_fixed", "priority", "is_active")
SELECT NULL, NULL, NULL, NULL, 'DOMESTIC', 2.000, 1000.00, 10, true
WHERE NOT EXISTS (SELECT 1 FROM "flight_markup_rules" WHERE "category" = 'DOMESTIC');
INSERT INTO "flight_markup_rules"
  ("supplier_id", "origin", "destination", "cabin", "category", "markup_percent", "markup_fixed", "priority", "is_active")
SELECT NULL, NULL, NULL, NULL, 'INTERNATIONAL', 3.000, 2500.00, 10, true
WHERE NOT EXISTS (SELECT 1 FROM "flight_markup_rules" WHERE "category" = 'INTERNATIONAL');

-- ---------- 21. Row-level security ----------
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'flight_suppliers','flight_supplier_secrets','flight_supplier_airlines',
    'flight_airline_profiles','flight_airports','flight_markup_rules',
    'flight_search_requests','flight_offers','flight_booking_orders','flight_tickets',
    'flight_booking_events','flight_payments','flight_supplier_transactions',
    'flight_refund_requests','flight_ledger_entries'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format($policy$
      CREATE POLICY tenant_isolation ON %I FOR ALL TO wmpc_runtime
        USING (
          "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
          OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
          OR app_is_super_admin()
        )
        WITH CHECK (
          "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
          OR (app_is_super_admin())
        )
    $policy$, t);
  END LOOP;
END $$;

-- ---------- 22. Grants ----------
DO $$ BEGIN
  GRANT SELECT, INSERT, UPDATE, DELETE ON
    "flight_suppliers",
    "flight_supplier_secrets",
    "flight_supplier_airlines",
    "flight_airline_profiles",
    "flight_airports",
    "flight_markup_rules",
    "flight_search_requests",
    "flight_offers",
    "flight_booking_orders",
    "flight_tickets",
    "flight_booking_events",
    "flight_payments",
    "flight_supplier_transactions",
    "flight_refund_requests",
    "flight_ledger_entries"
  TO wmpc_runtime;
  GRANT USAGE, SELECT ON SEQUENCE
    "flight_suppliers_id_seq",
    "flight_supplier_secrets_id_seq",
    "flight_supplier_airlines_id_seq",
    "flight_airline_profiles_id_seq",
    "flight_airports_id_seq",
    "flight_markup_rules_id_seq",
    "flight_search_requests_id_seq",
    "flight_offers_id_seq",
    "flight_booking_orders_id_seq",
    "flight_tickets_id_seq",
    "flight_booking_events_id_seq",
    "flight_payments_id_seq",
    "flight_supplier_transactions_id_seq",
    "flight_refund_requests_id_seq",
    "flight_ledger_entries_id_seq"
  TO wmpc_runtime;
EXCEPTION WHEN undefined_object THEN null; END $$;
