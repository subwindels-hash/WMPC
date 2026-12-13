-- Null for legacy orders and pre-package contracts. Never depend on returned
-- nested-create row order to associate a package with its priced order item.
ALTER TABLE order_items ADD COLUMN license_revision_id integer REFERENCES license_plan_revisions(id),
  ADD COLUMN license_quote_digest text,
  ADD CONSTRAINT order_license_quote CHECK ((license_revision_id IS NULL AND license_quote_digest IS NULL) OR
    (license_revision_id IS NOT NULL AND license_quote_digest IS NOT NULL AND license_quote_digest ~ '^[a-f0-9]{64}$')),
  ADD CONSTRAINT order_license_package UNIQUE(order_id,product_id,license_revision_id);
CREATE TRIGGER immutable_license_price BEFORE UPDATE OF license_revision_id,license_quote_digest,product_id,order_id,quantity,unit_price,total_price,tenant_id ON order_items
  FOR EACH ROW WHEN (OLD.license_revision_id IS NOT NULL OR NEW.license_revision_id IS NOT NULL) EXECUTE FUNCTION license_guard_history();
CREATE FUNCTION validate_license_package() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS (SELECT FROM order_items i WHERE i.id=NEW.order_item_id AND i.license_revision_id IS NOT NULL) AND NOT EXISTS (
  SELECT FROM order_items i JOIN orders o ON o.id=i.order_id AND o.tenant_id=NEW.tenant_id
    JOIN license_plan_revisions r ON r.tenant_id=NEW.tenant_id AND r.id=i.license_revision_id
  WHERE i.id=NEW.order_item_id AND i.tenant_id=NEW.tenant_id AND i.license_revision_id=NEW.revision_id
    AND i.unit_price=(r.terms#>>'{price,amount}')::numeric AND o.currency=r.terms#>>'{price,currency}'
    AND i.total_price=i.unit_price*NEW.units AND i.unit_price>0) THEN
    RAISE EXCEPTION 'License package mismatch' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER check_package_price BEFORE INSERT ON license_lines FOR EACH ROW EXECUTE FUNCTION validate_license_package();
