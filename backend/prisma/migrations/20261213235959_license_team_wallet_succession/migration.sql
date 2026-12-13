-- The organization remains the holder; only its named operator changes once.
ALTER TABLE license_changes DROP CONSTRAINT seat_scope_shape,
 ADD CONSTRAINT seat_scope_shape CHECK (seat_scope IS NULL OR
 (seat_scope IN ('TEST_ADMIN','BILLING_REVIEW','SEAT_STEWARD','SUCCESSOR') AND seat_contract IS NOT NULL));
CREATE UNIQUE INDEX one_license_successor ON license_changes(tenant_id,license_id)
 WHERE seat_scope='SUCCESSOR' AND kind='SEAT_ACCEPT';
CREATE FUNCTION validate_license_successor() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS (SELECT FROM license_changes WHERE tenant_id=NEW.tenant_id AND license_id=NEW.license_id
    AND seat_scope='SUCCESSOR' AND kind='SEAT_ACCEPT') THEN
   RAISE EXCEPTION 'Operator already changed' USING ERRCODE='23514';
 END IF;
 IF NEW.kind IN ('SEAT_DECLINE','SEAT_REVOKE') THEN RETURN NEW; END IF;
 IF NOT EXISTS (SELECT FROM license_ownership_history h
   JOIN license_keys k ON k.tenant_id=h.tenant_id AND k.id=h.license_id
   JOIN organization_members m ON m.tenant_id=h.tenant_id AND m.org_id=h.holder_id
   JOIN users u ON u.id=m.user_id AND u.tenant_id=m.tenant_id
   WHERE h.tenant_id=NEW.tenant_id AND h.license_id=NEW.license_id AND h.holder_type='ORGANIZATION'
    AND h.operator_active AND m.id=NEW.seat_member_id AND m.user_id=NEW.seat_user_id AND m.role='OWNER'
    AND m.user_id NOT IN (h.operator_id,k.seller_id) AND u.email_verified AND u.account_status='ACTIVE'
    AND ((NEW.kind='SEAT_INVITE' AND NEW.seat_actor_id=h.operator_id) OR
      (NEW.kind='SEAT_ACCEPT' AND EXISTS (SELECT FROM license_changes r WHERE r.tenant_id=h.tenant_id
       AND r.license_id=h.license_id AND r.sequence=NEW.sequence-1 AND r.kind='KEY_ROTATED' AND r.created_at=NEW.created_at))))
 THEN RAISE EXCEPTION 'Invalid operator succession' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER successor_guard BEFORE INSERT ON license_changes FOR EACH ROW
 WHEN (NEW.seat_scope='SUCCESSOR') EXECUTE FUNCTION validate_license_successor();
CREATE OR REPLACE VIEW license_ownership_history WITH (security_invoker=true) AS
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
    AND k.unit_ordinal BETWEEN 1 AND l.units AND k.purchased_at IS NOT NULL AND (l.agreement_id IS NULL OR a.id IS NOT NULL);
CREATE OR REPLACE FUNCTION ensure_support_coverage() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='UPDATE' AND NOT (OLD.status IN ('RESOLVED','CLOSED') AND NEW.status IN ('OPEN','IN_PROGRESS')) THEN RETURN NEW; END IF;
  IF NOT EXISTS (SELECT FROM license_rights r JOIN license_keys k ON k.id=r.license_id AND k.tenant_id=r.tenant_id
     WHERE r.tenant_id=NEW.tenant_id AND r.license_id=NEW.license_id AND r.kind='SUPPORT'
     AND EXISTS (SELECT FROM license_ownership_history h WHERE h.tenant_id=k.tenant_id AND h.license_id=k.id AND h.operator_active AND h.operator_id=NEW.user_id) AND k.status='ASSIGNED' AND k.suspended_by IS NULL
     AND r.starts_at<=clock_timestamp() AND (r.ends_at IS NULL OR r.ends_at>clock_timestamp())) THEN
    RAISE EXCEPTION 'No applicable support coverage' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION license_delivery_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    IF NEW.consumed_at IS NOT NULL OR NOT EXISTS (SELECT FROM license_keys k
        WHERE k.id=NEW.license_id AND k.tenant_id=NEW.tenant_id AND k.base_line_id IS NOT NULL
          AND EXISTS (SELECT FROM license_ownership_history h WHERE h.tenant_id=k.tenant_id AND h.license_id=k.id AND h.operator_active AND h.operator_id=NEW.customer_id) AND k.seller_id=NEW.seller_id AND k.digital_product_id=NEW.digital_product_id)
       OR (NEW.activation_id IS NOT NULL AND NOT EXISTS (SELECT FROM license_activations a
        WHERE a.id=NEW.activation_id AND a.tenant_id=NEW.tenant_id AND a.license_id=NEW.license_id
          AND a.opened_at IS NOT NULL AND a.closed_at IS NULL)) THEN
      RAISE EXCEPTION 'Invalid delivery binding' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
  END IF;
  IF TG_OP='UPDATE' AND OLD.consumed_at IS NULL AND NEW.consumed_at IS NOT NULL
     AND to_jsonb(OLD)-'consumed_at'=to_jsonb(NEW)-'consumed_at' THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'Immutable download history' USING ERRCODE='23514';
END $$;
