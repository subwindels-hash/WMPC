-- Additive phase: legacy products remain outside managed issuance.
ALTER TABLE orders ADD COLUMN managed_units integer NOT NULL DEFAULT 0 CHECK (managed_units BETWEEN 0 AND 50);
ALTER TABLE digital_products ADD COLUMN managed_licensing boolean NOT NULL DEFAULT false;

CREATE TABLE license_plan_revisions (
  id serial PRIMARY KEY,
  tenant_id integer NOT NULL REFERENCES tenants(id),
  digital_product_id integer NOT NULL REFERENCES digital_products(id),
  seller_id integer NOT NULL REFERENCES users(id),
  plan_id uuid NOT NULL,
  revision integer NOT NULL CHECK (revision > 0),
  terms jsonb NOT NULL CHECK (jsonb_typeof(terms) = 'object'),
  published_at timestamptz(3) NOT NULL DEFAULT now(),
  retired_at timestamptz(3),
  UNIQUE (tenant_id, plan_id, revision),
  UNIQUE (tenant_id, id, digital_product_id, seller_id)
);
CREATE UNIQUE INDEX published_license_plan ON license_plan_revisions(tenant_id, plan_id) WHERE retired_at IS NULL;
CREATE INDEX license_plan_catalog ON license_plan_revisions(tenant_id, digital_product_id, retired_at);

CREATE TABLE license_lines (
  id serial PRIMARY KEY,
  tenant_id integer NOT NULL REFERENCES tenants(id),
  order_id integer NOT NULL REFERENCES orders(id),
  order_item_id integer NOT NULL REFERENCES order_items(id),
  digital_product_id integer NOT NULL,
  seller_id integer NOT NULL,
  customer_id integer NOT NULL REFERENCES users(id),
  revision_id integer NOT NULL,
  units integer NOT NULL CHECK (units BETWEEN 1 AND 50),
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, order_item_id),
  CONSTRAINT license_line_owner UNIQUE (tenant_id,id,digital_product_id,seller_id,customer_id),
  FOREIGN KEY (tenant_id,revision_id,digital_product_id,seller_id)
    REFERENCES license_plan_revisions(tenant_id,id,digital_product_id,seller_id)
);
CREATE INDEX license_line_order ON license_lines(tenant_id,order_id);

ALTER TABLE license_keys
  ALTER COLUMN key DROP NOT NULL,
  ADD COLUMN public_id uuid UNIQUE,
  ADD COLUMN base_line_id integer,
  ADD COLUMN unit_ordinal integer,
  ADD COLUMN seller_id integer,
  ADD COLUMN purchased_at timestamptz(3),
  ADD COLUMN activation_cap integer CHECK (activation_cap > 0),
  ADD COLUMN key_digest text UNIQUE,
  ADD COLUMN key_envelope text,
  ADD COLUMN key_suffix text,
  ADD COLUMN key_version integer,
  ADD UNIQUE (tenant_id,base_line_id,unit_ordinal),
  ADD UNIQUE (tenant_id,id),
  ADD FOREIGN KEY (tenant_id,base_line_id,digital_product_id,seller_id,assigned_to_user_id)
    REFERENCES license_lines(tenant_id,id,digital_product_id,seller_id,customer_id),
  ADD CONSTRAINT license_storage CHECK (
    (base_line_id IS NULL AND key IS NOT NULL AND public_id IS NULL AND key_digest IS NULL AND key_envelope IS NULL)
    OR (base_line_id IS NOT NULL AND key IS NULL AND public_id IS NOT NULL AND tenant_id IS NOT NULL
        AND assigned_to_user_id IS NOT NULL AND seller_id IS NOT NULL AND purchased_at IS NOT NULL
        AND unit_ordinal IS NOT NULL AND unit_ordinal > 0 AND status <> 'AVAILABLE'
        AND key_version IS NOT NULL AND key_version > 0 AND key_digest IS NOT NULL
        AND key_envelope IS NOT NULL AND key_suffix IS NOT NULL));
CREATE INDEX license_seller_history ON license_keys(tenant_id,seller_id,created_at,id);
CREATE INDEX license_customer_history ON license_keys(tenant_id,assigned_to_user_id,created_at,id);

CREATE TABLE license_rights (
  id bigserial PRIMARY KEY,
  tenant_id integer NOT NULL,
  license_id integer NOT NULL,
  kind text NOT NULL CHECK (kind IN ('USE','SUPPORT','UPDATE')),
  mode text NOT NULL,
  starts_at timestamptz(3), ends_at timestamptz(3),
  UNIQUE (tenant_id,license_id,kind),
  FOREIGN KEY (tenant_id,license_id) REFERENCES license_keys(tenant_id,id),
  CHECK ((mode='NONE' AND kind<>'USE' AND starts_at IS NULL AND ends_at IS NULL)
      OR (mode='PERPETUAL' AND starts_at IS NOT NULL AND ends_at IS NULL)
      OR (mode='FINITE' AND starts_at IS NOT NULL AND ends_at IS NOT NULL AND ends_at>starts_at))
);
CREATE INDEX license_deadlines ON license_rights(tenant_id,kind,ends_at,id);
CREATE TABLE license_changes (
  id bigserial PRIMARY KEY,
  tenant_id integer NOT NULL,
  license_id integer NOT NULL,
  sequence integer NOT NULL CHECK (sequence > 0),
  kind text NOT NULL,
  source_fact_id text NOT NULL,
  payment_transaction_id integer REFERENCES payment_transactions(id),
  wallet_ledger_id integer REFERENCES wallet_ledger(id),
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (tenant_id,license_id,sequence),
  UNIQUE (tenant_id,license_id,source_fact_id,kind),
  FOREIGN KEY (tenant_id,license_id) REFERENCES license_keys(tenant_id,id),
  CHECK ((sequence=1) = (kind='ISSUE')),
  CHECK (kind<>'ISSUE' OR num_nonnulls(payment_transaction_id,wallet_ledger_id)=1)
);
CREATE INDEX license_change_history ON license_changes(tenant_id,kind,created_at,id);

-- No null context or platform bypass for the managed records.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['license_plan_revisions','license_lines','license_rights','license_changes'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',t);
    EXECUTE format('CREATE POLICY license_tenant ON %I USING (tenant_id = nullif(current_setting(''app.tenant_id'',true),'''')::integer)',t);
  END LOOP;
END $$;
CREATE POLICY managed_key_scope ON license_keys AS RESTRICTIVE
  USING (base_line_id IS NULL OR tenant_id=nullif(current_setting('app.tenant_id',true),'')::integer);
ALTER TABLE license_keys FORCE ROW LEVEL SECURITY;

CREATE FUNCTION license_guard_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME='license_plan_revisions' AND TG_OP='UPDATE' AND OLD.retired_at IS NULL
    AND NEW.retired_at IS NOT NULL AND (to_jsonb(NEW)-'retired_at')=(to_jsonb(OLD)-'retired_at') THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'Immutable licensing history' USING ERRCODE='23514';
END $$;
CREATE TRIGGER immutable_revision BEFORE UPDATE OR DELETE ON license_plan_revisions FOR EACH ROW EXECUTE FUNCTION license_guard_history();
CREATE TRIGGER immutable_line BEFORE UPDATE OR DELETE ON license_lines FOR EACH ROW EXECUTE FUNCTION license_guard_history();
CREATE TRIGGER immutable_change BEFORE UPDATE OR DELETE ON license_changes FOR EACH ROW EXECUTE FUNCTION license_guard_history();

CREATE FUNCTION license_validate_parent() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM digital_products d JOIN products p ON p.id=d.product_id
      JOIN users u ON u.id=p.vendor_id WHERE d.id=NEW.digital_product_id AND p.vendor_id=NEW.seller_id
      AND d.tenant_id=NEW.tenant_id AND p.tenant_id=NEW.tenant_id AND u.tenant_id=NEW.tenant_id) THEN
    RAISE EXCEPTION 'Invalid licensing seller' USING ERRCODE='23514';
  END IF;
  IF TG_TABLE_NAME='license_lines' THEN
    IF NOT EXISTS (SELECT FROM order_items i JOIN orders o ON o.id=i.order_id
        JOIN users u ON u.id=o.customer_id JOIN digital_products d ON d.product_id=i.product_id
        WHERE o.id=NEW.order_id AND i.id=NEW.order_item_id AND i.quantity=NEW.units AND o.status='PENDING'
        AND o.customer_id=NEW.customer_id AND o.vendor_id=NEW.seller_id AND d.id=NEW.digital_product_id
        AND u.tenant_id=NEW.tenant_id AND i.tenant_id=NEW.tenant_id AND o.tenant_id=NEW.tenant_id) THEN
      RAISE EXCEPTION 'Invalid licensing purchase' USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER check_plan_owner BEFORE INSERT ON license_plan_revisions FOR EACH ROW EXECUTE FUNCTION license_validate_parent();
CREATE TRIGGER check_line_owner BEFORE INSERT ON license_lines FOR EACH ROW EXECUTE FUNCTION license_validate_parent();

CREATE FUNCTION license_complete_unit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM license_lines WHERE tenant_id=NEW.tenant_id AND id=NEW.base_line_id AND units>=NEW.unit_ordinal)
    OR (SELECT count(*) FROM license_rights WHERE tenant_id=NEW.tenant_id AND license_id=NEW.id)<>3
    OR NOT EXISTS (SELECT FROM license_changes WHERE tenant_id=NEW.tenant_id AND license_id=NEW.id AND sequence=1) THEN
    RAISE EXCEPTION 'Incomplete managed license' USING ERRCODE='23514';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER complete_license AFTER INSERT OR UPDATE ON license_keys DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW WHEN (NEW.base_line_id IS NOT NULL) EXECUTE FUNCTION license_complete_unit();
CREATE TRIGGER preserve_rights BEFORE DELETE OR UPDATE OF tenant_id,license_id,kind ON license_rights FOR EACH ROW EXECUTE FUNCTION license_guard_history();
