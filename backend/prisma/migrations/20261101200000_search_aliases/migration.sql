-- Alternative names customers use for an indexed record (§16).
-- Populated by searchAlias.service.ts on every index write; derived from the
-- record's own name so nothing is invented and nothing must be hand-maintained.
ALTER TABLE "search_indexes" ADD COLUMN IF NOT EXISTS "aliases" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- Customer queries arrive as `aliases && ARRAY['baby','clothing']`. A GIN index
-- makes that an index lookup rather than a scan of every indexed record.
CREATE INDEX IF NOT EXISTS "search_indexes_aliases_gin"
  ON "search_indexes" USING gin ("aliases");
