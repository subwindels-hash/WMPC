ALTER TABLE license_keys ADD COLUMN suspended_by text CHECK (suspended_by IN ('ADMIN','VENDOR') AND base_line_id IS NOT NULL);
CREATE TABLE license_activations (
  id uuid PRIMARY KEY,
  tenant_id integer NOT NULL,
  license_id integer NOT NULL,
  installation_id uuid NOT NULL,
  public_key text NOT NULL,
  target_digest text NOT NULL,
  target_envelope text NOT NULL,
  environment text NOT NULL CHECK (environment IN ('PRODUCTION','STAGING','DEVELOPMENT','LOCALHOST')),
  installed_version text,
  challenge_digest text,
  expires_at timestamptz(3) NOT NULL,
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  opened_at timestamptz(3),
  closed_at timestamptz(3),
  close_reason text,
  FOREIGN KEY (tenant_id,license_id) REFERENCES license_keys(tenant_id,id),
  CHECK ((opened_at IS NULL) = (challenge_digest IS NOT NULL)),
  CHECK (closed_at IS NULL OR (opened_at IS NOT NULL AND closed_at >= opened_at AND close_reason IS NOT NULL))
);
CREATE INDEX activation_history ON license_activations(tenant_id,license_id,opened_at,id);
CREATE UNIQUE INDEX open_installation ON license_activations(tenant_id,license_id,installation_id)
  WHERE opened_at IS NOT NULL AND closed_at IS NULL;
CREATE UNIQUE INDEX open_target ON license_activations(tenant_id,license_id,target_digest)
  WHERE opened_at IS NOT NULL AND closed_at IS NULL;
CREATE INDEX pending_pairing ON license_activations(tenant_id,expires_at) WHERE opened_at IS NULL;
CREATE TABLE license_requests (
  tenant_id integer NOT NULL REFERENCES tenants(id),
  principal text NOT NULL,
  operation text NOT NULL,
  token uuid NOT NULL,
  request_digest text NOT NULL,
  resource_id uuid NOT NULL,
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  PRIMARY KEY(tenant_id,principal,operation,token)
);
CREATE INDEX request_cleanup ON license_requests(tenant_id,created_at);
ALTER TABLE license_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE license_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY license_tenant ON license_requests USING (tenant_id=nullif(current_setting('app.tenant_id',true),'')::integer);
ALTER TABLE license_activations ENABLE ROW LEVEL SECURITY;
ALTER TABLE license_activations FORCE ROW LEVEL SECURITY;
CREATE POLICY license_tenant ON license_activations USING (tenant_id=nullif(current_setting('app.tenant_id',true),'')::integer);

-- Only pending rows can be discarded. An opened binding cannot be reassigned,
-- reopened or silently edited. All seat writers serialize on the parent row.
CREATE FUNCTION license_activation_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent license_keys%ROWTYPE;
BEGIN
  IF TG_OP='DELETE' THEN
    IF OLD.opened_at IS NOT NULL THEN RAISE EXCEPTION 'Preserve activation history'; END IF;
    RETURN OLD;
  END IF;
  IF TG_OP='UPDATE' THEN
    IF OLD.closed_at IS NOT NULL OR (OLD.opened_at IS NOT NULL AND NEW.opened_at IS DISTINCT FROM OLD.opened_at)
      OR (to_jsonb(NEW)-ARRAY['opened_at','closed_at','close_reason','challenge_digest','installed_version']) IS DISTINCT FROM
         (to_jsonb(OLD)-ARRAY['opened_at','closed_at','close_reason','challenge_digest','installed_version']) THEN
      RAISE EXCEPTION 'Immutable installation binding';
    END IF;
  END IF;
  IF TG_OP='INSERT' OR (OLD.opened_at IS NULL AND NEW.opened_at IS NOT NULL) THEN
    SELECT * INTO parent FROM license_keys WHERE id=NEW.license_id AND tenant_id=NEW.tenant_id FOR UPDATE;
    IF parent.base_line_id IS NULL OR parent.status <> 'ASSIGNED' OR parent.suspended_by IS NOT NULL THEN
      RAISE EXCEPTION 'Inactive license';
    END IF;
    IF NEW.opened_at IS NOT NULL AND (TG_OP='INSERT' OR NEW.expires_at <= clock_timestamp() OR
       (parent.activation_cap IS NOT NULL AND parent.activation_cap <=
          (SELECT count(*) FROM license_activations WHERE tenant_id=NEW.tenant_id AND license_id=NEW.license_id
            AND opened_at IS NOT NULL AND closed_at IS NULL))) THEN RAISE EXCEPTION 'Invalid activation'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER activation_integrity BEFORE INSERT OR UPDATE OR DELETE ON license_activations
  FOR EACH ROW EXECUTE FUNCTION license_activation_guard();
