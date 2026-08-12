-- WMPC API Analytics — one row per gateway per period (writer completion).
-- The analytics writer upserts on (api_id, period); this additive unique
-- index makes that upsert safe and idempotent.
CREATE UNIQUE INDEX IF NOT EXISTS "api_analytics_api_id_period_key" ON "api_analytics"("api_id","period");
