-- ============================================================
-- Parts XVI & XXI commerce — ROLLBACK (reverse order, child → parent)
-- Drops the 4 tables added by
-- 20260815100000_parts_xvi_xxi_commerce (Step 191 assistant
-- conversations + Step 192 discovery pairs).
-- ============================================================
DROP TABLE IF EXISTS "frequently_purchased_withs";
DROP TABLE IF EXISTS "similar_products";
DROP TABLE IF EXISTS "commerce_assistant_messages";
DROP TABLE IF EXISTS "commerce_assistant_sessions";
