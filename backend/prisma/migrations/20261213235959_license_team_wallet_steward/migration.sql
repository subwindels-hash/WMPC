-- Existing immutable invitation/response chain pins the granted scope.
ALTER TABLE license_changes DROP CONSTRAINT seat_scope_shape,
 ADD CONSTRAINT seat_scope_shape CHECK (seat_scope IS NULL OR
   (seat_scope IN ('TEST_ADMIN','BILLING_REVIEW','SEAT_STEWARD') AND seat_contract IS NOT NULL));
CREATE FUNCTION validate_seat_steward() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS (SELECT FROM license_ownership_history h
   JOIN organization_members m ON m.tenant_id=h.tenant_id AND m.org_id=h.holder_id
   JOIN users u ON u.id=m.user_id AND u.tenant_id=m.tenant_id
   WHERE h.tenant_id=NEW.tenant_id AND h.license_id=NEW.license_id AND h.holder_type='ORGANIZATION'
     AND h.operator_active AND m.id=NEW.seat_member_id AND m.user_id=NEW.seat_user_id AND m.role='ADMIN'
     AND m.user_id<>h.operator_id AND u.email_verified AND u.account_status='ACTIVE'
     AND (NEW.kind='SEAT_ACCEPT' OR NEW.seat_actor_id=h.operator_id))
 THEN RAISE EXCEPTION 'Invalid seat steward' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER seat_steward_guard BEFORE INSERT ON license_changes FOR EACH ROW
 WHEN (NEW.seat_scope='SEAT_STEWARD' AND NEW.kind IN ('SEAT_INVITE','SEAT_ACCEPT')) EXECUTE FUNCTION validate_seat_steward();
