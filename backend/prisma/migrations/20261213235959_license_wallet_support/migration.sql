-- No enrollment/backfill. Each notified period retains the exact consent and its outcome.
CREATE TABLE license_support_cycles (
 id uuid PRIMARY KEY, mandate_id uuid NOT NULL, cycle integer NOT NULL CHECK(cycle>0),
 tenant_id integer NOT NULL, license_id integer NOT NULL, owner_id integer NOT NULL REFERENCES users(id),
 consent jsonb NOT NULL CHECK(jsonb_typeof(consent)='object'),
 accepted_at timestamptz(3) NOT NULL, notified_at timestamptz(3) NOT NULL,
 coverage_end timestamptz(3) NOT NULL, due_at timestamptz(3) NOT NULL,
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 3),
 state text NOT NULL DEFAULT 'SCHEDULED' CHECK(state IN ('SCHEDULED','RETRY','PAID','CANCELLED','REVIEW','EXPIRED','UNFUNDED')),
 paid_order_id integer UNIQUE REFERENCES orders(id),
 FOREIGN KEY(tenant_id,license_id) REFERENCES license_keys(tenant_id,id),
 UNIQUE(tenant_id,mandate_id,cycle), CHECK((state='PAID')=(paid_order_id IS NOT NULL)),
 CHECK(accepted_at<=notified_at AND notified_at+interval '168 hours'<=due_at AND due_at<coverage_end)
);
ALTER TABLE license_support_cycles ENABLE ROW LEVEL SECURITY;
ALTER TABLE license_support_cycles FORCE ROW LEVEL SECURITY;
CREATE POLICY license_tenant ON license_support_cycles USING (tenant_id=nullif(current_setting('app.tenant_id',true),'')::integer);
GRANT SELECT,INSERT,UPDATE ON license_support_cycles TO wmpc_runtime;
CREATE UNIQUE INDEX license_support_current ON license_support_cycles(tenant_id,license_id) WHERE state IN ('SCHEDULED','RETRY');
CREATE INDEX license_support_due ON license_support_cycles(tenant_id,due_at,id) WHERE state IN ('SCHEDULED','RETRY');
CREATE INDEX license_support_history ON license_support_cycles(tenant_id,license_id,notified_at DESC);
CREATE UNIQUE INDEX license_support_paid_period ON license_support_cycles(tenant_id,license_id,coverage_end) WHERE state='PAID';
CREATE FUNCTION preserve_support_cycle() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' OR OLD.state NOT IN ('SCHEDULED','RETRY') OR
    (to_jsonb(OLD)-ARRAY['due_at','state','attempts','paid_order_id']) IS DISTINCT FROM
    (to_jsonb(NEW)-ARRAY['due_at','state','attempts','paid_order_id']) OR
    NEW.attempts<OLD.attempts OR NEW.due_at<OLD.due_at THEN
   RAISE EXCEPTION 'Immutable support mandate' USING ERRCODE='23514';
 END IF;
 IF NEW.state='PAID' AND NOT EXISTS (
    SELECT FROM license_changes c JOIN orders o ON o.id=c.change_order_id AND o.tenant_id=c.tenant_id
    WHERE c.tenant_id=NEW.tenant_id AND c.license_id=NEW.license_id AND c.kind='RENEW_SUPPORT'
      AND c.source_fact_id='amend:'||NEW.id::text AND c.change_order_id=NEW.paid_order_id
      AND o.customer_id=NEW.owner_id AND o.paid_at>=NEW.due_at AND o.paid_at<NEW.coverage_end
      AND c.purchase->>'total'=NEW.consent->>'total' AND c.purchase->>'currency'=NEW.consent->>'currency'
      AND c.purchase->>'termsDigest'=NEW.consent->>'termsDigest'
      AND c.purchase->>'mandateId'=NEW.mandate_id::text AND c.purchase->>'cycle'=NEW.cycle::text
 ) THEN RAISE EXCEPTION 'Missing support settlement' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER support_cycle_guard BEFORE UPDATE OR DELETE ON license_support_cycles FOR EACH ROW EXECUTE FUNCTION preserve_support_cycle();
