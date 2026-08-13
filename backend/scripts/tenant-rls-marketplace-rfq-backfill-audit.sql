-- ============================================================
-- WMPC Operational SQL — Marketplace RFQ Backfill Audit
-- Classifies legacy rows (tenant_id IS NULL) on the 2 tables
-- bound by 20260812100000_marketplace_rfq.
--
-- Run on a COPY of production data. This does NOT mutate data —
-- it reports the classification decision needed per row.
-- ============================================================

-- 1) Per-table count of legacy (unattributed) rows vs total.
SELECT 'marketplace_rfqs' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM marketplace_rfqs
UNION ALL SELECT 'marketplace_rfq_quotes', count(*) FILTER (WHERE tenant_id IS NULL), count(*) FROM marketplace_rfq_quotes
ORDER BY tbl;

-- 2) Suggested backfill probes (read-only). Legacy rows should be attributed
--    to their owner's tenant (record-derived from the user row), which is the
--    same doctrine the service writes use:
SELECT r.id, r.user_id, u.tenant_id AS owner_tenant_id, r.created_at
FROM marketplace_rfqs r JOIN users u ON u.id = r.user_id
WHERE r.tenant_id IS NULL
ORDER BY r.created_at DESC LIMIT 50;

SELECT q.id, q.rfq_id, q.vendor_id, u.tenant_id AS vendor_tenant_id
FROM marketplace_rfq_quotes q JOIN users u ON u.id = q.vendor_id
WHERE q.tenant_id IS NULL
ORDER BY q.created_at DESC LIMIT 50;
