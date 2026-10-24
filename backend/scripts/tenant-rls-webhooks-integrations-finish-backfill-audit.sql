-- ============================================================
-- WMPC Operational SQL — Webhooks / Integrations + Final Unbound
-- Tables Backfill Audit (P3 finish module)
-- Classifies legacy rows (tenant_id IS NULL) on the 9 final tables
-- bound by 20260811050000_tenant_rls_batch_remaining (repaired).
--
-- Run on a COPY of production data BEFORE any tenant can hold
-- real revenue. Read-only — reports the classification decision
-- needed per row (product decision: default tenant vs manual
-- queue vs orphan-holding tenant). See PRODUCTION_READINESS.md §4.
-- ============================================================

-- 1) Per-table count of legacy (unattributed) rows vs total. The final two
--    rows were added by 20261023183000_gift_card_api_tenant_rls: both tables
--    carry tenant-attributed integration state and are audited here alongside
--    the existing webhook tables.
SELECT 'bank_transfer_instructions' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM bank_transfer_instructions
UNION ALL SELECT 'external_chargebacks', count(*) FILTER (WHERE tenant_id IS NULL), count(*) FROM external_chargebacks
UNION ALL SELECT 'kill_switches', count(*) FILTER (WHERE tenant_id IS NULL), count(*) FROM kill_switches
UNION ALL SELECT 'merchant_settlements', count(*) FILTER (WHERE tenant_id IS NULL), count(*) FROM merchant_settlements
UNION ALL SELECT 'reconciliation_records', count(*) FILTER (WHERE tenant_id IS NULL), count(*) FROM reconciliation_records
UNION ALL SELECT 'routing_decisions', count(*) FILTER (WHERE tenant_id IS NULL), count(*) FROM routing_decisions
UNION ALL SELECT 'settlement_holds', count(*) FILTER (WHERE tenant_id IS NULL), count(*) FROM settlement_holds
UNION ALL SELECT 'settlement_schedule_configs', count(*) FILTER (WHERE tenant_id IS NULL), count(*) FROM settlement_schedule_configs
UNION ALL SELECT 'webhook_inbound_events', count(*) FILTER (WHERE tenant_id IS NULL), count(*) FROM webhook_inbound_events
UNION ALL SELECT 'api_idempotency_keys', count(*) FILTER (WHERE tenant_id IS NULL), count(*) FROM api_idempotency_keys
UNION ALL SELECT 'webhook_deliveries', count(*) FILTER (WHERE tenant_id IS NULL), count(*) FROM webhook_deliveries
ORDER BY tbl;

-- 2) Suggested backfill probes (read-only). Decide which tenant a legacy
--    row belongs to by following its existing FKs:
--
--    bank_transfer_instructions → follow vendor_settlements.tenant_id (settlement_id)
--    external_chargebacks       → follow external_payment_sessions.merchant tenant (session_id/merchant_id)
--    kill_switches              → platform-level safety switch: assign default tenant or platform context
--    merchant_settlements       → follow merchant (users.tenant_id) via merchant_id
--    reconciliation_records     → follow payment_intents.tenant_id (intent_id); null intent → default tenant
--    routing_decisions          → follow payment_intents.tenant_id (intent_id)
--    settlement_holds           → follow merchant_settlements.tenant_id (settlement_id)
--    settlement_schedule_configs→ follow merchant (users.tenant_id) via merchant_id
--    webhook_inbound_events     → provider events are platform-level: assign default tenant unless
--                                 resolvable via referenced payment intent / session
