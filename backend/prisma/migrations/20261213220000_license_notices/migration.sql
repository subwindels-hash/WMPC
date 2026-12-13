CREATE TABLE license_notices (
 id bigserial PRIMARY KEY, tenant_id integer NOT NULL REFERENCES tenants(id), license_id integer,
 version_id uuid REFERENCES product_versions(id), audience text NOT NULL CHECK(audience IN ('BUYER','SELLER','FANOUT')),
 kind text NOT NULL, event_key text NOT NULL, right_kind text, deadline timestamptz(3),
 due_at timestamptz(3) NOT NULL DEFAULT now(), after_id integer NOT NULL DEFAULT 0,
 attempts integer NOT NULL DEFAULT 0, lease uuid, lease_until timestamptz(3), inbox_done boolean NOT NULL DEFAULT false,
 outcome text, UNIQUE(tenant_id,event_key,audience),
 FOREIGN KEY(tenant_id,license_id) REFERENCES license_keys(tenant_id,id),
 CHECK ((audience='FANOUT')=(license_id IS NULL) AND (audience<>'FANOUT' OR version_id IS NOT NULL))
);
CREATE INDEX license_notices_due ON license_notices(tenant_id,due_at,id) WHERE outcome IS NULL;
CREATE INDEX managed_release_audience ON license_keys(tenant_id,digital_product_id,id) WHERE base_line_id IS NOT NULL;
ALTER TABLE license_notices ENABLE ROW LEVEL SECURITY;
ALTER TABLE license_notices FORCE ROW LEVEL SECURITY;
CREATE POLICY license_tenant ON license_notices USING (tenant_id=nullif(current_setting('app.tenant_id',true),'')::integer);

CREATE FUNCTION license_queue_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO license_notices(tenant_id,license_id,audience,kind,event_key)
 VALUES(NEW.tenant_id,NEW.license_id,'BUYER',NEW.kind,'change:'||NEW.id);
 IF NEW.kind='ACTIVATE' OR NEW.change_order_id IS NOT NULL THEN
  INSERT INTO license_notices(tenant_id,license_id,audience,kind,event_key)
  VALUES(NEW.tenant_id,NEW.license_id,'SELLER',NEW.kind,'change:'||NEW.id);
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER enqueue_license_change AFTER INSERT ON license_changes FOR EACH ROW EXECUTE FUNCTION license_queue_change();

CREATE FUNCTION license_queue_deadlines() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.ends_at IS NOT NULL THEN
  INSERT INTO license_notices(tenant_id,license_id,audience,kind,event_key,right_kind,deadline,due_at)
  SELECT NEW.tenant_id,NEW.license_id,'BUYER','EXPIRY_'||days,
   'expiry:'||NEW.id||':'||extract(epoch FROM NEW.ends_at)||':'||days, NEW.kind,NEW.ends_at,NEW.ends_at-days*interval '24 hours'
  FROM unnest(ARRAY[30,7,1,0]) days WHERE NEW.ends_at-days*interval '24 hours'>=now()
  ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER enqueue_license_deadlines AFTER INSERT OR UPDATE OF ends_at ON license_rights FOR EACH ROW EXECUTE FUNCTION license_queue_deadlines();

CREATE FUNCTION license_queue_publication() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO license_notices(tenant_id,version_id,audience,kind,event_key,due_at)
 VALUES(NEW.tenant_id,NEW.id,'FANOUT','RELEASE','version:'||NEW.id,NEW.published_at);
 RETURN NEW;
END $$;
CREATE TRIGGER enqueue_license_release AFTER UPDATE OF published_at ON product_versions FOR EACH ROW
 WHEN(OLD.published_at IS NULL AND NEW.published_at IS NOT NULL AND NEW.channel='stable') EXECUTE FUNCTION license_queue_publication();
