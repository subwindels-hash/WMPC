-- A unit allocation consumes an EXISTING order refund credit, never creates it.
ALTER TABLE license_changes ADD COLUMN refund_credit_id integer UNIQUE REFERENCES wallet_ledger(id),
  ADD CONSTRAINT refund_unit_shape CHECK ((kind='UNIT_REFUND')=(refund_credit_id IS NOT NULL));
CREATE UNIQUE INDEX license_unit_cancelled ON license_changes(tenant_id,license_id)
  WHERE kind IN ('UNIT_REFUND','ORDER_REFUND','ORDER_CANCELLED');
CREATE INDEX license_order_credits ON wallet_ledger(tenant_id,related_entity_id,id)
  WHERE category='REFUND' AND type='CREDIT' AND related_entity='order' AND status='COMPLETED' AND reversed_by IS NULL;

-- Invoker rights: tenant RLS still applies. A mismatched currency/party or
-- conflicting completion amount is not sufficient evidence for cancellation.
CREATE FUNCTION license_refund_state(t integer,oid_arg integer,unit integer) RETURNS text LANGUAGE sql STABLE AS $$
 WITH credits AS (
   SELECT count(*) n, sum(w.amount) amount,
     bool_and((a.user_id=o.customer_id AND a.currency=o.currency AND w.amount>0 AND w.created_at>=o.paid_at) IS TRUE) valid,
     count(c.id) mapped, bool_or(c.license_id=unit) target
   FROM wallet_ledger w JOIN orders o ON o.id=oid_arg AND o.tenant_id=t
   LEFT JOIN wallets a ON a.tenant_id=t AND a.id=w.wallet_id
   LEFT JOIN license_changes c ON c.tenant_id=t AND c.refund_credit_id=w.id
   WHERE w.tenant_id=t AND w.related_entity_id=oid_arg AND w.related_entity='order'
     AND w.category='REFUND' AND w.type='CREDIT' AND w.status='COMPLETED' AND w.reversed_by IS NULL
 ), completed AS (
   SELECT sum(amount) amount FROM refunds WHERE tenant_id=t AND order_id=oid_arg AND status='COMPLETED'
 )
 SELECT CASE
   WHEN o.status='CANCELLED' AND o.cancelled_at IS NOT NULL AND o.paid_at IS NOT NULL THEN 'ORDER_CANCELLED'
   WHEN c.target THEN 'UNIT_REFUND'
   WHEN (c.n>0 AND (c.valid IS NOT TRUE OR c.amount>o.total_amount)) OR (f.amount IS NOT NULL AND f.amount IS DISTINCT FROM c.amount) THEN 'REFUND_REVIEW'
   WHEN c.n=1 AND c.amount=o.total_amount AND o.status='REFUNDED' THEN 'ORDER_REFUND'
   WHEN c.n>c.mapped AND c.amount<o.total_amount AND o.status NOT IN ('REFUNDED','CANCELLED','PENDING') AND o.cancelled_at IS NULL THEN 'PARTIAL_REFUND'
   WHEN c.n>c.mapped OR o.status IN ('REFUNDED','CANCELLED') OR o.cancelled_at IS NOT NULL THEN 'REFUND_REVIEW'
   ELSE NULL END
 FROM orders o CROSS JOIN credits c CROSS JOIN completed f WHERE o.tenant_id=t AND o.id=oid_arg;
$$;

CREATE FUNCTION license_amendment_clear(t integer,unit integer,oid_arg integer,debit integer) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT license_change_paid(t,unit,oid_arg,debit) AND license_refund_state(t,oid_arg,unit) IS NULL;
$$;

-- Only exact one-unit credits against plain, undiscounted wallet purchases.
-- Never infer which unit was returned from quantity, price or a customer note.
CREATE FUNCTION license_allocatable(t integer,unit integer,credit integer) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS (
   SELECT FROM license_keys k JOIN license_lines l ON l.tenant_id=t AND l.id=k.base_line_id
   JOIN orders o ON o.tenant_id=t AND o.id=l.order_id AND o.customer_id=l.customer_id AND o.vendor_id=l.seller_id
   JOIN order_items i ON i.tenant_id=t AND i.id=l.order_item_id AND i.order_id=o.id AND i.quantity=l.units
   JOIN digital_products d ON d.id=l.digital_product_id AND d.tenant_id=t AND d.product_id=i.product_id
   JOIN license_plan_revisions p ON p.tenant_id=t AND p.id=l.revision_id
   JOIN wallet_ledger w ON w.id=credit AND w.tenant_id=t AND w.amount=i.unit_price AND w.related_entity_id=o.id
   JOIN wallets a ON a.tenant_id=t AND a.id=w.wallet_id AND a.user_id=o.customer_id AND a.currency=o.currency
   WHERE k.tenant_id=t AND k.id=unit AND k.status='ASSIGNED' AND o.payment_method='WALLET'
     AND w.category='REFUND' AND w.type='CREDIT' AND w.related_entity='order' AND w.status='COMPLETED' AND w.reversed_by IS NULL
     AND o.tax_amount=0 AND o.shipping_fee=0 AND o.discount_amount=0 AND o.promotion_discount=0 AND o.gift_card_id IS NULL
     AND o.total_amount=o.subtotal AND i.total_price=i.quantity*i.unit_price AND i.unit_price>0
     AND (p.terms#>>'{price,amount}')::numeric=i.unit_price AND p.terms#>>'{price,currency}'=o.currency
     AND license_refund_state(t,o.id,unit)='PARTIAL_REFUND'
     AND NOT EXISTS(SELECT FROM license_changes WHERE tenant_id=t AND refund_credit_id=credit)
 );
$$;
CREATE FUNCTION validate_license_refund() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.kind='UNIT_REFUND' THEN
   IF license_allocatable(NEW.tenant_id,NEW.license_id,NEW.refund_credit_id) THEN RETURN NEW; END IF;
 ELSIF EXISTS (SELECT FROM license_keys k JOIN license_lines l ON l.tenant_id=k.tenant_id AND l.id=k.base_line_id
   WHERE k.tenant_id=NEW.tenant_id AND k.id=NEW.license_id AND license_refund_state(k.tenant_id,l.order_id,k.id)=NEW.kind) THEN RETURN NEW;
 END IF;
 RAISE EXCEPTION 'Invalid refund allocation' USING ERRCODE='23514';
END $$;
CREATE TRIGGER validate_refund BEFORE INSERT ON license_changes FOR EACH ROW
  WHEN (NEW.kind IN ('UNIT_REFUND','ORDER_REFUND','ORDER_CANCELLED')) EXECUTE FUNCTION validate_license_refund();
