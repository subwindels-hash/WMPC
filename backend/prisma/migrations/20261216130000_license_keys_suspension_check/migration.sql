-- Repair license_keys_check (added by 20261213140000_license_activations).
--
-- The original expression
--   CHECK (suspended_by IN ('ADMIN','VENDOR') AND base_line_id IS NOT NULL)
-- rejected every row that omitted base_line_id while suspended_by was NULL:
-- NULL AND FALSE evaluates to FALSE, so a plain (non-suspended) key without a
-- line could never be inserted — contradicting license_storage, which
-- explicitly allows the legacy mode (base_line_id IS NULL, plain key, no
-- digest/envelope), and breaking digitalProduct.service's mint/grant paths
-- (licenseKey.createMany of AVAILABLE keys and the on-demand ASSIGNED key).
-- Those paths had been failing against a real database since the constraint
-- landed; the fast suite mocks Prisma and never saw it.
--
-- The intent was conditional: only a suspension requires both the actor and
-- the base line. Rewrite the check accordingly. Validating the re-added
-- constraint also re-checks existing rows, which the corrected expression
-- accepts (suspended_by IS NULL → TRUE regardless of base_line_id).
ALTER TABLE license_keys DROP CONSTRAINT license_keys_check;
ALTER TABLE license_keys ADD CONSTRAINT license_keys_check
  CHECK (suspended_by IS NULL OR (suspended_by IN ('ADMIN', 'VENDOR') AND base_line_id IS NOT NULL));
