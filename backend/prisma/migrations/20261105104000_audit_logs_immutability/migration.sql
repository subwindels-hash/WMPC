-- F-04: audit_logs immutability with a GDPR anonymisation exception.
--
-- Design:
--  * Evidence columns (who did what to which entity, and when) are
--    immutable. Rows can never be deleted through the runtime role.
--  * Personal-data columns (ip_address, device_info) may ONLY be scrubbed
--    to NULL, and only inside the SECURITY DEFINER function below, which
--    sets a transaction-local GUC the trigger requires. Evidence columns
--    must be byte-identical in any permitted update.
--  * audit_logs has RETAIN disposition in dataSubjectRights (an audit
--    trail the subject can delete is not an audit trail); automatic
--    erasure never updates it. The function exists for DPO/manual
--    anonymisation where a lawful basis requires scrubbing network
--    identifiers while preserving accountability.
-- Residual risk: a principal with the runtime DB role could in principle
-- SET the GUC and null ip/device columns; it cannot alter evidence or
-- delete rows, and table-owner/superuser access remains governed outside
-- the database (see release-gate report).

REVOKE UPDATE, DELETE ON "audit_logs" FROM PUBLIC, wmpc_runtime;

CREATE OR REPLACE FUNCTION wmpc_audit_logs_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'audit_logs is append-only: DELETE is not permitted' USING ERRCODE = '42501';
  END IF;
  IF current_setting('app.audit_anonymise', true) = 'on'
     AND NEW.ip_address IS NULL AND NEW.device_info IS NULL
     AND (to_jsonb(NEW) - 'ip_address' - 'device_info') IS NOT DISTINCT FROM (to_jsonb(OLD) - 'ip_address' - 'device_info') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'audit_logs is append-only: UPDATE is not permitted outside anonymisation' USING ERRCODE = '42501';
END $$;

DROP TRIGGER IF EXISTS "audit_logs_immutable" ON "audit_logs";
CREATE TRIGGER "audit_logs_immutable" BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION wmpc_audit_logs_guard();

CREATE OR REPLACE FUNCTION anonymise_audit_log_personal_data(p_user_id integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE affected integer;
BEGIN
  PERFORM set_config('app.audit_anonymise', 'on', true);
  UPDATE "audit_logs" SET ip_address = NULL, device_info = NULL
   WHERE user_id = p_user_id AND (ip_address IS NOT NULL OR device_info IS NOT NULL);
  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected;
END $$;

REVOKE ALL ON FUNCTION anonymise_audit_log_personal_data(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION anonymise_audit_log_personal_data(integer) TO wmpc_runtime;
