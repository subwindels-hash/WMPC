-- ============================================================
-- Parts XVI & XXI proper implementation (Session 42, 2026-08-15)
-- Step 191 (AI Commerce Assistant) + Step 192 (Advanced Product
-- Discovery): 4 new tenant-bound tables with the standard
-- tenant_isolation policy. Reversible via
-- scripts/parts-xvi-xxi-rollback.sql. Backfill audit:
-- scripts/tenant-rls-parts-xvi-xxi-backfill-audit.sql
-- ============================================================

CREATE TABLE IF NOT EXISTS "commerce_assistant_sessions" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "user_id" INTEGER NOT NULL,
  "session_key" TEXT NOT NULL,
  "title" TEXT NOT NULL DEFAULT 'New conversation',
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "commerce_assistant_sessions_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX IF NOT EXISTS "commerce_assistant_sessions_session_key_key" ON "commerce_assistant_sessions"("session_key");
CREATE INDEX IF NOT EXISTS "commerce_assistant_sessions_user_id_idx" ON "commerce_assistant_sessions"("user_id");
CREATE INDEX IF NOT EXISTS "commerce_assistant_sessions_tenant_id_idx" ON "commerce_assistant_sessions"("tenant_id");

CREATE TABLE IF NOT EXISTS "commerce_assistant_messages" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "session_id" INTEGER NOT NULL,
  "role" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "intent" TEXT,
  "grounded" BOOLEAN NOT NULL DEFAULT false,
  "feedback_rating" INTEGER,
  "feedback_comment" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "commerce_assistant_messages_pkey" PRIMARY KEY ("id"));
CREATE INDEX IF NOT EXISTS "commerce_assistant_messages_session_id_idx" ON "commerce_assistant_messages"("session_id");
CREATE INDEX IF NOT EXISTS "commerce_assistant_messages_tenant_id_idx" ON "commerce_assistant_messages"("tenant_id");

CREATE TABLE IF NOT EXISTS "similar_products" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "product_id" INTEGER NOT NULL,
  "similar_product_id" INTEGER NOT NULL,
  "score" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "similar_products_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX IF NOT EXISTS "similar_products_product_id_similar_product_id_key" ON "similar_products"("product_id", "similar_product_id");
CREATE INDEX IF NOT EXISTS "similar_products_similar_product_id_idx" ON "similar_products"("similar_product_id");
CREATE INDEX IF NOT EXISTS "similar_products_tenant_id_idx" ON "similar_products"("tenant_id");

CREATE TABLE IF NOT EXISTS "frequently_purchased_withs" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "product_id" INTEGER NOT NULL,
  "paired_product_id" INTEGER NOT NULL,
  "frequency" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "frequently_purchased_withs_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX IF NOT EXISTS "frequently_purchased_withs_product_id_paired_product_id_key" ON "frequently_purchased_withs"("product_id", "paired_product_id");
CREATE INDEX IF NOT EXISTS "frequently_purchased_withs_paired_product_id_idx" ON "frequently_purchased_withs"("paired_product_id");
CREATE INDEX IF NOT EXISTS "frequently_purchased_withs_tenant_id_idx" ON "frequently_purchased_withs"("tenant_id");

-- Foreign keys (idempotent, DO-block form — same pattern as the
-- external-gift-card marketplace migration)
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'commerce_assistant_messages_session_id_fkey') THEN ALTER TABLE "commerce_assistant_messages" ADD CONSTRAINT "commerce_assistant_messages_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "commerce_assistant_sessions" ("id") ON DELETE CASCADE ON UPDATE CASCADE; END IF; END $$;

-- Row-level security: tenant_isolation on all 4 tables (standard policy —
-- app.tenant_id GUC scoping with app_is_super_admin() bypass, WITH CHECK
-- for writes)
ALTER TABLE "commerce_assistant_sessions" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "commerce_assistant_sessions";
CREATE POLICY tenant_isolation ON "commerce_assistant_sessions" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "commerce_assistant_messages" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "commerce_assistant_messages";
CREATE POLICY tenant_isolation ON "commerce_assistant_messages" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "similar_products" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "similar_products";
CREATE POLICY tenant_isolation ON "similar_products" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "frequently_purchased_withs" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "frequently_purchased_withs";
CREATE POLICY tenant_isolation ON "frequently_purchased_withs" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
