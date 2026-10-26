-- ============================================================
-- WMPC — Pharmacy & Healthcare Marketplace (2026-10-25)
--
-- Regulated vertical on the existing marketplace. Additive and idempotent.
--
-- COMPLIANCE POSTURE (deliberate, do not "improve" by seeding defaults):
--   • NO country is activated by this migration. `healthcare_region_policies`
--     starts empty; the service treats a missing row as NOT_CONFIGURED and the
--     storefront says the service is unavailable in that region. Activation is
--     an explicit administrator decision recorded in
--     `healthcare_review_decisions` after legal review.
--   • NO provider, medicine, prescription or service row is seeded. There is
--     no demo catalogue and no fictitious pharmacy; real providers onboard
--     through the verification workflow.
--   • Prescription-only medicines are gated in the checkout service itself
--     (`assertPrescriptionCheckoutAllowed`), not only in the UI.
--   • Health documents are never written to the public uploads directory: the
--     application encrypts them with AES-256-GCM and stores them outside the
--     static root. `document_ref` is an opaque reference.
--
-- Every table is tenant-bound and gets RLS from birth (ENABLE + FORCE), the
-- same posture as the Session 40 security tables.
-- ============================================================

CREATE TABLE IF NOT EXISTS "healthcare_region_policies" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "country_code" CHAR(2) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'NOT_CONFIGURED',
  "pharmacy_enabled" BOOLEAN NOT NULL DEFAULT false,
  "otc_enabled" BOOLEAN NOT NULL DEFAULT false,
  "prescription_enabled" BOOLEAN NOT NULL DEFAULT false,
  "controlled_medicines_enabled" BOOLEAN NOT NULL DEFAULT false,
  "telehealth_enabled" BOOLEAN NOT NULL DEFAULT false,
  "provider_types_allowed" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "medicine_categories_allowed" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "regulator_name" TEXT,
  "regulator_reference" TEXT,
  "pharmacy_licensing_rule" TEXT,
  "prescription_rule" TEXT,
  "medicine_registration_rule" TEXT,
  "import_rule" TEXT,
  "delivery_rule" TEXT,
  "professional_practice_rule" TEXT,
  "data_protection_rule" TEXT,
  "law_reference" TEXT,
  "legal_basis_notes" TEXT,
  "prescription_retention_days" INTEGER NOT NULL DEFAULT 365,
  "access_log_retention_days" INTEGER NOT NULL DEFAULT 1095,
  "require_pharmacist_review" BOOLEAN NOT NULL DEFAULT true,
  "require_identity_verification" BOOLEAN NOT NULL DEFAULT true,
  "reviewed_by" INTEGER,
  "reviewed_at" TIMESTAMP(3),
  "activated_by" INTEGER,
  "activated_at" TIMESTAMP(3),
  "suspension_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "healthcare_region_policies_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "healthcare_region_policies_country_code_key" ON "healthcare_region_policies" ("country_code");
CREATE INDEX IF NOT EXISTS "healthcare_region_policies_tenant_id_status_idx" ON "healthcare_region_policies" ("tenant_id", "status");
CREATE TABLE IF NOT EXISTS "healthcare_provider_profiles" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "provider_uid" TEXT NOT NULL,
  "vendor_user_id" INTEGER NOT NULL,
  "provider_types" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "primary_type" TEXT NOT NULL,
  "legal_name" TEXT NOT NULL,
  "trading_name" TEXT,
  "registration_number" TEXT,
  "regulator_name" TEXT,
  "registration_country" CHAR(2) NOT NULL,
  "operating_countries" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "delivery_countries" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "premises_address" JSONB,
  "contact_phone" TEXT,
  "contact_email" TEXT,
  "public_slug" TEXT NOT NULL,
  "public_summary" TEXT,
  "logo_url" TEXT,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "verification_level" TEXT NOT NULL DEFAULT 'NONE',
  "is_published" BOOLEAN NOT NULL DEFAULT false,
  "offers_delivery" BOOLEAN NOT NULL DEFAULT false,
  "offers_pickup" BOOLEAN NOT NULL DEFAULT false,
  "accepts_prescriptions" BOOLEAN NOT NULL DEFAULT false,
  "verified_at" TIMESTAMP(3),
  "verification_expires_at" TIMESTAMP(3),
  "next_review_at" TIMESTAMP(3),
  "suspended_reason" TEXT,
  "suspended_scope" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "application_data" JSONB,
  "reviewer_id" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "healthcare_provider_profiles_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "healthcare_provider_profiles_provider_uid_key" ON "healthcare_provider_profiles" ("provider_uid");
CREATE UNIQUE INDEX IF NOT EXISTS "healthcare_provider_profiles_vendor_user_id_key" ON "healthcare_provider_profiles" ("vendor_user_id");
CREATE UNIQUE INDEX IF NOT EXISTS "healthcare_provider_profiles_public_slug_key" ON "healthcare_provider_profiles" ("public_slug");
CREATE INDEX IF NOT EXISTS "healthcare_provider_profiles_tenant_id_status_idx" ON "healthcare_provider_profiles" ("tenant_id", "status");
CREATE INDEX IF NOT EXISTS "healthcare_provider_profiles_status_is_published_idx" ON "healthcare_provider_profiles" ("status", "is_published");
CREATE INDEX IF NOT EXISTS "healthcare_provider_profiles_registration_country_idx" ON "healthcare_provider_profiles" ("registration_country");
CREATE TABLE IF NOT EXISTS "healthcare_provider_credentials" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "credential_uid" TEXT NOT NULL,
  "provider_id" INTEGER NOT NULL,
  "credential_type" TEXT NOT NULL,
  "issuer" TEXT,
  "credential_number" TEXT,
  "holder_name" TEXT,
  "issued_at" TIMESTAMP(3),
  "expires_at" TIMESTAMP(3),
  "document_ref" TEXT,
  "document_sha256" TEXT,
  "document_mime" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "verification_method" TEXT NOT NULL DEFAULT 'DOCUMENT_REVIEW',
  "verification_reference" TEXT,
  "mandatory" BOOLEAN NOT NULL DEFAULT true,
  "verified_by" INTEGER,
  "verified_at" TIMESTAMP(3),
  "rejection_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "healthcare_provider_credentials_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "healthcare_provider_credentials_credential_uid_key" ON "healthcare_provider_credentials" ("credential_uid");
CREATE UNIQUE INDEX IF NOT EXISTS "healthcare_provider_credentials_provider_id_credential_type_credential_number_key" ON "healthcare_provider_credentials" ("provider_id", "credential_type", "credential_number");
CREATE INDEX IF NOT EXISTS "healthcare_provider_credentials_provider_id_status_idx" ON "healthcare_provider_credentials" ("provider_id", "status");
CREATE INDEX IF NOT EXISTS "healthcare_provider_credentials_tenant_id_expires_at_idx" ON "healthcare_provider_credentials" ("tenant_id", "expires_at");
CREATE TABLE IF NOT EXISTS "healthcare_provider_staff" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "provider_id" INTEGER NOT NULL,
  "user_id" INTEGER NOT NULL,
  "staff_role" TEXT NOT NULL,
  "full_name" TEXT NOT NULL,
  "licence_number" TEXT,
  "licence_expires_at" TIMESTAMP(3),
  "can_review_prescriptions" BOOLEAN NOT NULL DEFAULT false,
  "can_dispense" BOOLEAN NOT NULL DEFAULT false,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "credential_id" INTEGER,
  "added_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "healthcare_provider_staff_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "healthcare_provider_staff_provider_id_user_id_key" ON "healthcare_provider_staff" ("provider_id", "user_id");
CREATE INDEX IF NOT EXISTS "healthcare_provider_staff_tenant_id_user_id_idx" ON "healthcare_provider_staff" ("tenant_id", "user_id");
CREATE INDEX IF NOT EXISTS "healthcare_provider_staff_provider_id_is_active_idx" ON "healthcare_provider_staff" ("provider_id", "is_active");
CREATE TABLE IF NOT EXISTS "healthcare_review_decisions" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "decision_uid" TEXT NOT NULL,
  "resource_type" TEXT NOT NULL,
  "resource_id" INTEGER NOT NULL,
  "provider_id" INTEGER,
  "action" TEXT NOT NULL,
  "previous_status" TEXT,
  "new_status" TEXT,
  "reason" TEXT,
  "evidence" JSONB,
  "actor_user_id" INTEGER,
  "actor_role" TEXT,
  "ip_address" TEXT,
  "request_id" TEXT,
  "prev_hash" TEXT,
  "entry_hash" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "healthcare_review_decisions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "healthcare_review_decisions_decision_uid_key" ON "healthcare_review_decisions" ("decision_uid");
CREATE INDEX IF NOT EXISTS "healthcare_review_decisions_resource_type_resource_id_created_at_idx" ON "healthcare_review_decisions" ("resource_type", "resource_id", "created_at");
CREATE INDEX IF NOT EXISTS "healthcare_review_decisions_provider_id_created_at_idx" ON "healthcare_review_decisions" ("provider_id", "created_at");
CREATE INDEX IF NOT EXISTS "healthcare_review_decisions_tenant_id_created_at_idx" ON "healthcare_review_decisions" ("tenant_id", "created_at");
CREATE TABLE IF NOT EXISTS "healthcare_medicines" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "product_id" INTEGER NOT NULL,
  "provider_id" INTEGER NOT NULL,
  "medicine_type" TEXT NOT NULL,
  "generic_name" TEXT,
  "brand_name" TEXT,
  "manufacturer" TEXT,
  "strength" TEXT,
  "dosage_form" TEXT,
  "package_size" TEXT,
  "ingredients" JSONB,
  "active_ingredients" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "approved_indications" TEXT,
  "warnings" TEXT,
  "storage_conditions" TEXT,
  "product_registration_number" TEXT,
  "registration_country" CHAR(2),
  "registration_expires_at" TIMESTAMP(3),
  "is_controlled" BOOLEAN NOT NULL DEFAULT false,
  "controlled_schedule" TEXT,
  "prescription_required" BOOLEAN NOT NULL DEFAULT false,
  "pharmacist_review_required" BOOLEAN NOT NULL DEFAULT true,
  "import_restricted" BOOLEAN NOT NULL DEFAULT false,
  "cold_chain_required" BOOLEAN NOT NULL DEFAULT false,
  "max_quantity_per_order" INTEGER,
  "leaflet_url" TEXT,
  "approved_information" JSONB,
  "regulatory_status" TEXT NOT NULL DEFAULT 'UNREGISTERED',
  "listing_status" TEXT NOT NULL DEFAULT 'DRAFT',
  "approved_by" INTEGER,
  "approved_at" TIMESTAMP(3),
  "rejection_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "healthcare_medicines_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "healthcare_medicines_product_id_key" ON "healthcare_medicines" ("product_id");
CREATE INDEX IF NOT EXISTS "healthcare_medicines_provider_id_listing_status_idx" ON "healthcare_medicines" ("provider_id", "listing_status");
CREATE INDEX IF NOT EXISTS "healthcare_medicines_tenant_id_medicine_type_idx" ON "healthcare_medicines" ("tenant_id", "medicine_type");
CREATE INDEX IF NOT EXISTS "healthcare_medicines_medicine_type_listing_status_idx" ON "healthcare_medicines" ("medicine_type", "listing_status");
CREATE TABLE IF NOT EXISTS "healthcare_medicine_batches" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "medicine_id" INTEGER NOT NULL,
  "product_id" INTEGER NOT NULL,
  "batch_number" TEXT NOT NULL,
  "expiry_date" TIMESTAMP(3) NOT NULL,
  "quantity_received" INTEGER NOT NULL DEFAULT 0,
  "quantity_available" INTEGER NOT NULL DEFAULT 0,
  "supplier" TEXT,
  "storage_location" TEXT,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "recalled_at" TIMESTAMP(3),
  "recall_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "healthcare_medicine_batches_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "healthcare_medicine_batches_product_id_batch_number_key" ON "healthcare_medicine_batches" ("product_id", "batch_number");
CREATE INDEX IF NOT EXISTS "healthcare_medicine_batches_medicine_id_status_idx" ON "healthcare_medicine_batches" ("medicine_id", "status");
CREATE INDEX IF NOT EXISTS "healthcare_medicine_batches_expiry_date_idx" ON "healthcare_medicine_batches" ("expiry_date");
CREATE INDEX IF NOT EXISTS "healthcare_medicine_batches_tenant_id_status_idx" ON "healthcare_medicine_batches" ("tenant_id", "status");
CREATE TABLE IF NOT EXISTS "healthcare_prescriptions" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "prescription_ref" TEXT NOT NULL,
  "patient_user_id" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "channel" TEXT NOT NULL DEFAULT 'UPLOAD',
  "assigned_provider_id" INTEGER,
  "encrypted_payload" TEXT NOT NULL,
  "encryption_version" INTEGER NOT NULL DEFAULT 1,
  "payload_sha256" TEXT NOT NULL,
  "item_count" INTEGER NOT NULL DEFAULT 0,
  "document_ref" TEXT,
  "document_sha256" TEXT,
  "document_mime" TEXT,
  "consent_id" INTEGER,
  "valid_until" TIMESTAMP(3),
  "submitted_at" TIMESTAMP(3),
  "reviewed_at" TIMESTAMP(3),
  "rejection_reason" TEXT,
  "dispensed_at" TIMESTAMP(3),
  "deleted_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "healthcare_prescriptions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "healthcare_prescriptions_prescription_ref_key" ON "healthcare_prescriptions" ("prescription_ref");
CREATE INDEX IF NOT EXISTS "healthcare_prescriptions_patient_user_id_status_idx" ON "healthcare_prescriptions" ("patient_user_id", "status");
CREATE INDEX IF NOT EXISTS "healthcare_prescriptions_assigned_provider_id_status_idx" ON "healthcare_prescriptions" ("assigned_provider_id", "status");
CREATE INDEX IF NOT EXISTS "healthcare_prescriptions_tenant_id_status_idx" ON "healthcare_prescriptions" ("tenant_id", "status");
CREATE TABLE IF NOT EXISTS "healthcare_prescription_items" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "prescription_id" INTEGER NOT NULL,
  "medicine_id" INTEGER,
  "prescribed_name" TEXT NOT NULL,
  "prescribed_strength" TEXT,
  "dosage_form" TEXT,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "approved_quantity" INTEGER,
  "directions_encrypted" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "substitution_allowed" BOOLEAN NOT NULL DEFAULT false,
  "pharmacist_note" TEXT,
  "order_item_id" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "healthcare_prescription_items_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "healthcare_prescription_items_prescription_id_status_idx" ON "healthcare_prescription_items" ("prescription_id", "status");
CREATE INDEX IF NOT EXISTS "healthcare_prescription_items_medicine_id_idx" ON "healthcare_prescription_items" ("medicine_id");
CREATE INDEX IF NOT EXISTS "healthcare_prescription_items_tenant_id_status_idx" ON "healthcare_prescription_items" ("tenant_id", "status");
CREATE TABLE IF NOT EXISTS "healthcare_prescription_reviews" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "review_uid" TEXT NOT NULL,
  "prescription_id" INTEGER NOT NULL,
  "provider_id" INTEGER NOT NULL,
  "reviewer_user_id" INTEGER NOT NULL,
  "reviewer_licence" TEXT,
  "decision" TEXT NOT NULL,
  "checklist" JSONB,
  "notes_encrypted" TEXT,
  "signature_hash" TEXT NOT NULL,
  "reviewed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "healthcare_prescription_reviews_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "healthcare_prescription_reviews_review_uid_key" ON "healthcare_prescription_reviews" ("review_uid");
CREATE INDEX IF NOT EXISTS "healthcare_prescription_reviews_prescription_id_reviewed_at_idx" ON "healthcare_prescription_reviews" ("prescription_id", "reviewed_at");
CREATE INDEX IF NOT EXISTS "healthcare_prescription_reviews_tenant_id_reviewer_user_id_idx" ON "healthcare_prescription_reviews" ("tenant_id", "reviewer_user_id");
CREATE TABLE IF NOT EXISTS "healthcare_consents" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "consent_uid" TEXT NOT NULL,
  "user_id" INTEGER NOT NULL,
  "purpose" TEXT NOT NULL,
  "granted" BOOLEAN NOT NULL,
  "policy_version" TEXT NOT NULL,
  "granted_at" TIMESTAMP(3),
  "withdrawn_at" TIMESTAMP(3),
  "evidence_hash" TEXT NOT NULL,
  "ip_address" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "healthcare_consents_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "healthcare_consents_consent_uid_key" ON "healthcare_consents" ("consent_uid");
CREATE UNIQUE INDEX IF NOT EXISTS "healthcare_consents_user_id_purpose_policy_version_key" ON "healthcare_consents" ("user_id", "purpose", "policy_version");
CREATE INDEX IF NOT EXISTS "healthcare_consents_tenant_id_user_id_idx" ON "healthcare_consents" ("tenant_id", "user_id");
CREATE TABLE IF NOT EXISTS "healthcare_access_logs" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "event_uid" TEXT NOT NULL,
  "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actor_user_id" INTEGER,
  "actor_type" TEXT NOT NULL,
  "actor_role" TEXT,
  "patient_user_id" INTEGER,
  "resource_type" TEXT NOT NULL,
  "resource_id" INTEGER NOT NULL,
  "action" TEXT NOT NULL,
  "purpose" TEXT NOT NULL,
  "lawful_basis" TEXT NOT NULL,
  "ip_address" TEXT,
  "user_agent" TEXT,
  "request_id" TEXT,
  "prev_hash" TEXT,
  "entry_hash" TEXT NOT NULL,
  "metadata" JSONB,
  CONSTRAINT "healthcare_access_logs_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "healthcare_access_logs_event_uid_key" ON "healthcare_access_logs" ("event_uid");
CREATE INDEX IF NOT EXISTS "healthcare_access_logs_patient_user_id_occurred_at_idx" ON "healthcare_access_logs" ("patient_user_id", "occurred_at");
CREATE INDEX IF NOT EXISTS "healthcare_access_logs_resource_type_resource_id_occurred_at_idx" ON "healthcare_access_logs" ("resource_type", "resource_id", "occurred_at");
CREATE INDEX IF NOT EXISTS "healthcare_access_logs_actor_user_id_occurred_at_idx" ON "healthcare_access_logs" ("actor_user_id", "occurred_at");
CREATE INDEX IF NOT EXISTS "healthcare_access_logs_tenant_id_occurred_at_idx" ON "healthcare_access_logs" ("tenant_id", "occurred_at");
CREATE TABLE IF NOT EXISTS "healthcare_service_offerings" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "service_uid" TEXT NOT NULL,
  "provider_id" INTEGER NOT NULL,
  "product_id" INTEGER,
  "service_type" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "delivery_mode" TEXT NOT NULL DEFAULT 'IN_PERSON',
  "country_code" CHAR(2) NOT NULL,
  "state" TEXT,
  "city" TEXT,
  "price" DECIMAL(12, 2),
  "currency" CHAR(3) NOT NULL DEFAULT 'NGN',
  "duration_minutes" INTEGER,
  "professional_user_id" INTEGER,
  "professional_credential_id" INTEGER,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "approved_by" INTEGER,
  "approved_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "healthcare_service_offerings_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "healthcare_service_offerings_service_uid_key" ON "healthcare_service_offerings" ("service_uid");
CREATE UNIQUE INDEX IF NOT EXISTS "healthcare_service_offerings_product_id_key" ON "healthcare_service_offerings" ("product_id");
CREATE INDEX IF NOT EXISTS "healthcare_service_offerings_provider_id_status_idx" ON "healthcare_service_offerings" ("provider_id", "status");
CREATE INDEX IF NOT EXISTS "healthcare_service_offerings_tenant_id_country_code_status_idx" ON "healthcare_service_offerings" ("tenant_id", "country_code", "status");
CREATE TABLE IF NOT EXISTS "healthcare_pharmacy_orders" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "order_uid" TEXT NOT NULL,
  "order_id" INTEGER NOT NULL,
  "provider_id" INTEGER NOT NULL,
  "prescription_id" INTEGER,
  "prescription_verified_at" TIMESTAMP(3),
  "pharmacist_review_status" TEXT NOT NULL DEFAULT 'PENDING',
  "reviewed_by_user_id" INTEGER,
  "reviewed_at" TIMESTAMP(3),
  "review_note" TEXT,
  "dispense_status" TEXT NOT NULL DEFAULT 'PENDING',
  "dispensed_by_user_id" INTEGER,
  "dispensed_at" TIMESTAMP(3),
  "delivery_method" TEXT NOT NULL DEFAULT 'DELIVERY',
  "cancellation_reason" TEXT,
  "refund_status" TEXT NOT NULL DEFAULT 'NONE',
  "support_case_ref" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "healthcare_pharmacy_orders_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "healthcare_pharmacy_orders_order_uid_key" ON "healthcare_pharmacy_orders" ("order_uid");
CREATE UNIQUE INDEX IF NOT EXISTS "healthcare_pharmacy_orders_order_id_key" ON "healthcare_pharmacy_orders" ("order_id");
CREATE INDEX IF NOT EXISTS "healthcare_pharmacy_orders_provider_id_pharmacist_review_status_idx" ON "healthcare_pharmacy_orders" ("provider_id", "pharmacist_review_status");
CREATE INDEX IF NOT EXISTS "healthcare_pharmacy_orders_tenant_id_dispense_status_idx" ON "healthcare_pharmacy_orders" ("tenant_id", "dispense_status");
CREATE TABLE IF NOT EXISTS "healthcare_dispense_records" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "pharmacy_order_id" INTEGER NOT NULL,
  "medicine_id" INTEGER NOT NULL,
  "batch_id" INTEGER,
  "batch_number" TEXT NOT NULL,
  "expiry_date" TIMESTAMP(3) NOT NULL,
  "quantity" INTEGER NOT NULL,
  "dispensed_by_user_id" INTEGER,
  "dispensed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "healthcare_dispense_records_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "healthcare_dispense_records_pharmacy_order_id_idx" ON "healthcare_dispense_records" ("pharmacy_order_id");
CREATE INDEX IF NOT EXISTS "healthcare_dispense_records_tenant_id_dispensed_at_idx" ON "healthcare_dispense_records" ("tenant_id", "dispensed_at");
CREATE TABLE IF NOT EXISTS "healthcare_incidents" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "incident_uid" TEXT NOT NULL,
  "reporter_user_id" INTEGER,
  "reporter_role" TEXT NOT NULL DEFAULT 'CUSTOMER',
  "provider_id" INTEGER,
  "product_id" INTEGER,
  "order_id" INTEGER,
  "prescription_id" INTEGER,
  "type" TEXT NOT NULL,
  "severity" TEXT NOT NULL DEFAULT 'MEDIUM',
  "summary" TEXT NOT NULL,
  "description_encrypted" TEXT,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "assigned_to" INTEGER,
  "action_taken" TEXT,
  "resolved_by" INTEGER,
  "resolved_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "healthcare_incidents_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "healthcare_incidents_incident_uid_key" ON "healthcare_incidents" ("incident_uid");
CREATE INDEX IF NOT EXISTS "healthcare_incidents_status_severity_created_at_idx" ON "healthcare_incidents" ("status", "severity", "created_at");
CREATE INDEX IF NOT EXISTS "healthcare_incidents_provider_id_created_at_idx" ON "healthcare_incidents" ("provider_id", "created_at");
CREATE INDEX IF NOT EXISTS "healthcare_incidents_tenant_id_status_idx" ON "healthcare_incidents" ("tenant_id", "status");

-- ---------- Tenant isolation from birth (ENABLE + FORCE + policy) ----------
GRANT SELECT, INSERT, UPDATE, DELETE ON
  "healthcare_region_policies",
  "healthcare_provider_profiles",
  "healthcare_provider_credentials",
  "healthcare_provider_staff",
  "healthcare_review_decisions",
  "healthcare_medicines",
  "healthcare_medicine_batches",
  "healthcare_prescriptions",
  "healthcare_prescription_items",
  "healthcare_prescription_reviews",
  "healthcare_consents",
  "healthcare_access_logs",
  "healthcare_service_offerings",
  "healthcare_pharmacy_orders",
  "healthcare_dispense_records",
  "healthcare_incidents"
TO "wmpc_runtime";

DO $$
DECLARE
  t TEXT;
BEGIN
  -- The table list is inlined (not a DECLARE variable) so the static RLS
  -- completeness guard in tests/tenantRlsMigrationIntegrity.test.ts can read it
  -- from the SQL: every healthcare table is protected at migration time.
  FOREACH t IN ARRAY ARRAY[
    'healthcare_region_policies',
    'healthcare_provider_profiles',
    'healthcare_provider_credentials',
    'healthcare_provider_staff',
    'healthcare_review_decisions',
    'healthcare_medicines',
    'healthcare_medicine_batches',
    'healthcare_prescriptions',
    'healthcare_prescription_items',
    'healthcare_prescription_reviews',
    'healthcare_consents',
    'healthcare_access_logs',
    'healthcare_service_offerings',
    'healthcare_pharmacy_orders',
    'healthcare_dispense_records',
    'healthcare_incidents'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format($fmt$
      CREATE POLICY tenant_isolation ON %I
        FOR ALL TO wmpc_runtime
        USING (
          tenant_id::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
          OR (tenant_id IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
          OR app_is_super_admin()
        )
        WITH CHECK (
          tenant_id::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
          OR app_is_super_admin()
        )
    $fmt$, t);
  END LOOP;
END $$;
