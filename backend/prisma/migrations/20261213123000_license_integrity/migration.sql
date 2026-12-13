-- The shared trigger must not address retirement fields on other tables.
CREATE OR REPLACE FUNCTION license_guard_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME='license_plan_revisions' AND TG_OP='UPDATE' THEN
    IF OLD.retired_at IS NULL AND NEW.retired_at IS NOT NULL
      AND (to_jsonb(NEW)-'retired_at')=(to_jsonb(OLD)-'retired_at') THEN RETURN NEW; END IF;
  END IF;
  RAISE EXCEPTION 'Immutable licensing history' USING ERRCODE='23514';
END $$;
CREATE TRIGGER preserve_license_unit BEFORE UPDATE OF tenant_id,public_id,base_line_id,unit_ordinal,
  digital_product_id,assigned_to_user_id,seller_id,purchased_at ON license_keys
  FOR EACH ROW WHEN (OLD.base_line_id IS NOT NULL) EXECUTE FUNCTION license_guard_history();

CREATE FUNCTION license_validate_issue() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT FROM license_keys k JOIN license_lines l ON l.id=k.base_line_id
    JOIN orders o ON o.id=l.order_id
    WHERE k.id=NEW.license_id AND k.tenant_id=NEW.tenant_id AND o.tenant_id=NEW.tenant_id
      AND o.status='PAID' AND o.paid_at IS NOT NULL AND NOT o.is_demo AND o.total_amount>0
      AND o.customer_id=l.customer_id AND o.vendor_id=l.seller_id AND o.gift_card_id IS NULL
      AND (EXISTS (SELECT FROM payment_transactions p WHERE p.id=NEW.payment_transaction_id
        AND p.tenant_id=o.tenant_id AND p.order_id=o.id AND p.user_id=o.customer_id AND p.status='SUCCESS'
        AND p.amount=o.total_amount AND p.currency=o.currency AND p.gateway::text=o.payment_method::text
        AND p.gateway_reference=o.payment_reference AND p.metadata->>'verified_at' IS NOT NULL)
      OR EXISTS (SELECT FROM wallet_ledger w JOIN wallets a ON a.id=w.wallet_id WHERE w.id=NEW.wallet_ledger_id
        AND o.payment_method='WALLET' AND a.user_id=o.customer_id AND a.tenant_id=o.tenant_id
        AND w.tenant_id=o.tenant_id AND w.related_entity='order' AND w.related_entity_id=o.id
        AND a.currency=o.currency AND w.amount=o.total_amount AND w.status='COMPLETED'
        AND w.type='DEBIT' AND w.category='PURCHASE' AND w.reversed_by IS NULL))
  ) THEN RAISE EXCEPTION 'Invalid license payment evidence' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER require_payment BEFORE INSERT ON license_changes FOR EACH ROW WHEN (NEW.kind='ISSUE') EXECUTE FUNCTION license_validate_issue();
