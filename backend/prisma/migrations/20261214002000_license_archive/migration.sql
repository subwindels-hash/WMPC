-- Preserve the exact English checkout document; never reconstruct one for past buyers.
-- immutable_line already protects the entire row against update and deletion.
ALTER TABLE license_lines
  ADD COLUMN agreement_en_v1 text,
  ADD CONSTRAINT license_archive_requires_receipt CHECK (
    agreement_en_v1 IS NULL OR (acceptance_v1 IS NOT NULL AND agreement_id IS NULL
      AND octet_length(agreement_en_v1) BETWEEN 1 AND 262144)
  );
