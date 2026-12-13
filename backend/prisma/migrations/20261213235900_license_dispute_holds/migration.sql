-- Separate, immutable facts rather than another writer of suspended_by.
ALTER TABLE license_changes
  ADD COLUMN dispute_id integer REFERENCES disputes(id),
  ADD COLUMN dispute_reviewer_id integer REFERENCES users(id),
  ADD CONSTRAINT dispute_shape CHECK (
    (kind IN ('DISPUTE_HOLD','DISPUTE_RELEASE') AND dispute_id IS NOT NULL AND dispute_reviewer_id IS NOT NULL
      AND source_fact_id='dispute:'||dispute_id AND wallet_ledger_id IS NULL AND payment_transaction_id IS NULL)
    OR (kind NOT IN ('DISPUTE_HOLD','DISPUTE_RELEASE') AND dispute_id IS NULL AND dispute_reviewer_id IS NULL)),
  ADD CONSTRAINT license_dispute_action UNIQUE(tenant_id,license_id,dispute_id,kind);

-- The dispute status alone never grants or removes a right. In particular,
-- a seller opening a case cannot put a buyer's licenses on hold.
CREATE FUNCTION license_dispute_held(t integer,unit integer) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT FROM license_changes h
    WHERE h.tenant_id=t AND h.license_id=unit AND h.dispute_id IS NOT NULL AND h.kind='DISPUTE_HOLD'
      AND NOT EXISTS (SELECT FROM license_changes r WHERE r.tenant_id=t AND r.license_id=unit
        AND r.dispute_id=h.dispute_id AND r.kind='DISPUTE_RELEASE'));
$$;

CREATE FUNCTION validate_dispute_action() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE phase text;
BEGIN
  SELECT d.status::text INTO phase FROM disputes d
    JOIN license_keys k ON k.tenant_id=d.tenant_id AND k.id=NEW.license_id
    JOIN license_lines l ON l.tenant_id=d.tenant_id AND l.id=k.base_line_id
    JOIN orders o ON o.tenant_id=d.tenant_id AND o.id=d.order_id AND o.vendor_id=l.seller_id AND o.customer_id=l.customer_id
    WHERE d.tenant_id=NEW.tenant_id AND d.id=NEW.dispute_id
      AND NEW.dispute_reviewer_id NOT IN (d.opened_by,l.customer_id,l.seller_id)
      AND (o.id=l.order_id OR EXISTS (SELECT FROM license_changes c WHERE c.tenant_id=d.tenant_id
            AND c.license_id=k.id AND c.change_order_id=o.id)) FOR UPDATE OF d;
  IF NEW.kind='DISPUTE_HOLD' AND phase IN ('OPEN','UNDER_REVIEW','ESCALATED') THEN RETURN NEW; END IF;
  IF NEW.kind='DISPUTE_RELEASE' AND phase IN ('RESOLVED','CLOSED') AND EXISTS (
    SELECT FROM license_changes h WHERE h.tenant_id=NEW.tenant_id AND h.license_id=NEW.license_id
      AND h.dispute_id=NEW.dispute_id AND h.kind='DISPUTE_HOLD' AND h.sequence<NEW.sequence
      AND h.dispute_reviewer_id<>NEW.dispute_reviewer_id) THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'Invalid license dispute transition' USING ERRCODE='23514';
END $$;
CREATE TRIGGER dispute_action BEFORE INSERT ON license_changes FOR EACH ROW
  WHEN (NEW.dispute_id IS NOT NULL) EXECUTE FUNCTION validate_dispute_action();
