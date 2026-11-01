-- Fuzzy product-name matching for the website AI (docs/AI_KNOWLEDGE_SYSTEM.md §7.4).
--
-- The assistant resolves a factual question to exactly one public listing. The
-- token lookup requires every keyword to appear in the product name, so a typo
-- ("Macbook Air") found nothing and the shopper got "I couldn't find a matching
-- product" for a listing that plainly exists.
--
-- `pg_trgm` provides real trigram similarity over the live name column. This is
-- NOT vector/embedding search: this PostgreSQL build has no pgvector, and no
-- semantic claim is made. The application treats the extension as OPTIONAL —
-- if the install lacks it (managed providers sometimes restrict extensions), the
-- migration still succeeds and resolution falls back to exact tokens.
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_trgm;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_trgm could not be installed (%); fuzzy product matching will be skipped', SQLERRM;
END $$;
