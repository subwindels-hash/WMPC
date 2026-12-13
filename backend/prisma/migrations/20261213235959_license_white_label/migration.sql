-- Presentation only. No relation to entitlement calculations or checkout.
CREATE TABLE license_brand_revisions (
 id serial PRIMARY KEY, tenant_id integer NOT NULL REFERENCES tenants(id),
 seller_id integer NOT NULL REFERENCES users(id), product_id integer NOT NULL REFERENCES products(id),
 revision integer NOT NULL CHECK(revision>0), content jsonb NOT NULL CHECK(jsonb_typeof(content)='object'),
 state text NOT NULL DEFAULT 'PENDING' CHECK(state IN ('PENDING','APPROVED','REJECTED','LIVE','ARCHIVED')),
 reviewer_id integer REFERENCES users(id), created_at timestamptz(3) NOT NULL DEFAULT now(),
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 CHECK((state='PENDING')=(reviewer_id IS NULL) AND reviewer_id IS DISTINCT FROM seller_id),
 UNIQUE(tenant_id,seller_id,product_id,revision)
);
CREATE UNIQUE INDEX license_brand_live ON license_brand_revisions(tenant_id,seller_id,product_id) WHERE state='LIVE';
CREATE INDEX license_brand_review ON license_brand_revisions(tenant_id,state,id);
ALTER TABLE license_brand_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE license_brand_revisions FORCE ROW LEVEL SECURITY;
CREATE POLICY license_tenant ON license_brand_revisions USING (tenant_id=nullif(current_setting('app.tenant_id',true),'')::int);
GRANT SELECT,INSERT,UPDATE ON license_brand_revisions TO wmpc_runtime;
GRANT USAGE,SELECT ON SEQUENCE license_brand_revisions_id_seq TO wmpc_runtime;
CREATE FUNCTION guard_license_brand() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' THEN
   IF NEW.state='PENDING' AND NEW.version=1 THEN RETURN NEW; END IF;
 ELSIF TG_OP='UPDATE' AND NEW.version=OLD.version+1 AND
   (to_jsonb(OLD)-ARRAY['state','reviewer_id','version'])=(to_jsonb(NEW)-ARRAY['state','reviewer_id','version']) THEN
   IF OLD.state='PENDING' AND NEW.state IN ('APPROVED','REJECTED') THEN RETURN NEW; END IF;
   IF OLD.reviewer_id=NEW.reviewer_id AND ((OLD.state IN ('APPROVED','ARCHIVED') AND NEW.state='LIVE') OR
      (OLD.state='LIVE' AND NEW.state='ARCHIVED')) THEN RETURN NEW; END IF;
 END IF;
 RAISE EXCEPTION 'Invalid branding revision transition' USING ERRCODE='23514';
END $$;
CREATE TRIGGER brand_guard BEFORE INSERT OR UPDATE OR DELETE ON license_brand_revisions FOR EACH ROW EXECUTE FUNCTION guard_license_brand();
