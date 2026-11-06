-- Currency isolation: every order keeps the display currency it was quoted in
-- and the exact exchange-rate snapshot used at checkout. Historical amounts and
-- rates are immutable facts: refunds, invoices and disputes re-read them
-- instead of today's rate.
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "fx_display_currency" CHAR(3);
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "fx_rate_snapshot" JSONB;
