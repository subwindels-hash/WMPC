-- A human disposition, never a licensing or payment fact. No target identifiers.
CREATE TABLE license_activity_reviews (
 id uuid PRIMARY KEY, tenant_id integer NOT NULL, license_id integer NOT NULL,
 sequence integer NOT NULL CHECK(sequence>0), actor_id integer NOT NULL REFERENCES users(id),
 action text NOT NULL CHECK(action IN ('DISMISS','ESCALATE','APPEAL','UPHOLD','OVERTURN','RESOLVE')),
 reason text NOT NULL CHECK(reason IN ('MIGRATION','REINSTALL','TRANSFER_SUPPORT','OTHER','UNEXPLAINED','EXPECTED_USE','INSUFFICIENT_EVIDENCE','REVIEWED')),
 snapshot jsonb NOT NULL CHECK(jsonb_typeof(snapshot)='object' AND snapshot->>'version'='1'),
 observed_at timestamptz(3) NOT NULL, created_at timestamptz(3) NOT NULL CHECK(created_at>=observed_at),
 FOREIGN KEY(tenant_id,license_id) REFERENCES license_keys(tenant_id,id), UNIQUE(tenant_id,license_id,sequence)
);
ALTER TABLE license_activity_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE license_activity_reviews FORCE ROW LEVEL SECURITY;
CREATE POLICY license_tenant ON license_activity_reviews USING(tenant_id=nullif(current_setting('app.tenant_id',true),'')::int);
GRANT SELECT,INSERT ON license_activity_reviews TO wmpc_runtime;
CREATE TRIGGER immutable_activity_review BEFORE UPDATE OR DELETE ON license_activity_reviews FOR EACH ROW EXECUTE FUNCTION license_guard_history();
CREATE FUNCTION guard_license_activity_review() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE payer integer; seller integer; prev license_activity_reviews%ROWTYPE;
BEGIN
 SELECT l.customer_id,l.seller_id INTO payer,seller FROM license_keys k JOIN license_lines l ON l.tenant_id=k.tenant_id AND l.id=k.base_line_id
 WHERE k.id=NEW.license_id AND k.tenant_id=NEW.tenant_id AND l.agreement_id IS NULL AND l.units=1 FOR UPDATE OF k;
 SELECT * INTO prev FROM license_activity_reviews WHERE tenant_id=NEW.tenant_id AND license_id=NEW.license_id ORDER BY sequence DESC LIMIT 1;
 IF payer IS NULL OR NEW.actor_id=seller OR (NEW.actor_id=payer)<>(NEW.action='APPEAL') OR NEW.sequence<>coalesce(prev.sequence,0)+1 OR NEW.created_at<prev.created_at THEN
   RAISE EXCEPTION 'Invalid activity review scope' USING ERRCODE='23514';
 END IF;
 IF NEW.action IN ('DISMISS','ESCALATE') AND (prev.id IS NULL OR (prev.action IN ('DISMISS','UPHOLD','OVERTURN','RESOLVE') AND NEW.observed_at>prev.observed_at)) THEN RETURN NEW; END IF;
 IF NEW.snapshot=prev.snapshot AND NEW.observed_at=prev.observed_at THEN
   IF prev.action='ESCALATE' AND NEW.action IN ('APPEAL','RESOLVE') THEN RETURN NEW; END IF;
   IF prev.action='APPEAL' AND NEW.action IN ('UPHOLD','OVERTURN') AND NOT EXISTS(
     SELECT FROM license_activity_reviews WHERE tenant_id=NEW.tenant_id AND license_id=NEW.license_id AND sequence=NEW.sequence-2 AND actor_id=NEW.actor_id
   ) THEN RETURN NEW; END IF;
 END IF;
 RAISE EXCEPTION 'Invalid activity review transition' USING ERRCODE='23514';
END $$;
CREATE TRIGGER activity_review_scope BEFORE INSERT ON license_activity_reviews FOR EACH ROW EXECUTE FUNCTION guard_license_activity_review();
CREATE INDEX license_activity_review_window ON license_activations(tenant_id,license_id,ownership_epoch,closed_at) WHERE environment='PRODUCTION' AND opened_at IS NOT NULL;
