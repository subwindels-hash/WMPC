CREATE TABLE product_guide_revisions (
  id serial PRIMARY KEY,
  tenant_id integer NOT NULL REFERENCES tenants(id),
  digital_product_id integer NOT NULL REFERENCES digital_products(id),
  seller_id integer NOT NULL REFERENCES users(id),
  guide_id uuid NOT NULL,
  revision integer NOT NULL CHECK (revision > 0),
  locale text NOT NULL CHECK (length(locale) BETWEEN 2 AND 35),
  audience text NOT NULL CHECK (audience IN ('PUBLIC','BUYER')),
  from_version text CHECK (from_version ~ '^[0-9]{1,9}([.][0-9]{1,9}){2}$'),
  before_version text CHECK (before_version ~ '^[0-9]{1,9}([.][0-9]{1,9}){2}$'),
  content jsonb NOT NULL CHECK (jsonb_typeof(content)='object'),
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  published_at timestamptz(3), retired_at timestamptz(3),
  CHECK (retired_at >= published_at),
  CONSTRAINT product_guide_revision UNIQUE (tenant_id,guide_id,revision)
);
CREATE INDEX product_guide_list ON product_guide_revisions(tenant_id,digital_product_id,seller_id,id);
CREATE UNIQUE INDEX product_guide_current ON product_guide_revisions(tenant_id,guide_id)
  WHERE published_at IS NOT NULL AND retired_at IS NULL;
CREATE UNIQUE INDEX product_guide_draft ON product_guide_revisions(tenant_id,guide_id)
  WHERE published_at IS NULL AND retired_at IS NULL;
ALTER TABLE product_guide_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_guide_revisions FORCE ROW LEVEL SECURITY;
CREATE POLICY license_tenant ON product_guide_revisions USING (tenant_id=nullif(current_setting('app.tenant_id',true),'')::integer);
CREATE TRIGGER guide_owner BEFORE INSERT ON product_guide_revisions FOR EACH ROW EXECUTE FUNCTION license_validate_parent();
CREATE FUNCTION preserve_product_guide() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='UPDATE' AND OLD.retired_at IS NULL THEN
    IF OLD.published_at IS NULL AND NEW.published_at IS NOT NULL AND
       (to_jsonb(OLD)-'published_at')=(to_jsonb(NEW)-'published_at') THEN RETURN NEW; END IF;
    IF NEW.retired_at IS NOT NULL AND (to_jsonb(OLD)-'retired_at')=(to_jsonb(NEW)-'retired_at') THEN RETURN NEW; END IF;
  END IF;
  RAISE EXCEPTION 'Immutable guide revision' USING ERRCODE='23514';
END $$;
CREATE TRIGGER preserve_guide BEFORE UPDATE OR DELETE ON product_guide_revisions FOR EACH ROW EXECUTE FUNCTION preserve_product_guide();
