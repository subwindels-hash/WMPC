-- Preserve existing published revisions. A seller-created draft explicitly
-- supplies NULL, and cannot be purchased until a separate publish command.
ALTER TABLE license_plan_revisions ALTER COLUMN published_at DROP NOT NULL;
CREATE UNIQUE INDEX active_license_plan ON license_plan_revisions(tenant_id,plan_id)
  WHERE published_at IS NOT NULL AND retired_at IS NULL;
CREATE UNIQUE INDEX draft_license_plan ON license_plan_revisions(tenant_id,plan_id)
  WHERE published_at IS NULL AND retired_at IS NULL;
DROP INDEX published_license_plan;

CREATE FUNCTION license_plan_transition() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='UPDATE' AND OLD.retired_at IS NULL THEN
    IF OLD.published_at IS NULL AND NEW.published_at IS NOT NULL
       AND (to_jsonb(NEW)-'published_at')=(to_jsonb(OLD)-'published_at') THEN RETURN NEW; END IF;
    IF NEW.retired_at IS NOT NULL AND (to_jsonb(NEW)-'retired_at')=(to_jsonb(OLD)-'retired_at') THEN RETURN NEW; END IF;
  END IF;
  RAISE EXCEPTION 'Immutable plan revision' USING ERRCODE='23514';
END $$;
DROP TRIGGER immutable_revision ON license_plan_revisions;
CREATE TRIGGER immutable_revision BEFORE UPDATE OR DELETE ON license_plan_revisions
  FOR EACH ROW EXECUTE FUNCTION license_plan_transition();

-- Serialize order acceptance against retirement: old accepted orders are
-- unaffected, but new lines cannot bind stale or unpublished contracts.
CREATE FUNCTION license_require_published_plan() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM id FROM license_plan_revisions WHERE id=NEW.revision_id AND tenant_id=NEW.tenant_id
    AND published_at <= clock_timestamp() AND retired_at IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Plan not available' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER published_plan_required BEFORE INSERT ON license_lines
  FOR EACH ROW EXECUTE FUNCTION license_require_published_plan();
