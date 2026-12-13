-- Negotiation only: never substitute this amount for a public catalog price.
CREATE TABLE license_agreements (
 id serial PRIMARY KEY, public_id uuid NOT NULL UNIQUE,
 tenant_id integer NOT NULL, org_id integer NOT NULL REFERENCES organizations(id),
 owner_member_id integer NOT NULL, owner_id integer NOT NULL REFERENCES users(id),
 seller_id integer NOT NULL REFERENCES users(id), digital_product_id integer NOT NULL,
 product_id integer NOT NULL REFERENCES products(id), revision_id integer NOT NULL,
 amount numeric(12,2) NOT NULL CHECK(amount>0), seats integer NOT NULL CHECK(seats BETWEEN 1 AND 100),
 currency text NOT NULL CHECK(currency='NGN'), digest text NOT NULL CHECK(digest ~ '^[0-9a-f]{64}$'),
 offered_at timestamptz(3) NOT NULL, expires_at timestamptz(3) NOT NULL,
 decision text CHECK(decision IN ('ACCEPTED','DECLINED','WITHDRAWN')), decided_at timestamptz(3),
 CHECK(owner_id<>seller_id AND expires_at>offered_at AND expires_at<=offered_at+interval '30 days'),
 CHECK((decision IS NULL)=(decided_at IS NULL) AND (decided_at IS NULL OR (decided_at>=offered_at AND decided_at<expires_at))),
 FOREIGN KEY(tenant_id,revision_id,digital_product_id,seller_id) REFERENCES license_plan_revisions(tenant_id,id,digital_product_id,seller_id)
);
CREATE INDEX agreement_seller ON license_agreements(tenant_id,seller_id,product_id,id);
CREATE INDEX agreement_owner ON license_agreements(tenant_id,owner_id,org_id,id);
ALTER TABLE license_agreements ENABLE ROW LEVEL SECURITY;
ALTER TABLE license_agreements FORCE ROW LEVEL SECURITY;
CREATE POLICY license_tenant ON license_agreements USING (tenant_id=nullif(current_setting('app.tenant_id',true),'')::integer);
CREATE FUNCTION guard_license_agreement() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Preserve agreement history' USING ERRCODE='23514'; END IF;
 IF TG_OP='UPDATE' THEN
   IF OLD.decision IS NOT NULL OR NEW.decision IS NULL OR clock_timestamp()>=OLD.expires_at OR
    (to_jsonb(NEW)-'decision'-'decided_at') IS DISTINCT FROM (to_jsonb(OLD)-'decision'-'decided_at') THEN
     RAISE EXCEPTION 'Invalid agreement change' USING ERRCODE='23514';
   END IF;
 ELSIF NEW.decision IS NOT NULL OR NEW.expires_at<=clock_timestamp() THEN
   RAISE EXCEPTION 'Invalid agreement offer' USING ERRCODE='23514';
 END IF;
 IF NOT EXISTS(SELECT FROM organizations o JOIN organization_members m ON m.org_id=o.id AND m.tenant_id=o.tenant_id
   JOIN users u ON u.id=m.user_id AND u.tenant_id=m.tenant_id WHERE o.tenant_id=NEW.tenant_id AND o.id=NEW.org_id AND o.status='ACTIVE'
   AND m.id=NEW.owner_member_id AND m.role='OWNER' AND u.id=NEW.owner_id AND u.email_verified AND u.account_status='ACTIVE')
 THEN RAISE EXCEPTION 'Invalid agreement owner' USING ERRCODE='23514'; END IF;
 IF (TG_OP='INSERT' OR NEW.decision='ACCEPTED') AND NOT EXISTS (
   SELECT FROM license_plan_revisions r JOIN digital_products d ON d.tenant_id=r.tenant_id AND d.id=r.digital_product_id
   JOIN products p ON p.id=d.product_id AND p.tenant_id=d.tenant_id AND p.vendor_id=r.seller_id
   WHERE r.tenant_id=NEW.tenant_id AND r.id=NEW.revision_id AND r.terms->>'type'='ENTERPRISE' AND p.id=NEW.product_id
   AND r.published_at<=clock_timestamp() AND r.retired_at IS NULL AND d.managed_licensing AND p.status='ACTIVE' AND p.currency=NEW.currency)
 THEN RAISE EXCEPTION 'Invalid enterprise plan' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER preserve_agreement BEFORE INSERT OR UPDATE OR DELETE ON license_agreements FOR EACH ROW EXECUTE FUNCTION guard_license_agreement();
