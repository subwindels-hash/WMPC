-- A draft can receive one independent decision. Never infer one for an old plan.
ALTER TABLE license_plan_revisions
  ADD COLUMN policy_decision text,
  ADD COLUMN policy_reviewer_id integer REFERENCES users(id),
  ADD COLUMN policy_reviewed_at timestamptz(3),
  ADD COLUMN policy_digest text,
  ADD COLUMN policy_reason text,
  ADD CONSTRAINT license_policy_review_shape CHECK (
    num_nonnulls(policy_decision,policy_reviewer_id,policy_reviewed_at,policy_digest,policy_reason)=0 OR
    (num_nonnulls(policy_decision,policy_reviewer_id,policy_reviewed_at,policy_digest,policy_reason)=5
      AND terms ? 'legalPolicy' AND policy_decision IN ('APPROVED','REJECTED')
      AND policy_reviewer_id<>seller_id AND policy_digest ~ '^[0-9a-f]{64}$'
      AND isfinite(policy_reviewed_at) AND length(trim(policy_reason)) BETWEEN 3 AND 500)),
  ADD CONSTRAINT license_policy_publication CHECK (
    NOT (terms ? 'legalPolicy') OR published_at IS NULL OR policy_decision IS NOT DISTINCT FROM 'APPROVED');

CREATE OR REPLACE FUNCTION license_plan_transition() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='UPDATE' AND OLD.retired_at IS NULL THEN
    IF OLD.published_at IS NULL AND OLD.policy_decision IS NULL AND NEW.policy_decision IS NOT NULL
       AND NEW.policy_reviewer_id=nullif(current_setting('app.user_id',true),'')::integer
       AND (to_jsonb(NEW)-ARRAY['policy_decision','policy_reviewer_id','policy_reviewed_at','policy_digest','policy_reason'])
          =(to_jsonb(OLD)-ARRAY['policy_decision','policy_reviewer_id','policy_reviewed_at','policy_digest','policy_reason'])
       THEN RETURN NEW; END IF;
    IF OLD.published_at IS NULL AND NEW.published_at IS NOT NULL
       AND (to_jsonb(NEW)-'published_at')=(to_jsonb(OLD)-'published_at') THEN RETURN NEW; END IF;
    IF NEW.retired_at IS NOT NULL AND (to_jsonb(NEW)-'retired_at')=(to_jsonb(OLD)-'retired_at') THEN RETURN NEW; END IF;
  END IF;
  RAISE EXCEPTION 'Immutable plan revision' USING ERRCODE='23514';
END $$;

CREATE FUNCTION license_policy_draft_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.policy_decision IS NOT NULL THEN
    RAISE EXCEPTION 'Policy decision requires an existing draft' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER policy_draft_only BEFORE INSERT ON license_plan_revisions FOR EACH ROW EXECUTE FUNCTION license_policy_draft_only();
