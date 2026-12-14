-- Existing lines are immutable. Do not infer consent from a quote or payment.
-- Organization purchases retain their separate accepted agreement reference.
ALTER TABLE license_lines
  ADD COLUMN accepted_at timestamptz(3),
  ADD COLUMN acceptance_v1 text,
  ADD CONSTRAINT license_line_acceptance_shape CHECK (
    (accepted_at IS NULL AND acceptance_v1 IS NULL) OR
    (agreement_id IS NULL AND accepted_at IS NOT NULL AND isfinite(accepted_at)
      AND acceptance_v1 IS NOT NULL AND acceptance_v1 ~ '^[0-9a-f]{64}$')
  );
