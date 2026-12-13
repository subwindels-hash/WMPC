-- One versioned, non-commercial reassignment. The purchase remains immutable.
ALTER TABLE license_changes ADD COLUMN transfer_to integer REFERENCES users(id),
 ADD COLUMN transfer_actor integer REFERENCES users(id), ADD COLUMN transfer_until timestamptz(3),
 ADD CONSTRAINT transfer_shape CHECK (CASE WHEN kind IN ('TRANSFER_OFFER','TRANSFER_ACCEPT','TRANSFER_CANCEL','TRANSFER_DECLINE') THEN
   num_nonnulls(transfer_to,transfer_actor,transfer_until)=3 AND source_fact_id ~ '^[a-f0-9-]{36}$'
   AND wallet_ledger_id IS NULL AND payment_transaction_id IS NULL AND transfer_until>created_at
   AND ((kind IN ('TRANSFER_ACCEPT','TRANSFER_DECLINE'))=(transfer_actor=transfer_to))
 ELSE num_nonnulls(transfer_to,transfer_actor,transfer_until)=0 END);
CREATE UNIQUE INDEX transfer_once ON license_changes(tenant_id,license_id) WHERE kind='TRANSFER_ACCEPT';
CREATE UNIQUE INDEX transfer_offer_id ON license_changes(tenant_id,source_fact_id) WHERE kind='TRANSFER_OFFER';
CREATE UNIQUE INDEX transfer_decision ON license_changes(tenant_id,source_fact_id) WHERE kind IN ('TRANSFER_ACCEPT','TRANSFER_CANCEL','TRANSFER_DECLINE');
CREATE INDEX incoming_transfers ON license_changes(tenant_id,transfer_to,transfer_until) WHERE kind='TRANSFER_OFFER';
CREATE FUNCTION guard_license_transfer() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE payer integer; last_event license_changes%ROWTYPE;
BEGIN
 SELECT l.customer_id INTO payer FROM license_keys k JOIN license_lines l ON l.tenant_id=k.tenant_id AND l.id=k.base_line_id
 WHERE k.id=NEW.license_id AND k.tenant_id=NEW.tenant_id AND l.agreement_id IS NULL AND l.units=1 AND k.assigned_to_user_id=l.customer_id
   AND NEW.transfer_to NOT IN (l.customer_id,l.seller_id) FOR UPDATE OF k;
 IF payer IS NULL OR NEW.transfer_actor NOT IN (payer,NEW.transfer_to) OR NEW.transfer_until<=clock_timestamp()
 THEN RAISE EXCEPTION 'Invalid transfer parties or deadline' USING ERRCODE='23514'; END IF;
 SELECT * INTO last_event FROM license_changes WHERE tenant_id=NEW.tenant_id AND license_id=NEW.license_id
   AND transfer_to IS NOT NULL ORDER BY sequence DESC LIMIT 1;
 IF NEW.kind='TRANSFER_OFFER' THEN
   IF NEW.transfer_until<=NEW.created_at+interval '24 hours' AND
      (last_event.id IS NULL OR last_event.kind IN ('TRANSFER_CANCEL','TRANSFER_DECLINE') OR
       (last_event.kind='TRANSFER_OFFER' AND last_event.transfer_until<=NEW.created_at)) THEN RETURN NEW; END IF;
 ELSIF last_event.kind='TRANSFER_OFFER' AND NEW.source_fact_id=last_event.source_fact_id AND NEW.transfer_to=last_event.transfer_to
   AND NEW.transfer_until=last_event.transfer_until AND NEW.sequence>last_event.sequence THEN
   IF NEW.kind<>'TRANSFER_ACCEPT' OR EXISTS (SELECT FROM license_changes r WHERE r.tenant_id=NEW.tenant_id AND r.license_id=NEW.license_id
     AND r.kind='KEY_ROTATED' AND r.sequence=NEW.sequence-1 AND r.created_at=NEW.created_at) THEN RETURN NEW; END IF;
 END IF;
 RAISE EXCEPTION 'Invalid transfer transition' USING ERRCODE='23514';
END $$;
CREATE TRIGGER transfer_guard BEFORE INSERT ON license_changes FOR EACH ROW WHEN (NEW.transfer_to IS NOT NULL) EXECUTE FUNCTION guard_license_transfer();

CREATE OR REPLACE VIEW license_ownership_history WITH (security_invoker=true) AS
WITH original AS (
 SELECT c.tenant_id,c.license_id,c.sequence AS epoch,c.id AS source_change_id,
        c.kind AS cause,c.created_at AS recorded_at,k.purchased_at AS effective_from,
        NULL::timestamptz AS effective_until,NULL::integer AS predecessor_epoch,
        CASE WHEN a.id IS NULL THEN 'USER' ELSE 'ORGANIZATION' END::text AS holder_type,
        coalesce(a.org_id,k.assigned_to_user_id) AS holder_id,
        l.customer_id AS payer_id,l.id AS line_id,l.order_id,k.unit_ordinal,
        coalesce(x.seat_user_id,k.assigned_to_user_id) AS operator_id,coalesce(x.seat_member_id,a.owner_member_id) AS owner_member_id,a.seats,a.amount AS agreed_price,
        a.id IS NULL OR EXISTS (SELECT FROM organizations g JOIN organization_members m ON m.org_id=g.id AND m.tenant_id=g.tenant_id
          JOIN users u ON u.tenant_id=g.tenant_id AND u.id=m.user_id WHERE g.id=a.org_id AND g.tenant_id=a.tenant_id
          AND m.id=coalesce(x.seat_member_id,a.owner_member_id) AND m.user_id=coalesce(x.seat_user_id,a.owner_id) AND m.role='OWNER' AND g.status='ACTIVE'
          AND u.email_verified AND u.account_status='ACTIVE') AS operator_active,x.created_at AS operator_changed_at
 FROM license_changes c
 JOIN license_keys k ON k.tenant_id=c.tenant_id AND k.id=c.license_id
 JOIN license_lines l ON l.tenant_id=k.tenant_id AND l.id=k.base_line_id
    AND l.digital_product_id=k.digital_product_id AND l.seller_id=k.seller_id
 LEFT JOIN license_agreements a ON a.tenant_id=l.tenant_id AND a.id=l.agreement_id AND a.owner_id=l.customer_id
    AND a.seller_id=l.seller_id AND a.revision_id=l.revision_id AND a.digital_product_id=l.digital_product_id AND a.decision='ACCEPTED'
 LEFT JOIN license_changes x ON x.tenant_id=k.tenant_id AND x.license_id=k.id AND a.id IS NOT NULL AND x.seat_scope='SUCCESSOR' AND x.kind='SEAT_ACCEPT'
 WHERE c.sequence=1 AND c.kind='ISSUE' AND k.assigned_to_user_id=l.customer_id
    AND k.unit_ordinal BETWEEN 1 AND l.units AND k.purchased_at IS NOT NULL AND (l.agreement_id IS NULL OR a.id IS NOT NULL)
), changed AS (SELECT * FROM license_changes WHERE kind='TRANSFER_ACCEPT')
SELECT o.tenant_id,o.license_id,o.epoch,o.source_change_id,o.cause,o.recorded_at,o.effective_from,
 t.created_at AS effective_until,o.predecessor_epoch,o.holder_type,o.holder_id,o.payer_id,o.line_id,o.order_id,o.unit_ordinal,
 o.operator_id,o.owner_member_id,o.seats,o.agreed_price,o.operator_active AND t.id IS NULL AS operator_active,o.operator_changed_at
FROM original o LEFT JOIN changed t USING(tenant_id,license_id)
UNION ALL
SELECT o.tenant_id,o.license_id,t.sequence,t.id,'TRANSFER'::text,t.created_at,t.created_at,NULL::timestamptz,1,
 'USER'::text,t.transfer_to,o.payer_id,o.line_id,o.order_id,o.unit_ordinal,t.transfer_to,NULL::integer,NULL::integer,NULL::numeric(12,2),
 EXISTS (SELECT FROM users u WHERE u.tenant_id=t.tenant_id AND u.id=t.transfer_to AND u.email_verified AND u.account_status='ACTIVE'),NULL::timestamptz(3)
FROM original o JOIN changed t USING(tenant_id,license_id) WHERE o.holder_type='USER';

ALTER TABLE license_activations DROP CONSTRAINT license_activations_ownership_epoch_check;
ALTER TABLE product_download_records DROP CONSTRAINT product_download_records_ownership_epoch_check;
ALTER TABLE license_requests DROP CONSTRAINT request_owner_shape,
 ADD CONSTRAINT request_owner_shape CHECK ((license_id IS NULL)=(ownership_epoch IS NULL));
CREATE FUNCTION validate_current_license_epoch() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS (SELECT FROM license_ownership_history h WHERE h.tenant_id=NEW.tenant_id AND h.license_id=NEW.license_id
    AND h.epoch=NEW.ownership_epoch AND h.effective_until IS NULL) THEN
    RAISE EXCEPTION 'Inactive ownership epoch' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER current_activation_epoch BEFORE INSERT ON license_activations FOR EACH ROW EXECUTE FUNCTION validate_current_license_epoch();
CREATE TRIGGER current_delivery_epoch BEFORE INSERT ON product_download_records FOR EACH ROW EXECUTE FUNCTION validate_current_license_epoch();
CREATE TRIGGER current_request_epoch BEFORE INSERT ON license_requests FOR EACH ROW WHEN (NEW.license_id IS NOT NULL) EXECUTE FUNCTION validate_current_license_epoch();
