-- Default table privileges and the offline migration runner historically grant
-- broad DML to the runtime role. Explicitly narrow registry rights and add
-- invariant triggers so later blanket grants cannot unlock sensitive mutations.
REVOKE ALL ON "global_logistics_country_grants", "global_logistics_agents", "global_logistics_agent_rates", "global_logistics_audit" FROM PUBLIC, wmpc_runtime;
GRANT SELECT, INSERT, UPDATE ON "global_logistics_country_grants" TO wmpc_runtime;
GRANT SELECT, INSERT ON "global_logistics_agents" TO wmpc_runtime;
GRANT SELECT, INSERT ON "global_logistics_agent_rates" TO wmpc_runtime;
GRANT UPDATE ("active") ON "global_logistics_agent_rates" TO wmpc_runtime;
GRANT SELECT, INSERT ON "global_logistics_audit" TO wmpc_runtime;

CREATE FUNCTION global_logistics_audit_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Global logistics audit records are append-only' USING ERRCODE = '42501';
END $$;
CREATE TRIGGER global_logistics_audit_immutable BEFORE UPDATE OR DELETE ON "global_logistics_audit"
  FOR EACH ROW EXECUTE FUNCTION global_logistics_audit_immutable();

-- Verification and availability have no production workflow yet: prohibit
-- even direct runtime writes from making an agent dispatchable.
CREATE FUNCTION global_logistics_agent_unverified() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'Agent changes are disabled pending verification workflow' USING ERRCODE = '42501';
  END IF;
  IF NEW.verified OR NEW.vehicle_verified OR NEW.payment_account_verified OR NEW.available THEN
    RAISE EXCEPTION 'Agent verification and availability are disabled' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER global_logistics_agent_unverified BEFORE INSERT OR UPDATE OR DELETE ON "global_logistics_agents"
  FOR EACH ROW EXECUTE FUNCTION global_logistics_agent_unverified();

-- A rate is an immutable version. The only allowed change is deactivation.
CREATE FUNCTION global_logistics_rate_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Agent rates cannot be deleted' USING ERRCODE = '42501';
  END IF;
  IF (to_jsonb(NEW) - 'active') IS DISTINCT FROM (to_jsonb(OLD) - 'active') OR NOT OLD.active OR NEW.active THEN
    RAISE EXCEPTION 'Agent rates can only be deactivated' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER global_logistics_rate_immutable BEFORE UPDATE OR DELETE ON "global_logistics_agent_rates"
  FOR EACH ROW EXECUTE FUNCTION global_logistics_rate_immutable();
