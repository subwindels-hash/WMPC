-- WMPC — Financial ledger immutability (Phase 1 hardening, 2026-11-05)
--
-- Purpose: posted financial records must never be silently rewritten or erased.
-- Application code is audited to confirm these rules hold today (see
-- docs/ops/financial-ledger-immutability.md). This migration makes the database
-- refuse violations even if a future code path, script or console session tries.
--
-- Two enforcement classes:
--   1. APPEND-ONLY tables — every UPDATE, DELETE and TRUNCATE is refused.
--      Corrections are new compensating rows, never edits.
--   2. COLUMN-GUARDED tables — the financial facts (amounts, identity, parties,
--      provider payloads) are frozen once written. Operational status fields
--      stay writable so the payout/settlement state machines keep working.
--
-- Deliberately NOT guarded (tracked as known gaps, see the ops doc):
--   * vendor_settlements.net_amount / refund_adjustment — refund flow rewrites them
--     in place today; moving to adjustment rows is Phase 6 (refunds).
--   * wallets.balance / pending_balance — a projection; it is reconciled against
--     wallet_ledger rather than locked.
--   * escrow_ledger — holds mutable escrow state by design.
--
-- Rollback: scripts/finance-ledger-immutability-rollback.sql

-- ---------- Enforcement functions ----------

CREATE OR REPLACE FUNCTION wmpc_fin_append_only() RETURNS trigger AS $fn$
BEGIN
  RAISE EXCEPTION 'financial record in % is append-only: % is not permitted (post a compensating entry instead)',
    TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$fn$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION wmpc_fin_guard_columns() RETURNS trigger AS $fn$
DECLARE
  col TEXT;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'financial record in % cannot be deleted', TG_TABLE_NAME
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  -- TG_ARGV carries the frozen column names for this table.
  FOR i IN 0 .. TG_NARGS - 1 LOOP
    col := TG_ARGV[i];
    IF (to_jsonb(OLD) -> col) IS DISTINCT FROM (to_jsonb(NEW) -> col) THEN
      RAISE EXCEPTION 'financial column %.% is immutable once written', TG_TABLE_NAME, col
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END LOOP;
  RETURN NEW;
END;
$fn$ LANGUAGE plpgsql;

-- ---------- 1. Append-only tables ----------

DO $do$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'wallet_ledger',
    'marketplace_funding_entries',
    'escrow_events',
    'settlement_audit_entries',
    'vendor_settlement_triggers',
    'vendor_delivery_confirmations',
    'audit_logs'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', t || '_append_only_row', t);
    EXECUTE format(
      'CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION wmpc_fin_append_only()',
      t || '_append_only_row', t);
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', t || '_append_only_truncate', t);
    EXECUTE format(
      'CREATE TRIGGER %I BEFORE TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION wmpc_fin_append_only()',
      t || '_append_only_truncate', t);
  END LOOP;
END
$do$;

-- ---------- 2. Column-guarded tables ----------
-- Each entry: table, then the frozen columns. Everything else stays writable.

DO $do$
DECLARE
  spec RECORD;
  cols TEXT;
  trg TEXT;
BEGIN
  FOR spec IN
    SELECT * FROM (VALUES
      ('commission_records', ARRAY['order_id','vendor_id','rule_id','order_amount','commission_rate','commission_amount','tenant_id','created_at']),
      ('vendor_settlements', ARRAY['settlement_ref','vendor_id','tenant_id','order_id','intent_id','vendor_category','gross_amount','wmpc_fee','processing_fee','affiliate_commission','tax','other_fees','currency','settlement_currency','settlement_key','created_at']),
      ('payment_transactions', ARRAY['user_id','order_id','invoice_id','gateway','gateway_reference','amount','currency','tenant_id','created_at']),
      ('payout_provider_events', ARRAY['provider','provider_event_id','event_type','provider_transfer_id','transfer_ref','settlement_id','tenant_id','signature_valid','payload','received_at']),
      ('financial_domain_events', ARRAY['event_key','event_type','aggregate_type','aggregate_id','tenant_id','payload','emitted_by','occurred_at','created_at']),
      ('vendor_payout_executions', ARRAY['tenant_id','settlement_id','transfer_id','vendor_id','attempt','provider','idempotency_key','request_payload','started_at'])
    ) AS v(table_name, frozen_cols)
  LOOP
    trg := spec.table_name || '_column_guard';
    -- Build the quoted argument list: 'col1', 'col2', ...
    SELECT string_agg(quote_literal(c), ', ') INTO cols FROM unnest(spec.frozen_cols) AS c;
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', trg, spec.table_name);
    EXECUTE format(
      'CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION wmpc_fin_guard_columns(%s)',
      trg, spec.table_name, cols);
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', spec.table_name || '_no_truncate', spec.table_name);
    EXECUTE format(
      'CREATE TRIGGER %I BEFORE TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION wmpc_fin_append_only()',
      spec.table_name || '_no_truncate', spec.table_name);
  END LOOP;
END
$do$;
