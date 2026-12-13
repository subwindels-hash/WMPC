-- Named status readers only. Keep the immutable membership snapshot even if
-- the member is removed. Do not cascade deletion from the org directory.
ALTER TABLE license_changes
 ADD COLUMN seat_contract text,
 ADD COLUMN seat_member_id integer,
 ADD COLUMN seat_user_id integer,
 ADD COLUMN seat_actor_id integer,
 ADD COLUMN seat_until timestamptz(3),
 ADD CONSTRAINT seat_event_shape CHECK (
  CASE WHEN kind IN ('SEAT_INVITE','SEAT_ACCEPT','SEAT_DECLINE','SEAT_REVOKE') THEN
    num_nonnulls(seat_contract,seat_member_id,seat_user_id,seat_actor_id,seat_until)=5
    AND seat_contract ~ '^[0-9a-f]{64}$' AND seat_member_id>0 AND seat_user_id>0 AND seat_actor_id>0
    AND source_fact_id ~ '^[0-9a-f-]{36}$' AND wallet_ledger_id IS NULL AND payment_transaction_id IS NULL
    AND ((kind IN ('SEAT_ACCEPT','SEAT_DECLINE')) = (seat_actor_id=seat_user_id))
    AND (kind='SEAT_REVOKE' OR seat_until>created_at)
  ELSE num_nonnulls(seat_contract,seat_member_id,seat_user_id,seat_actor_id,seat_until)=0 END);
CREATE INDEX seat_latest ON license_changes(tenant_id,license_id,seat_contract,source_fact_id,sequence DESC) WHERE seat_contract IS NOT NULL;
CREATE FUNCTION validate_seat_event() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE previous license_changes%ROWTYPE;
BEGIN
 PERFORM 1 FROM license_keys WHERE tenant_id=NEW.tenant_id AND id=NEW.license_id FOR UPDATE;
 SELECT * INTO previous FROM license_changes WHERE tenant_id=NEW.tenant_id AND license_id=NEW.license_id
   AND seat_contract=NEW.seat_contract AND source_fact_id=NEW.source_fact_id ORDER BY sequence DESC LIMIT 1;
 IF NEW.kind='SEAT_INVITE' THEN
   IF previous.id IS NULL THEN RETURN NEW; END IF;
 ELSIF previous.seat_member_id=NEW.seat_member_id AND previous.seat_user_id=NEW.seat_user_id AND previous.sequence<NEW.sequence THEN
   IF NEW.kind='SEAT_REVOKE' AND previous.kind IN ('SEAT_INVITE','SEAT_ACCEPT') THEN RETURN NEW; END IF;
   IF NEW.kind IN ('SEAT_ACCEPT','SEAT_DECLINE') AND previous.kind='SEAT_INVITE' AND previous.seat_until>clock_timestamp() THEN RETURN NEW; END IF;
 END IF;
 RAISE EXCEPTION 'Invalid seat transition' USING ERRCODE='23514';
END $$;
CREATE TRIGGER seat_transition BEFORE INSERT ON license_changes FOR EACH ROW WHEN (NEW.seat_contract IS NOT NULL) EXECUTE FUNCTION validate_seat_event();
