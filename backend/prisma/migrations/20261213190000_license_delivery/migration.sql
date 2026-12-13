CREATE TABLE product_download_records (
  id uuid PRIMARY KEY,
  tenant_id integer NOT NULL,
  license_id integer NOT NULL,
  digital_product_id integer NOT NULL,
  seller_id integer NOT NULL,
  version_id uuid NOT NULL,
  customer_id integer NOT NULL REFERENCES users(id),
  activation_id uuid REFERENCES license_activations(id),
  grant_digest text NOT NULL UNIQUE CHECK (grant_digest ~ '^[a-f0-9]{64}$'),
  created_at timestamptz(3) NOT NULL,
  expires_at timestamptz(3) NOT NULL,
  consumed_at timestamptz(3),
  CHECK (expires_at > created_at AND expires_at <= created_at + interval '60 seconds'),
  CHECK (consumed_at IS NULL OR (consumed_at >= created_at AND consumed_at < expires_at)),
  FOREIGN KEY (tenant_id,license_id) REFERENCES license_keys(tenant_id,id),
  FOREIGN KEY (tenant_id,digital_product_id,seller_id,version_id)
    REFERENCES product_versions(tenant_id,digital_product_id,seller_id,id)
);
CREATE INDEX license_download_history ON product_download_records(tenant_id,license_id,created_at,id);
CREATE INDEX license_download_usage ON product_download_records(tenant_id,license_id) WHERE consumed_at IS NOT NULL;
ALTER TABLE product_download_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_download_records FORCE ROW LEVEL SECURITY;
CREATE POLICY license_tenant ON product_download_records USING (tenant_id=nullif(current_setting('app.tenant_id',true),'')::integer);
CREATE FUNCTION license_delivery_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    IF NEW.consumed_at IS NOT NULL OR NOT EXISTS (SELECT FROM license_keys k
        WHERE k.id=NEW.license_id AND k.tenant_id=NEW.tenant_id AND k.base_line_id IS NOT NULL
          AND k.assigned_to_user_id=NEW.customer_id AND k.seller_id=NEW.seller_id AND k.digital_product_id=NEW.digital_product_id)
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
CREATE TRIGGER preserve_delivery BEFORE INSERT OR UPDATE OR DELETE ON product_download_records
  FOR EACH ROW EXECUTE FUNCTION license_delivery_guard();
