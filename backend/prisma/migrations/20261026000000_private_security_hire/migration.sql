-- ============================================================
-- WMPC — Private Security Hire (regulated Professional Services category)
--
-- Scope (additive only — no existing column, table or policy is altered):
--   • security_service_policies        per-country launch policy (fail closed:
--                                      no enabled row => category unavailable)
--   • security_provider_verifications  one licence-verification row per vendor
--   • security_provider_documents      evidence documents behind a verification
--   • security_listing_details         1:1 detail for SERVICE products tagged
--                                      `private-security-hire`
--   • security_hire_requests           customer quotation briefs (exact address
--                                      restricted at the API layer)
--   • security_hire_quotes             vendor quotations
--   • security_assignments             booked assignment bound to the existing
--                                      Order / escrow / payout rails
--   • security_provider_reports        misconduct & safety reports
--
-- A security listing remains a catalogue Product (product_type = 'SERVICE')
-- with the usual service_products extension, so cart, checkout, orders,
-- reviews, vendor ownership and RLS are reused — this is not a second
-- marketplace. No provider is seeded: only real, admin-verified vendors can
-- ever appear, and no country is enabled until an administrator records its
-- licensing regime in security_service_policies.
--
-- Tenant isolation: every new table is tenant-bound and gets the standard
-- tenant_isolation policy + FORCE RLS, matching every other marketplace table.
--
-- Rollback (safe — everything here is new):
--   DROP TABLE IF EXISTS "security_provider_reports";
--   DROP TABLE IF EXISTS "security_assignments";
--   DROP TABLE IF EXISTS "security_hire_quotes";
--   DROP TABLE IF EXISTS "security_hire_requests";
--   DROP TABLE IF EXISTS "security_listing_details";
--   DROP TABLE IF EXISTS "security_provider_documents";
--   DROP TABLE IF EXISTS "security_provider_verifications";
--   DROP TABLE IF EXISTS "security_service_policies";
-- ============================================================

CREATE TABLE IF NOT EXISTS "security_service_policies" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "country_code" CHAR(2) NOT NULL,
  "is_enabled" BOOLEAN NOT NULL DEFAULT false,
  "regulator_name" TEXT,
  "regulatory_note" TEXT,
  "enabled_service_types" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "prohibited_service_types" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "allow_individual_providers" BOOLEAN NOT NULL DEFAULT false,
  "armed_services_enabled" BOOLEAN NOT NULL DEFAULT false,
  "require_business_registration" BOOLEAN NOT NULL DEFAULT true,
  "require_operating_licence" BOOLEAN NOT NULL DEFAULT true,
  "require_insurance" BOOLEAN NOT NULL DEFAULT true,
  "require_guard_licences" BOOLEAN NOT NULL DEFAULT true,
  "required_document_types" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "reverification_interval_days" INTEGER NOT NULL DEFAULT 365,
  "cancellation_free_hours" INTEGER NOT NULL DEFAULT 48,
  "max_personnel_per_request" INTEGER NOT NULL DEFAULT 200,
  "verification_limitations" TEXT,
  "updated_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "security_service_policies_country_code_key" UNIQUE ("country_code")
);

CREATE TABLE IF NOT EXISTS "security_provider_verifications" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "vendor_id" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'NOT_APPLIED',
  "provider_kind" TEXT NOT NULL DEFAULT 'COMPANY',
  "legal_name" TEXT,
  "business_registration_number" TEXT,
  "country_code" CHAR(2),
  "operating_licence_number" TEXT,
  "licence_issuer" TEXT,
  "licence_expires_at" TIMESTAMP(3),
  "insurance_provider" TEXT,
  "insurance_policy_number" TEXT,
  "insurance_expires_at" TIMESTAMP(3),
  "requested_service_types" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "approved_service_types" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "coverage_countries" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "coverage_states" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "coverage_cities" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "armed_authorised" BOOLEAN NOT NULL DEFAULT false,
  "verification_method" TEXT NOT NULL DEFAULT 'MANUAL_DOCUMENT_REVIEW',
  "verification_limitations" TEXT,
  "application_data" JSONB,
  "submitted_at" TIMESTAMP(3),
  "reviewer_id" INTEGER,
  "review_note" TEXT,
  "reviewed_at" TIMESTAMP(3),
  "next_reverification_at" TIMESTAMP(3),
  "suspended_at" TIMESTAMP(3),
  "suspension_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "security_provider_verifications_vendor_id_key" UNIQUE ("vendor_id"),
  CONSTRAINT "security_provider_verifications_vendor_id_fkey"
    FOREIGN KEY ("vendor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "security_provider_documents" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "verification_id" INTEGER NOT NULL,
  "vendor_id" INTEGER NOT NULL,
  "document_type" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "document_url" TEXT NOT NULL,
  "document_number" TEXT,
  "issuer" TEXT,
  "subject_name" TEXT,
  "issued_at" TIMESTAMP(3),
  "expires_at" TIMESTAMP(3),
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "reviewer_id" INTEGER,
  "review_note" TEXT,
  "reviewed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "security_provider_documents_verification_id_fkey"
    FOREIGN KEY ("verification_id") REFERENCES "security_provider_verifications"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "security_provider_documents_vendor_id_fkey"
    FOREIGN KEY ("vendor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "security_listing_details" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "product_id" INTEGER NOT NULL,
  "vendor_id" INTEGER NOT NULL,
  "service_type" TEXT NOT NULL,
  "country_code" CHAR(2) NOT NULL,
  "armed" BOOLEAN NOT NULL DEFAULT false,
  "min_personnel" INTEGER NOT NULL DEFAULT 1,
  "max_personnel" INTEGER,
  "coverage_states" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "coverage_cities" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "deposit_percent" INTEGER NOT NULL DEFAULT 0,
  "cancellation_policy" TEXT,
  "qualifications" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "security_listing_details_product_id_key" UNIQUE ("product_id"),
  CONSTRAINT "security_listing_details_product_id_fkey"
    FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "security_hire_requests" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "customer_id" INTEGER NOT NULL,
  "service_type" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "personnel_count" INTEGER NOT NULL DEFAULT 1,
  "arrangement" TEXT NOT NULL DEFAULT 'ONE_TIME',
  "starts_at" TIMESTAMP(3) NOT NULL,
  "ends_at" TIMESTAMP(3) NOT NULL,
  "timezone" TEXT NOT NULL DEFAULT 'Africa/Lagos',
  "country_code" CHAR(2) NOT NULL,
  "state_name" TEXT,
  "city_name" TEXT,
  "area_name" TEXT,
  "service_address" TEXT,
  "budget_amount" DECIMAL(14,2),
  "budget_currency" CHAR(3) NOT NULL DEFAULT 'NGN',
  "required_qualifications" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "armed_requested" BOOLEAN NOT NULL DEFAULT false,
  "target_vendor_id" INTEGER,
  "target_product_id" INTEGER,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "accepted_quote_id" INTEGER,
  "idempotency_key" TEXT,
  "expires_at" TIMESTAMP(3),
  "cancelled_at" TIMESTAMP(3),
  "cancellation_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "security_hire_requests_accepted_quote_id_key" UNIQUE ("accepted_quote_id"),
  CONSTRAINT "security_hire_requests_idempotency_key_key" UNIQUE ("idempotency_key"),
  CONSTRAINT "security_hire_requests_customer_id_fkey"
    FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "security_hire_quotes" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "request_id" INTEGER NOT NULL,
  "vendor_id" INTEGER NOT NULL,
  "product_id" INTEGER,
  "total_price" DECIMAL(14,2) NOT NULL,
  "deposit_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "currency" CHAR(3) NOT NULL DEFAULT 'NGN',
  "personnel_count" INTEGER NOT NULL,
  "terms" TEXT,
  "cancellation_policy" TEXT,
  "notes" TEXT,
  "valid_until" TIMESTAMP(3),
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "responded_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "security_hire_quotes_request_id_vendor_id_key" UNIQUE ("request_id", "vendor_id"),
  CONSTRAINT "security_hire_quotes_request_id_fkey"
    FOREIGN KEY ("request_id") REFERENCES "security_hire_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "security_hire_quotes_vendor_id_fkey"
    FOREIGN KEY ("vendor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'security_hire_requests_accepted_quote_id_fkey') THEN ALTER TABLE "security_hire_requests" ADD CONSTRAINT "security_hire_requests_accepted_quote_id_fkey" FOREIGN KEY ("accepted_quote_id") REFERENCES "security_hire_quotes" ("id") ON DELETE SET NULL ON UPDATE CASCADE; END IF; END $$;

CREATE TABLE IF NOT EXISTS "security_assignments" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "request_id" INTEGER NOT NULL,
  "quote_id" INTEGER NOT NULL,
  "order_id" INTEGER NOT NULL,
  "customer_id" INTEGER NOT NULL,
  "vendor_id" INTEGER NOT NULL,
  "product_id" INTEGER NOT NULL,
  "service_type" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING_PAYMENT',
  "agreed_price" DECIMAL(14,2) NOT NULL,
  "deposit_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "currency" CHAR(3) NOT NULL DEFAULT 'NGN',
  "personnel_count" INTEGER NOT NULL,
  "starts_at" TIMESTAMP(3) NOT NULL,
  "ends_at" TIMESTAMP(3) NOT NULL,
  "assigned_personnel" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "terms_snapshot" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "provider_started_at" TIMESTAMP(3),
  "completion_claimed_at" TIMESTAMP(3),
  "completion_claim_note" TEXT,
  "customer_confirmed_at" TIMESTAMP(3),
  "cancelled_at" TIMESTAMP(3),
  "cancelled_by" INTEGER,
  "cancellation_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "security_assignments_request_id_key" UNIQUE ("request_id"),
  CONSTRAINT "security_assignments_quote_id_key" UNIQUE ("quote_id"),
  CONSTRAINT "security_assignments_order_id_key" UNIQUE ("order_id"),
  CONSTRAINT "security_assignments_request_id_fkey"
    FOREIGN KEY ("request_id") REFERENCES "security_hire_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "security_assignments_quote_id_fkey"
    FOREIGN KEY ("quote_id") REFERENCES "security_hire_quotes"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "security_assignments_order_id_fkey"
    FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "security_assignments_customer_id_fkey"
    FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "security_assignments_vendor_id_fkey"
    FOREIGN KEY ("vendor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "security_provider_reports" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "reporter_id" INTEGER NOT NULL,
  "vendor_id" INTEGER NOT NULL,
  "assignment_id" INTEGER,
  "request_id" INTEGER,
  "category" TEXT NOT NULL DEFAULT 'MISCONDUCT',
  "description" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "admin_note" TEXT,
  "resolved_by" INTEGER,
  "resolved_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "security_provider_reports_reporter_id_fkey"
    FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "security_provider_reports_vendor_id_fkey"
    FOREIGN KEY ("vendor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- ---------- Indexes ----------
CREATE INDEX IF NOT EXISTS "security_service_policies_tenant_id_idx" ON "security_service_policies"("tenant_id");
CREATE INDEX IF NOT EXISTS "security_service_policies_is_enabled_idx" ON "security_service_policies"("is_enabled");
CREATE INDEX IF NOT EXISTS "security_provider_verifications_tenant_id_idx" ON "security_provider_verifications"("tenant_id");
CREATE INDEX IF NOT EXISTS "security_provider_verifications_status_idx" ON "security_provider_verifications"("status");
CREATE INDEX IF NOT EXISTS "security_provider_verifications_country_code_status_idx" ON "security_provider_verifications"("country_code", "status");
CREATE INDEX IF NOT EXISTS "security_provider_verifications_licence_expires_at_idx" ON "security_provider_verifications"("licence_expires_at");
CREATE INDEX IF NOT EXISTS "security_provider_verifications_insurance_expires_at_idx" ON "security_provider_verifications"("insurance_expires_at");
CREATE INDEX IF NOT EXISTS "security_provider_documents_tenant_id_idx" ON "security_provider_documents"("tenant_id");
CREATE INDEX IF NOT EXISTS "security_provider_documents_verification_id_status_idx" ON "security_provider_documents"("verification_id", "status");
CREATE INDEX IF NOT EXISTS "security_provider_documents_vendor_id_document_type_idx" ON "security_provider_documents"("vendor_id", "document_type");
CREATE INDEX IF NOT EXISTS "security_provider_documents_expires_at_idx" ON "security_provider_documents"("expires_at");
CREATE INDEX IF NOT EXISTS "security_listing_details_tenant_id_idx" ON "security_listing_details"("tenant_id");
CREATE INDEX IF NOT EXISTS "security_listing_details_vendor_id_status_idx" ON "security_listing_details"("vendor_id", "status");
CREATE INDEX IF NOT EXISTS "security_listing_details_service_type_country_code_status_idx" ON "security_listing_details"("service_type", "country_code", "status");
CREATE INDEX IF NOT EXISTS "security_hire_requests_tenant_id_idx" ON "security_hire_requests"("tenant_id");
CREATE INDEX IF NOT EXISTS "security_hire_requests_customer_id_status_idx" ON "security_hire_requests"("customer_id", "status");
CREATE INDEX IF NOT EXISTS "security_hire_requests_service_type_country_code_status_idx" ON "security_hire_requests"("service_type", "country_code", "status");
CREATE INDEX IF NOT EXISTS "security_hire_requests_target_vendor_id_status_idx" ON "security_hire_requests"("target_vendor_id", "status");
CREATE INDEX IF NOT EXISTS "security_hire_quotes_tenant_id_idx" ON "security_hire_quotes"("tenant_id");
CREATE INDEX IF NOT EXISTS "security_hire_quotes_vendor_id_status_idx" ON "security_hire_quotes"("vendor_id", "status");
CREATE INDEX IF NOT EXISTS "security_hire_quotes_request_id_status_idx" ON "security_hire_quotes"("request_id", "status");
CREATE INDEX IF NOT EXISTS "security_assignments_tenant_id_idx" ON "security_assignments"("tenant_id");
CREATE INDEX IF NOT EXISTS "security_assignments_customer_id_status_idx" ON "security_assignments"("customer_id", "status");
CREATE INDEX IF NOT EXISTS "security_assignments_vendor_id_status_idx" ON "security_assignments"("vendor_id", "status");
CREATE INDEX IF NOT EXISTS "security_assignments_starts_at_idx" ON "security_assignments"("starts_at");
CREATE INDEX IF NOT EXISTS "security_provider_reports_tenant_id_idx" ON "security_provider_reports"("tenant_id");
CREATE INDEX IF NOT EXISTS "security_provider_reports_vendor_id_status_idx" ON "security_provider_reports"("vendor_id", "status");
CREATE INDEX IF NOT EXISTS "security_provider_reports_status_created_at_idx" ON "security_provider_reports"("status", "created_at");

-- ---------- Tenant RLS + FORCE RLS (same pattern as every marketplace table) ----------
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'security_service_policies',
    'security_provider_verifications',
    'security_provider_documents',
    'security_listing_details',
    'security_hire_requests',
    'security_hire_quotes',
    'security_assignments',
    'security_provider_reports'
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

-- ---------- Grants (align with existing tables) ----------
DO $$ BEGIN
  GRANT SELECT, INSERT, UPDATE, DELETE ON
    "security_service_policies",
    "security_provider_verifications",
    "security_provider_documents",
    "security_listing_details",
    "security_hire_requests",
    "security_hire_quotes",
    "security_assignments",
    "security_provider_reports"
  TO wmpc_runtime;
  GRANT USAGE, SELECT ON SEQUENCE
    "security_service_policies_id_seq",
    "security_provider_verifications_id_seq",
    "security_provider_documents_id_seq",
    "security_listing_details_id_seq",
    "security_hire_requests_id_seq",
    "security_hire_quotes_id_seq",
    "security_assignments_id_seq",
    "security_provider_reports_id_seq"
  TO wmpc_runtime;
EXCEPTION WHEN undefined_object THEN null; END $$;
