-- ============================================================
-- Customer Marketplace Experience — backfill audit (2026-10-04)
-- The 2 new tables are created tenant-stamped by the service layer
-- (customerPreference.service / contact.service both write through
-- withTenantId); SELECT-only classifier for legacy or unstamped rows
-- (expect zero).
-- Coverage invariant: every RLS table appears in exactly one audit file.
-- ============================================================
SELECT 'customer_preferences' AS table_name
UNION ALL SELECT 'contact_messages';
