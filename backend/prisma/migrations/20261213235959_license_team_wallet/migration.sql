-- One negotiated agreement can fund exactly one immutable purchase line.
ALTER TABLE license_lines ADD COLUMN agreement_id integer UNIQUE REFERENCES license_agreements(id);
ALTER TABLE license_lines ADD COLUMN checkout_digest text,
 ADD CONSTRAINT agreement_checkout_shape CHECK ((agreement_id IS NULL AND checkout_digest IS NULL) OR
 (agreement_id IS NOT NULL AND units=1 AND checkout_digest IS NOT NULL AND checkout_digest ~ '^[a-f0-9]{64}$'));
CREATE FUNCTION validate_enterprise_purchase() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS (
  SELECT FROM license_agreements a JOIN orders o ON o.id=NEW.order_id AND o.tenant_id=a.tenant_id
  JOIN order_items i ON i.order_id=o.id AND i.tenant_id=o.tenant_id AND i.id=NEW.order_item_id
  JOIN organizations g ON g.tenant_id=a.tenant_id AND g.id=a.org_id AND g.status='ACTIVE'
  JOIN organization_members m ON m.tenant_id=g.tenant_id AND m.org_id=g.id AND m.id=a.owner_member_id AND m.user_id=a.owner_id AND m.role='OWNER'
  JOIN users u ON u.tenant_id=g.tenant_id AND u.id=m.user_id AND u.email_verified AND u.account_status='ACTIVE'
  WHERE a.id=NEW.agreement_id AND a.tenant_id=NEW.tenant_id AND a.owner_id=NEW.customer_id
  AND a.decision='ACCEPTED' AND a.expires_at>clock_timestamp() AND a.seller_id=NEW.seller_id
  AND a.digital_product_id=NEW.digital_product_id AND a.revision_id=NEW.revision_id
  AND i.product_id=a.product_id AND i.license_revision_id=a.revision_id AND i.license_quote_digest=a.digest
  AND i.unit_price=a.amount AND i.total_price=a.amount AND i.quantity=1 AND o.subtotal=a.amount AND o.tax_amount>=0
  AND o.total_amount IN (a.amount,a.amount+o.tax_amount) AND o.currency=a.currency AND o.payment_method='WALLET'
  AND o.managed_units=1 AND NOT o.is_demo AND o.gift_card_id IS NULL AND o.shipping_fee=0 AND o.discount_amount=0 AND o.promotion_discount=0
 ) THEN RAISE EXCEPTION 'Invalid organization purchase' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
-- Keep public catalog validation unchanged for every ordinary order.
DROP TRIGGER check_package_price ON license_lines;
CREATE TRIGGER check_package_price BEFORE INSERT ON license_lines FOR EACH ROW WHEN (NEW.agreement_id IS NULL) EXECUTE FUNCTION validate_license_package();
CREATE TRIGGER check_agreement_price BEFORE INSERT ON license_lines FOR EACH ROW WHEN (NEW.agreement_id IS NOT NULL) EXECUTE FUNCTION validate_enterprise_purchase();
CREATE OR REPLACE VIEW license_ownership_history WITH (security_invoker=true) AS
 SELECT c.tenant_id,c.license_id,c.sequence AS epoch,c.id AS source_change_id,
        c.kind AS cause,c.created_at AS recorded_at,k.purchased_at AS effective_from,
        NULL::timestamptz AS effective_until,NULL::integer AS predecessor_epoch,
        CASE WHEN a.id IS NULL THEN 'USER' ELSE 'ORGANIZATION' END::text AS holder_type,
        coalesce(a.org_id,k.assigned_to_user_id) AS holder_id,
        l.customer_id AS payer_id,l.id AS line_id,l.order_id,k.unit_ordinal,
        k.assigned_to_user_id AS operator_id,a.owner_member_id,a.seats,a.amount AS agreed_price,
        a.id IS NULL OR EXISTS (SELECT FROM organizations g JOIN organization_members m ON m.org_id=g.id AND m.tenant_id=g.tenant_id
          JOIN users u ON u.tenant_id=g.tenant_id AND u.id=m.user_id WHERE g.id=a.org_id AND g.tenant_id=a.tenant_id
          AND m.id=a.owner_member_id AND m.user_id=a.owner_id AND m.role='OWNER' AND g.status='ACTIVE'
          AND u.email_verified AND u.account_status='ACTIVE') AS operator_active
 FROM license_changes c
 JOIN license_keys k ON k.tenant_id=c.tenant_id AND k.id=c.license_id
 JOIN license_lines l ON l.tenant_id=k.tenant_id AND l.id=k.base_line_id
    AND l.digital_product_id=k.digital_product_id AND l.seller_id=k.seller_id
 LEFT JOIN license_agreements a ON a.tenant_id=l.tenant_id AND a.id=l.agreement_id AND a.owner_id=l.customer_id
    AND a.seller_id=l.seller_id AND a.revision_id=l.revision_id AND a.digital_product_id=l.digital_product_id AND a.decision='ACCEPTED'
 WHERE c.sequence=1 AND c.kind='ISSUE' AND k.assigned_to_user_id=l.customer_id
    AND k.unit_ordinal BETWEEN 1 AND l.units AND k.purchased_at IS NOT NULL AND (l.agreement_id IS NULL OR a.id IS NOT NULL);
