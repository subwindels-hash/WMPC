-- ============================================================
-- WMPC — Configurable authentication providers (2026-10-23)
--
-- Additive only: no existing table, column, policy or grant is altered.
--
-- Scope
--   • auth_provider_configs        — non-secret configuration, activation state
--                                    and validation metadata for Google OAuth,
--                                    Apple OAuth, reCAPTCHA and Turnstile.
--                                    NO credentials: those stay in
--                                    secret_entries (AES-256-GCM, write-only).
--   • oauth_identities             — linked third-party identities. Tenant-bound,
--                                    so it gets the standard tenant_isolation
--                                    policy + FORCE RLS.
--   • oauth_authorization_requests — server-side OAuth state (hashed state and
--                                    nonce, encrypted PKCE verifier), single-use.
--   • oauth_login_codes            — one-time code that carries a completed
--                                    login back to the SPA; tokens never travel
--                                    in a URL.
--   • bot_challenge_uses           — single-use record of accepted challenge
--                                    tokens, so a replayed token is rejected.
--
-- Fresh installations get these tables from the regenerated baseline; this
-- migration exists so databases that already applied the previous baseline
-- receive them too. Every statement is idempotent.
--
-- Rollback:
--   DROP TABLE IF EXISTS "bot_challenge_uses";
--   DROP TABLE IF EXISTS "oauth_login_codes";
--   DROP TABLE IF EXISTS "oauth_authorization_requests";
--   DROP TABLE IF EXISTS "oauth_identities";
--   DROP TABLE IF EXISTS "auth_provider_configs";
-- ============================================================

-- ---------- auth_provider_configs (platform-global) ----------
CREATE TABLE IF NOT EXISTS "auth_provider_configs" (
  "id" SERIAL NOT NULL,
  "provider" VARCHAR(32) NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "config" JSONB NOT NULL DEFAULT '{}',
  "last_validation" JSONB,
  "last_validated_at" TIMESTAMP(3),
  "last_error" TEXT,
  "disabled_reason" TEXT,
  "enabled_by" INTEGER,
  "enabled_at" TIMESTAMP(3),
  "updated_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "auth_provider_configs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "auth_provider_configs_provider_key" ON "auth_provider_configs" ("provider");

-- ---------- oauth_identities (tenant-bound, RLS) ----------
CREATE TABLE IF NOT EXISTS "oauth_identities" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "user_id" INTEGER NOT NULL,
  "provider" VARCHAR(32) NOT NULL,
  "provider_account_id" VARCHAR(255) NOT NULL,
  "email" TEXT,
  "email_verified" BOOLEAN NOT NULL DEFAULT false,
  "is_private_relay" BOOLEAN NOT NULL DEFAULT false,
  "first_name" TEXT,
  "last_name" TEXT,
  "name_captured_at" TIMESTAMP(3),
  "last_login_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "oauth_identities_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "oauth_identities_provider_provider_account_id_key" UNIQUE ("provider", "provider_account_id"),
  CONSTRAINT "oauth_identities_user_id_provider_key" UNIQUE ("user_id", "provider")
);

CREATE INDEX IF NOT EXISTS "oauth_identities_tenant_id_idx" ON "oauth_identities" ("tenant_id");

-- The FK is added in a DO block because CREATE TABLE IF NOT EXISTS will not
-- add it to a table the regenerated baseline already created.
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'oauth_identities_user_id_fkey'
  ) THEN
    ALTER TABLE "oauth_identities"
      ADD CONSTRAINT "oauth_identities_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

ALTER TABLE "oauth_identities" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "oauth_identities" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "oauth_identities";
CREATE POLICY tenant_isolation ON "oauth_identities" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR (app_is_super_admin())
  );

-- ---------- oauth_authorization_requests (platform-global) ----------
CREATE TABLE IF NOT EXISTS "oauth_authorization_requests" (
  "id" SERIAL NOT NULL,
  "state_hash" VARCHAR(64) NOT NULL,
  "provider" VARCHAR(32) NOT NULL,
  "intent" VARCHAR(16) NOT NULL DEFAULT 'LOGIN',
  "code_verifier_encrypted" TEXT NOT NULL,
  "nonce_hash" VARCHAR(64) NOT NULL,
  "redirect_after" TEXT,
  "link_user_id" INTEGER,
  "ip_address" TEXT,
  "user_agent" TEXT,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "consumed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "oauth_authorization_requests_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "oauth_authorization_requests_state_hash_key" ON "oauth_authorization_requests" ("state_hash");
CREATE INDEX IF NOT EXISTS "oauth_authorization_requests_expires_at_idx" ON "oauth_authorization_requests" ("expires_at");

-- ---------- oauth_login_codes (platform-global) ----------
CREATE TABLE IF NOT EXISTS "oauth_login_codes" (
  "id" SERIAL NOT NULL,
  "code_hash" VARCHAR(64) NOT NULL,
  "user_id" INTEGER NOT NULL,
  "provider" VARCHAR(32) NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "consumed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "oauth_login_codes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "oauth_login_codes_code_hash_key" ON "oauth_login_codes" ("code_hash");
CREATE INDEX IF NOT EXISTS "oauth_login_codes_expires_at_idx" ON "oauth_login_codes" ("expires_at");

-- ---------- bot_challenge_uses (platform-global) ----------
CREATE TABLE IF NOT EXISTS "bot_challenge_uses" (
  "id" SERIAL NOT NULL,
  "token_hash" VARCHAR(64) NOT NULL,
  "provider" VARCHAR(32) NOT NULL,
  "form" VARCHAR(32) NOT NULL,
  "hostname" TEXT,
  "score" DOUBLE PRECISION,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "bot_challenge_uses_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "bot_challenge_uses_token_hash_key" ON "bot_challenge_uses" ("token_hash");
CREATE INDEX IF NOT EXISTS "bot_challenge_uses_expires_at_idx" ON "bot_challenge_uses" ("expires_at");

-- ---------- Grants (align with every other table) ----------
DO $$ BEGIN
  GRANT SELECT, INSERT, UPDATE, DELETE ON "auth_provider_configs" TO wmpc_runtime;
  GRANT SELECT, INSERT, UPDATE, DELETE ON "oauth_identities" TO wmpc_runtime;
  GRANT SELECT, INSERT, UPDATE, DELETE ON "oauth_authorization_requests" TO wmpc_runtime;
  GRANT SELECT, INSERT, UPDATE, DELETE ON "oauth_login_codes" TO wmpc_runtime;
  GRANT SELECT, INSERT, UPDATE, DELETE ON "bot_challenge_uses" TO wmpc_runtime;
  GRANT USAGE, SELECT ON SEQUENCE "auth_provider_configs_id_seq" TO wmpc_runtime;
  GRANT USAGE, SELECT ON SEQUENCE "oauth_identities_id_seq" TO wmpc_runtime;
  GRANT USAGE, SELECT ON SEQUENCE "oauth_authorization_requests_id_seq" TO wmpc_runtime;
  GRANT USAGE, SELECT ON SEQUENCE "oauth_login_codes_id_seq" TO wmpc_runtime;
  GRANT USAGE, SELECT ON SEQUENCE "bot_challenge_uses_id_seq" TO wmpc_runtime;
EXCEPTION WHEN undefined_object THEN null; END $$;
