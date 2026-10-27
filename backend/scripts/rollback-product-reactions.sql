-- Roll back 20261027120000_product_reactions after deploying the previous app.
-- Unlike rows cannot be represented in the old like-only schema: delete them
-- first, so they are never silently converted into likes. Existing likes stay.
BEGIN;
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'product_likes' AND column_name = 'reaction'
  ) THEN
    DELETE FROM "product_likes" WHERE "reaction"::text = 'UNLIKE';
    ALTER TABLE "product_likes" DROP COLUMN "reaction";
  END IF;
END $$;
DROP TYPE IF EXISTS "ProductReaction";
COMMIT;
