-- Extend the existing product_likes authority; preserve all historical likes,
-- tenant/RLS policies, foreign keys and the UNIQUE (user_id, product_id) index.
DO $$ BEGIN
  CREATE TYPE "ProductReaction" AS ENUM ('LIKE', 'UNLIKE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "product_likes"
  ADD COLUMN IF NOT EXISTS "reaction" "ProductReaction" NOT NULL DEFAULT 'LIKE';
