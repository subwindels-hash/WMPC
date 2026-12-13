-- NULL is the original status-only scope. Existing invitations cannot be
-- promoted in place; a technical grant requires a new invitation and consent.
ALTER TABLE license_changes ADD COLUMN seat_scope text,
 ADD CONSTRAINT seat_scope_shape CHECK (seat_scope IS NULL OR (seat_scope='TEST_ADMIN' AND seat_contract IS NOT NULL));
CREATE FUNCTION preserve_seat_scope() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS (SELECT FROM license_changes i WHERE i.tenant_id=NEW.tenant_id
   AND i.license_id=NEW.license_id AND i.kind='SEAT_INVITE' AND i.source_fact_id=NEW.source_fact_id
   AND i.seat_contract=NEW.seat_contract AND i.seat_scope IS NOT DISTINCT FROM NEW.seat_scope)
 THEN RAISE EXCEPTION 'Seat scope differs from invitation' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER seat_scope_guard BEFORE INSERT ON license_changes FOR EACH ROW
 WHEN (NEW.kind IN ('SEAT_ACCEPT','SEAT_DECLINE','SEAT_REVOKE')) EXECUTE FUNCTION preserve_seat_scope();
