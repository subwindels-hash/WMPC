-- Existing platform cases have no licensing columns and remain independent.
ALTER TABLE support_tickets
  ADD COLUMN public_id uuid UNIQUE,
  ADD COLUMN license_id integer,
  ADD COLUMN right_kind text,
  ADD COLUMN opening_revision integer,
  ADD UNIQUE (tenant_id,public_id),
  ADD FOREIGN KEY (tenant_id,license_id,right_kind) REFERENCES license_rights(tenant_id,license_id,kind),
  ADD FOREIGN KEY (tenant_id,license_id,opening_revision) REFERENCES license_changes(tenant_id,license_id,sequence),
  ADD CHECK (num_nonnulls(public_id,license_id,right_kind,opening_revision)=0 OR
    (num_nonnulls(public_id,license_id,right_kind,opening_revision)=4 AND tenant_id IS NOT NULL AND right_kind='SUPPORT'));
CREATE INDEX technical_ticket_history ON support_tickets(tenant_id,license_id,created_at);
CREATE TRIGGER preserve_technical_case BEFORE UPDATE OF public_id,tenant_id,user_id,license_id,right_kind,opening_revision
  ON support_tickets FOR EACH ROW WHEN (OLD.license_id IS NOT NULL OR NEW.license_id IS NOT NULL)
  EXECUTE FUNCTION license_guard_history();

CREATE FUNCTION ensure_support_coverage() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='UPDATE' AND NOT (OLD.status IN ('RESOLVED','CLOSED') AND NEW.status IN ('OPEN','IN_PROGRESS')) THEN RETURN NEW; END IF;
  IF NOT EXISTS (SELECT FROM license_rights r JOIN license_keys k ON k.id=r.license_id AND k.tenant_id=r.tenant_id
     WHERE r.tenant_id=NEW.tenant_id AND r.license_id=NEW.license_id AND r.kind='SUPPORT'
     AND k.assigned_to_user_id=NEW.user_id AND k.status='ASSIGNED' AND k.suspended_by IS NULL
     AND r.starts_at<=clock_timestamp() AND (r.ends_at IS NULL OR r.ends_at>clock_timestamp())) THEN
    RAISE EXCEPTION 'No applicable support coverage' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER check_ticket_support BEFORE INSERT OR UPDATE OF status ON support_tickets
  FOR EACH ROW WHEN (NEW.license_id IS NOT NULL) EXECUTE FUNCTION ensure_support_coverage();

CREATE TABLE ticket_replies (
  id uuid PRIMARY KEY,
  tenant_id integer NOT NULL,
  ticket_id uuid NOT NULL,
  author_id integer NOT NULL REFERENCES users(id),
  message text NOT NULL CHECK (length(message) BETWEEN 1 AND 5000),
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id,ticket_id) REFERENCES support_tickets(tenant_id,public_id)
);
CREATE INDEX ticket_reply_history ON ticket_replies(tenant_id,ticket_id,created_at,id);
CREATE TRIGGER preserve_replies BEFORE UPDATE OR DELETE ON ticket_replies FOR EACH ROW EXECUTE FUNCTION license_guard_history();
ALTER TABLE ticket_replies ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_replies FORCE ROW LEVEL SECURITY;
CREATE POLICY license_tenant ON ticket_replies USING (tenant_id=nullif(current_setting('app.tenant_id',true),'')::integer);

CREATE TABLE product_versions (
  id uuid PRIMARY KEY,
  tenant_id integer NOT NULL REFERENCES tenants(id),
  digital_product_id integer NOT NULL REFERENCES digital_products(id),
  seller_id integer NOT NULL REFERENCES users(id),
  version text NOT NULL,
  channel text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('FEATURE','SECURITY','BUGFIX')),
  changelog text NOT NULL,
  minimum_version text,
  size integer NOT NULL CHECK (size>0),
  sha256 text NOT NULL CHECK (sha256 ~ '^[a-f0-9]{64}$'),
  scan_state text NOT NULL DEFAULT 'PENDING' CHECK (scan_state IN ('PENDING','CLEAN','TEST_ONLY')),
  sequence integer CHECK (sequence>0),
  manifest text,
  signature text,
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  published_at timestamptz(3),
  withdrawn_at timestamptz(3),
  withdrawal_reason text,
  CHECK (num_nonnulls(published_at,sequence,manifest,signature)=0 OR
    (num_nonnulls(published_at,sequence,manifest,signature)=4 AND scan_state<>'PENDING')),
  CHECK ((withdrawn_at IS NULL AND withdrawal_reason IS NULL) OR
    (withdrawn_at IS NOT NULL AND published_at IS NOT NULL AND withdrawal_reason IS NOT NULL)),
  CONSTRAINT product_release_number UNIQUE (tenant_id,digital_product_id,channel,version),
  CONSTRAINT product_release_sequence UNIQUE (tenant_id,digital_product_id,channel,sequence),
  CONSTRAINT product_release_owner UNIQUE (tenant_id,digital_product_id,seller_id,id)
);
ALTER TABLE product_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_versions FORCE ROW LEVEL SECURITY;
CREATE POLICY license_tenant ON product_versions USING (tenant_id=nullif(current_setting('app.tenant_id',true),'')::integer);
CREATE TRIGGER release_owner BEFORE INSERT ON product_versions FOR EACH ROW EXECUTE FUNCTION license_validate_parent();
CREATE TRIGGER preserve_release BEFORE DELETE OR UPDATE OF id,tenant_id,digital_product_id,seller_id,version,channel,kind,changelog,
  minimum_version,size,sha256,created_at ON product_versions FOR EACH ROW EXECUTE FUNCTION license_guard_history();
CREATE TRIGGER preserve_manifest BEFORE UPDATE OF published_at,sequence,scan_state,signature,manifest ON product_versions
  FOR EACH ROW WHEN (OLD.published_at IS NOT NULL) EXECUTE FUNCTION license_guard_history();
CREATE TRIGGER preserve_withdrawal BEFORE UPDATE ON product_versions FOR EACH ROW WHEN (OLD.withdrawn_at IS NOT NULL)
  EXECUTE FUNCTION license_guard_history();
ALTER TABLE license_lines ADD COLUMN purchased_version_id uuid,
  ADD FOREIGN KEY (tenant_id,digital_product_id,seller_id,purchased_version_id) REFERENCES product_versions(tenant_id,digital_product_id,seller_id,id);
