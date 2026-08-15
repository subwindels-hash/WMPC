-- Backfill audit for 20260815010000_gift_card_merchant_network (SELECT-only).
-- All seven tables are brand new (session 35) so they start empty: no legacy
-- row set to classify. Kept for coverage-invariant parity with every other RLS
-- module (tenantRlsBackfillAuditCoverage.test.ts) and to verify attribution
-- once the network carries real traffic.
--
-- Classification:
--   gift_card_payment_intents       INHERITABLE(fk) -- from merchant onboarding
--   gift_card_authorizations        INHERITABLE(fk) -- from intents / gift_cards
--   gift_card_merchant_payments     INHERITABLE(fk) -- from intents
--   gift_card_payment_refunds       INHERITABLE(fk) -- from payments
--   gift_card_payment_ledger        INHERITABLE(fk) -- from gift_cards / payments
--   gift_card_webhook_events        INHERITABLE(fk) -- from merchant onboarding
--   gift_card_merchant_settlements  INHERITABLE(fk) -- from payments

SELECT 'gift_card_payment_intents' AS table_name, COUNT(*) AS null_tenant_rows FROM "gift_card_payment_intents" WHERE "tenant_id" IS NULL
UNION ALL SELECT 'gift_card_authorizations', COUNT(*) FROM "gift_card_authorizations" WHERE "tenant_id" IS NULL
UNION ALL SELECT 'gift_card_merchant_payments', COUNT(*) FROM "gift_card_merchant_payments" WHERE "tenant_id" IS NULL
UNION ALL SELECT 'gift_card_payment_refunds', COUNT(*) FROM "gift_card_payment_refunds" WHERE "tenant_id" IS NULL
UNION ALL SELECT 'gift_card_payment_ledger', COUNT(*) FROM "gift_card_payment_ledger" WHERE "tenant_id" IS NULL
UNION ALL SELECT 'gift_card_webhook_events', COUNT(*) FROM "gift_card_webhook_events" WHERE "tenant_id" IS NULL
UNION ALL SELECT 'gift_card_merchant_settlements', COUNT(*) FROM "gift_card_merchant_settlements" WHERE "tenant_id" IS NULL;

SELECT 'gift_card_payment_intents' AS table_name, COUNT(*) AS total_rows FROM "gift_card_payment_intents"
UNION ALL SELECT 'gift_card_authorizations', COUNT(*) FROM "gift_card_authorizations"
UNION ALL SELECT 'gift_card_merchant_payments', COUNT(*) FROM "gift_card_merchant_payments"
UNION ALL SELECT 'gift_card_payment_refunds', COUNT(*) FROM "gift_card_payment_refunds"
UNION ALL SELECT 'gift_card_payment_ledger', COUNT(*) FROM "gift_card_payment_ledger"
UNION ALL SELECT 'gift_card_webhook_events', COUNT(*) FROM "gift_card_webhook_events"
UNION ALL SELECT 'gift_card_merchant_settlements', COUNT(*) FROM "gift_card_merchant_settlements";
