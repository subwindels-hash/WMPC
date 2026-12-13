-- Evidence of a purchase review only. No ownership or authentication changes.
ALTER TABLE license_changes
  ADD COLUMN recovery_proof_id integer REFERENCES support_verification_challenges(id),
  ADD COLUMN recovery_reviewer_id integer REFERENCES users(id),
  ADD CONSTRAINT recovery_shape CHECK (
    (kind IN ('RECOVERY_OPEN','RECOVERY_CONFIRM','RECOVERY_DECLINE') AND recovery_proof_id IS NOT NULL
      AND recovery_reviewer_id IS NOT NULL AND source_fact_id ~ '^LIC-[A-Z0-9]{6,24}$'
      AND wallet_ledger_id IS NULL AND payment_transaction_id IS NULL)
    OR (kind NOT IN ('RECOVERY_OPEN','RECOVERY_CONFIRM','RECOVERY_DECLINE') AND recovery_proof_id IS NULL AND recovery_reviewer_id IS NULL));
CREATE UNIQUE INDEX license_recovery_once ON license_changes(tenant_id,recovery_proof_id) WHERE kind='RECOVERY_OPEN';
CREATE UNIQUE INDEX license_recovery_case ON license_changes(tenant_id,source_fact_id) WHERE kind='RECOVERY_OPEN';
CREATE UNIQUE INDEX license_recovery_decision ON license_changes(tenant_id,recovery_proof_id) WHERE kind IN ('RECOVERY_CONFIRM','RECOVERY_DECLINE');
CREATE FUNCTION validate_license_review() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS (
   SELECT FROM support_verification_challenges v
   JOIN license_keys k ON k.tenant_id=v.tenant_id AND k.assigned_to_user_id=v.user_id
   JOIN users u ON u.id=v.user_id AND u.tenant_id=v.tenant_id AND u.email_verified AND u.account_status='ACTIVE'
   WHERE v.tenant_id=NEW.tenant_id AND v.id=NEW.recovery_proof_id AND k.id=NEW.license_id
     AND v.status='VERIFIED' AND v.purpose='ACCOUNT_VERIFICATION' AND v.channel='EMAIL'
     AND v.case_ref=NEW.source_fact_id AND v.verified_at<=clock_timestamp() AND v.expires_at>clock_timestamp()
     AND NEW.recovery_reviewer_id NOT IN (k.seller_id,k.assigned_to_user_id)
     AND ((NEW.kind='RECOVERY_OPEN' AND NEW.recovery_reviewer_id=v.requested_by) OR
       (NEW.kind<>'RECOVERY_OPEN' AND NEW.recovery_reviewer_id<>v.requested_by AND EXISTS (
          SELECT FROM license_changes c WHERE c.tenant_id=NEW.tenant_id AND c.license_id=k.id AND c.kind='RECOVERY_OPEN'
          AND c.recovery_proof_id=v.id AND c.recovery_reviewer_id=v.requested_by AND c.source_fact_id=v.case_ref AND c.sequence<NEW.sequence)))
 ) THEN RAISE EXCEPTION 'Invalid purchase review' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER recovery_review BEFORE INSERT ON license_changes FOR EACH ROW WHEN (NEW.recovery_proof_id IS NOT NULL) EXECUTE FUNCTION validate_license_review();
