-- Store the agreement as offered, not when payment eventually settles.
-- preserve_agreement permits only decision and decided_at to change.
ALTER TABLE license_agreements ADD COLUMN offer_en_v1 text,
  ADD CONSTRAINT enterprise_archive_size CHECK (octet_length(offer_en_v1) BETWEEN 1 AND 262144);

-- Keep historical decisions and withdrawals possible without inventing text.
CREATE FUNCTION license_require_enterprise_archive() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.offer_en_v1 IS NULL AND (TG_OP='INSERT' OR NEW.decision='ACCEPTED') THEN
    RAISE EXCEPTION 'An archived enterprise offer is required' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER enterprise_archive BEFORE INSERT OR UPDATE ON license_agreements
  FOR EACH ROW EXECUTE FUNCTION license_require_enterprise_archive();
