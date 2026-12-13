-- The destination and root signing material are operator configuration, never database payloads.
CREATE TABLE license_hooks (
 id uuid PRIMARY KEY, tenant_id integer NOT NULL REFERENCES tenants(id), seller_id integer NOT NULL REFERENCES users(id),
 product_id integer NOT NULL REFERENCES products(id), digital_product_id integer NOT NULL REFERENCES digital_products(id),
 destination text NOT NULL CHECK(destination ~ '^[a-f0-9]{64}$'),
 topics text[] NOT NULL CHECK(cardinality(topics) BETWEEN 1 AND 6 AND topics <@ ARRAY['ISSUE','ACTIVATE','DEACTIVATE','SUSPEND','REINSTATE','REVOKE']),
 state text NOT NULL DEFAULT 'PENDING' CHECK(state IN ('PENDING','ACTIVE','DISABLED')),
 key_version integer NOT NULL DEFAULT 1 CHECK(key_version>0), created_at timestamptz(3) NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,id)
);
CREATE UNIQUE INDEX license_hooks_current ON license_hooks(tenant_id,product_id,seller_id) WHERE state <> 'DISABLED';
CREATE TABLE license_hook_deliveries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id integer NOT NULL, hook_id uuid NOT NULL,
 change_id bigint REFERENCES license_changes(id), topic text NOT NULL, created_at timestamptz(3) NOT NULL DEFAULT clock_timestamp(),
 state text NOT NULL DEFAULT 'QUEUED' CHECK(state IN ('QUEUED','SENDING','SENT','DEAD','CANCELLED')),
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5), replays integer NOT NULL DEFAULT 0 CHECK(replays BETWEEN 0 AND 3),
 due_at timestamptz(3) NOT NULL DEFAULT now(), lease uuid, last_status integer,
 FOREIGN KEY(tenant_id,hook_id) REFERENCES license_hooks(tenant_id,id), UNIQUE(hook_id,change_id),
 CHECK((topic='VERIFY')=(change_id IS NULL)), CHECK((state='SENDING')=(lease IS NOT NULL))
);
CREATE INDEX license_hook_due ON license_hook_deliveries(tenant_id,due_at,id) WHERE state IN ('QUEUED','SENDING');
CREATE INDEX license_hook_history ON license_hook_deliveries(tenant_id,hook_id,created_at DESC,id);
ALTER TABLE license_hooks ENABLE ROW LEVEL SECURITY;
ALTER TABLE license_hooks FORCE ROW LEVEL SECURITY;
CREATE POLICY license_tenant ON license_hooks USING (tenant_id=nullif(current_setting('app.tenant_id',true),'')::integer);
ALTER TABLE license_hook_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE license_hook_deliveries FORCE ROW LEVEL SECURITY;
CREATE POLICY license_tenant ON license_hook_deliveries USING (tenant_id=nullif(current_setting('app.tenant_id',true),'')::integer);
GRANT SELECT,INSERT,UPDATE ON license_hooks,license_hook_deliveries TO wmpc_runtime;

-- Transactional outbox. No customer contact fields or copies of arbitrary change metadata.
CREATE FUNCTION enqueue_license_webhook() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO license_hook_deliveries(tenant_id,hook_id,change_id,topic)
 SELECT NEW.tenant_id,h.id,NEW.id,NEW.kind FROM license_keys k
 JOIN digital_products d ON d.tenant_id=k.tenant_id AND d.id=k.digital_product_id
 JOIN license_hooks h ON h.tenant_id=k.tenant_id AND h.seller_id=k.seller_id
   AND h.digital_product_id=d.id AND h.product_id=d.product_id AND h.state='ACTIVE'
 WHERE k.id=NEW.license_id AND k.tenant_id=NEW.tenant_id AND k.base_line_id IS NOT NULL
   AND NEW.kind=ANY(h.topics) ON CONFLICT (hook_id,change_id) DO NOTHING;
 RETURN NEW;
END $$;
CREATE TRIGGER license_hook_outbox AFTER INSERT ON license_changes FOR EACH ROW EXECUTE FUNCTION enqueue_license_webhook();
