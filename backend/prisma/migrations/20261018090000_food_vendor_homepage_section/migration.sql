-- Food vendors (quick order) homepage section.
--
-- Adds the `foodVendors` section to every saved MARKETPLACE homepage config so
-- the vendor rail is listed (and toggleable) in the Homepage Manager. Idempotent:
-- homepages that already carry the key are untouched, and configs without a
-- `sections` array get one.
UPDATE "homepages"
SET "config" = jsonb_set(
  COALESCE("config", '{}'::jsonb),
  '{sections}',
  COALESCE("config"->'sections', '[]'::jsonb) || '[{"key":"foodVendors","enabled":true,"order":25}]'::jsonb
)
WHERE "template" = 'MARKETPLACE'
  AND NOT EXISTS (
    SELECT 1
    FROM jsonb_array_elements(COALESCE("config"->'sections', '[]'::jsonb)) AS section
    WHERE section->>'key' = 'foodVendors'
  );
