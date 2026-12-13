-- Advisory evidence only. Never used by license_current_plan or payment/activation decisions.
CREATE TABLE license_compliance_events (
 id uuid PRIMARY KEY, tenant_id integer NOT NULL, license_id integer NOT NULL,
 sequence integer NOT NULL CHECK(sequence>0), revision_id integer NOT NULL REFERENCES license_plan_revisions(id),
 actor_id integer NOT NULL REFERENCES users(id), action text NOT NULL CHECK(action IN
 ('DECLARE','FINDING','CLEAR','EXCEPTION','APPEAL','UPHOLD','OVERTURN')),
 evidence jsonb NOT NULL CHECK(jsonb_typeof(evidence)='object'),
 created_at timestamptz(3) NOT NULL, expires_at timestamptz(3),
 FOREIGN KEY(tenant_id,license_id) REFERENCES license_keys(tenant_id,id),
 UNIQUE(tenant_id,license_id,sequence),
 CHECK((action='EXCEPTION')=(expires_at IS NOT NULL)),
 CHECK(expires_at>created_at AND expires_at<=created_at+interval '720 hours')
);
ALTER TABLE license_compliance_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE license_compliance_events FORCE ROW LEVEL SECURITY;
CREATE POLICY license_tenant ON license_compliance_events USING(tenant_id=nullif(current_setting('app.tenant_id',true),'')::int);
GRANT SELECT,INSERT ON license_compliance_events TO wmpc_runtime;
CREATE TRIGGER immutable_compliance BEFORE UPDATE OR DELETE ON license_compliance_events FOR EACH ROW EXECUTE FUNCTION license_guard_history();
CREATE FUNCTION validate_license_compliance() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE payer integer; seller integer; previous license_compliance_events%ROWTYPE;
BEGIN
 SELECT l.customer_id,l.seller_id INTO payer,seller FROM license_keys k JOIN license_lines l ON k.tenant_id=l.tenant_id AND k.base_line_id=l.id
 WHERE k.tenant_id=NEW.tenant_id AND k.id=NEW.license_id AND l.revision_id=NEW.revision_id AND l.agreement_id IS NULL FOR UPDATE OF k;
 SELECT * INTO previous FROM license_compliance_events WHERE tenant_id=NEW.tenant_id AND license_id=NEW.license_id ORDER BY sequence DESC LIMIT 1;
 IF payer IS NULL OR NEW.actor_id=seller OR (NEW.actor_id=payer)<>(NEW.action IN ('DECLARE','APPEAL')) OR
    NEW.sequence<>coalesce(previous.sequence,0)+1 OR NEW.created_at<previous.created_at THEN
   RAISE EXCEPTION 'Invalid compliance scope' USING ERRCODE='23514';
 END IF;
 IF NEW.action='DECLARE' AND previous.action IS DISTINCT FROM 'APPEAL' THEN RETURN NEW; END IF;
 IF previous.action='DECLARE' AND NEW.action IN ('CLEAR','FINDING','EXCEPTION') THEN RETURN NEW; END IF;
 IF previous.action='FINDING' AND NEW.action='APPEAL' THEN RETURN NEW; END IF;
 IF previous.action='APPEAL' AND NEW.action IN ('UPHOLD','OVERTURN') AND NOT EXISTS (
   SELECT FROM license_compliance_events WHERE tenant_id=NEW.tenant_id AND license_id=NEW.license_id AND sequence=NEW.sequence-2 AND actor_id=NEW.actor_id
 ) THEN RETURN NEW; END IF;
 RAISE EXCEPTION 'Invalid compliance transition' USING ERRCODE='23514';
END $$;
CREATE TRIGGER compliance_scope BEFORE INSERT ON license_compliance_events FOR EACH ROW EXECUTE FUNCTION validate_license_compliance();
