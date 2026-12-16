-- Direct lookup for high-entropy SHA-256-digested email verification tokens.
-- Password-reset bcrypt rows continue to use their existing bounded flow.
CREATE INDEX IF NOT EXISTS "password_reset_tokens_purpose_hash_idx"
  ON "password_reset_tokens" ("purpose", "token_hash");
