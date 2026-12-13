-- One synchronous wallet order per paid amendment; no new key or base line.
ALTER TABLE license_changes
  ADD COLUMN change_order_id integer UNIQUE REFERENCES orders(id),
  ADD COLUMN purchase jsonb,
  ADD CONSTRAINT paid_change_shape CHECK (
    (kind IN ('RENEW_USE','RENEW_SUPPORT','RENEW_UPDATE','ADD_SEATS')) = (change_order_id IS NOT NULL)
    AND (purchase IS NOT NULL) = (change_order_id IS NOT NULL)
    AND (change_order_id IS NULL OR (wallet_ledger_id IS NOT NULL AND payment_transaction_id IS NULL AND jsonb_typeof(purchase)='object'))
  );
CREATE INDEX license_paid_changes ON license_changes(tenant_id,license_id,sequence) WHERE change_order_id IS NOT NULL;
CREATE FUNCTION license_change_paid(t integer, unit integer, oid_arg integer, debit integer) RETURNS boolean
LANGUAGE sql STABLE AS $$
 SELECT EXISTS (
  SELECT FROM license_keys k JOIN digital_products d ON d.id=k.digital_product_id AND d.tenant_id=t
  JOIN orders o ON o.id=oid_arg AND o.tenant_id=t AND o.customer_id=k.assigned_to_user_id AND o.vendor_id=k.seller_id
  JOIN order_items i ON i.order_id=o.id AND i.tenant_id=t AND i.product_id=d.product_id AND i.quantity=1 AND i.total_price=o.subtotal
  JOIN wallet_ledger w ON w.id=debit AND w.tenant_id=t AND w.amount=o.total_amount AND w.related_entity_id=o.id
  JOIN wallets a ON a.id=w.wallet_id AND a.user_id=o.customer_id AND a.tenant_id=t AND a.currency=o.currency
  WHERE k.tenant_id=t AND k.id=unit AND k.base_line_id IS NOT NULL AND o.managed_units=0 AND NOT o.is_demo
    AND o.paid_at IS NOT NULL AND o.cancelled_at IS NULL AND o.status NOT IN ('PENDING','CANCELLED','REFUNDED')
    AND o.payment_method='WALLET' AND o.total_amount>0 AND o.gift_card_id IS NULL AND w.related_entity='order'
    AND w.status='COMPLETED' AND w.type='DEBIT' AND w.category='PURCHASE' AND w.reversed_by IS NULL
 );
$$;
CREATE FUNCTION license_verify_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT license_change_paid(NEW.tenant_id,NEW.license_id,NEW.change_order_id,NEW.wallet_ledger_id) THEN
   RAISE EXCEPTION 'Invalid amendment payment' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER verify_amendment BEFORE INSERT ON license_changes FOR EACH ROW WHEN (NEW.change_order_id IS NOT NULL) EXECUTE FUNCTION license_verify_change();
