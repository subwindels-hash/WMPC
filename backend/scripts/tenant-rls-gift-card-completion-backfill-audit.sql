-- Backfill audit for 20260815050000_gift_card_completion (SELECT-only).
-- Brand-new tables (session 35) — start empty; kept for coverage-invariant
-- parity (tenantRlsBackfillAuditCoverage.test.ts).
-- Classification: INHERITABLE(fk) — from gift_cards / corporate programs.
SELECT 'gift_card_reloads' AS table_name, COUNT(*) AS null_tenant_rows FROM "gift_card_reloads" WHERE "tenant_id" IS NULL
UNION ALL SELECT 'gift_card_program_issuances', COUNT(*) FROM "gift_card_program_issuances" WHERE "tenant_id" IS NULL
UNION ALL SELECT 'gift_card_breakage_forecasts', COUNT(*) FROM "gift_card_breakage_forecasts" WHERE "tenant_id" IS NULL;

SELECT 'gift_card_reloads' AS table_name, COUNT(*) AS total_rows FROM "gift_card_reloads"
UNION ALL SELECT 'gift_card_program_issuances', COUNT(*) FROM "gift_card_program_issuances"
UNION ALL SELECT 'gift_card_breakage_forecasts', COUNT(*) FROM "gift_card_breakage_forecasts";
