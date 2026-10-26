-- ============================================================
-- Rollback for 20261025180000_pharmacy_healthcare_marketplace
--
-- Safe to run only after the feature has been disabled and any retained
-- healthcare records have been exported/archived under the applicable
-- retention rule (see docs/healthcare/PHARMACY_HEALTHCARE.md §9). Dropping
-- these tables deletes prescriptions and access logs, which is a data-loss
-- action and must be a deliberate, reviewed operation — not a routine deploy
-- step.
--
-- The migration is additive: no existing table was altered, so nothing else
-- needs restoring.
-- ============================================================

DROP TABLE IF EXISTS "healthcare_dispense_records" CASCADE;
DROP TABLE IF EXISTS "healthcare_pharmacy_orders" CASCADE;
DROP TABLE IF EXISTS "healthcare_incidents" CASCADE;
DROP TABLE IF EXISTS "healthcare_service_offerings" CASCADE;
DROP TABLE IF EXISTS "healthcare_access_logs" CASCADE;
DROP TABLE IF EXISTS "healthcare_consents" CASCADE;
DROP TABLE IF EXISTS "healthcare_prescription_reviews" CASCADE;
DROP TABLE IF EXISTS "healthcare_prescription_items" CASCADE;
DROP TABLE IF EXISTS "healthcare_prescriptions" CASCADE;
DROP TABLE IF EXISTS "healthcare_medicine_batches" CASCADE;
DROP TABLE IF EXISTS "healthcare_medicines" CASCADE;
DROP TABLE IF EXISTS "healthcare_review_decisions" CASCADE;
DROP TABLE IF EXISTS "healthcare_provider_staff" CASCADE;
DROP TABLE IF EXISTS "healthcare_provider_credentials" CASCADE;
DROP TABLE IF EXISTS "healthcare_provider_profiles" CASCADE;
DROP TABLE IF EXISTS "healthcare_region_policies" CASCADE;
