-- SMM Service Management: remove the retired "VERIFY" action.
--
-- Selling account verification / blue-badge is not a deliverable SMM engagement
-- service (identity verification lives under NIN_BVN / CAC), so it is dropped
-- from every existing SMM catalog row and added to a server-owned block list so
-- quotes carrying it fail closed.

UPDATE nigerian_service_catalog
SET config = jsonb_set(
      jsonb_set(
        config::jsonb,
        '{products}',
        COALESCE(
          (
            SELECT jsonb_agg(product)
            FROM jsonb_array_elements(
              CASE
                WHEN jsonb_typeof(config::jsonb -> 'products') = 'array' THEN config::jsonb -> 'products'
                ELSE '[]'::jsonb
              END
            ) AS product
            WHERE upper(COALESCE(product ->> 'code', '')) NOT IN
              ('VERIFY', 'VERIFICATION', 'VERIFIED_BADGE', 'BLUE_BADGE', 'BLUE_TICK')
          ),
          '[]'::jsonb
        ),
        true
      ),
      '{blockedProductCodes}',
      '["VERIFY","VERIFICATION","VERIFIED_BADGE","BLUE_BADGE","BLUE_TICK"]'::jsonb,
      true
    ),
    updated_at = NOW()
WHERE service_type = 'SMM';
