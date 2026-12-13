-- One opt-in package upgrade per original unit. Keep the original line and
-- payment evidence intact, even when an amendment is later reversed.
ALTER TABLE license_changes DROP CONSTRAINT paid_change_shape,
 ADD COLUMN upgrade_revision_id integer REFERENCES license_plan_revisions(id),
 ADD CONSTRAINT upgrade_shape CHECK ((kind='UPGRADE')=(upgrade_revision_id IS NOT NULL)),
 ADD CONSTRAINT paid_change_shape CHECK (
    (kind IN ('RENEW_USE','RENEW_SUPPORT','RENEW_UPDATE','ADD_SEATS','UPGRADE')) = (change_order_id IS NOT NULL)
    AND (purchase IS NOT NULL) = (change_order_id IS NOT NULL)
    AND (change_order_id IS NULL OR (wallet_ledger_id IS NOT NULL AND payment_transaction_id IS NULL AND jsonb_typeof(purchase)='object'))
 );
CREATE UNIQUE INDEX one_package_upgrade ON license_changes(tenant_id,license_id) WHERE upgrade_revision_id IS NOT NULL;
CREATE FUNCTION license_upgrade_valid() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS (
    SELECT FROM license_keys k JOIN license_lines l ON l.id=k.base_line_id AND l.tenant_id=k.tenant_id
    JOIN order_items i ON i.id=l.order_item_id AND i.tenant_id=l.tenant_id AND i.license_revision_id=l.revision_id
    JOIN license_plan_revisions r ON r.tenant_id=l.tenant_id AND r.digital_product_id=l.digital_product_id AND r.seller_id=l.seller_id
    JOIN orders o ON o.tenant_id=l.tenant_id AND o.id=NEW.change_order_id
    WHERE k.id=NEW.license_id AND k.tenant_id=NEW.tenant_id AND r.id=NEW.upgrade_revision_id
      AND r.retired_at IS NULL AND r.published_at<=clock_timestamp() AND r.terms->>'upgradeFromRevisionId'=l.revision_id::text
      AND o.currency='NGN' AND r.terms#>>'{price,currency}'=o.currency
      AND o.subtotal>0 AND o.subtotal+i.unit_price=(r.terms#>>'{price,amount}')::numeric
      AND NEW.purchase->>'revisionId'=r.id::text
 ) THEN RAISE EXCEPTION 'Invalid package upgrade' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER verify_upgrade BEFORE INSERT ON license_changes FOR EACH ROW WHEN (NEW.kind='UPGRADE') EXECUTE FUNCTION license_upgrade_valid();
CREATE FUNCTION license_current_plan(t integer,unit integer,original integer) RETURNS integer LANGUAGE sql STABLE AS $$
 SELECT coalesce((SELECT upgrade_revision_id FROM license_changes WHERE tenant_id=t AND license_id=unit AND upgrade_revision_id IS NOT NULL),original);
$$;
