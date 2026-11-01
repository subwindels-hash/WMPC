-- Vector storage for website-AI semantic retrieval (docs/AI_KNOWLEDGE_SYSTEM.md §11).
--
-- This PostgreSQL build has no pgvector, so vectors are stored as a plain
-- DOUBLE PRECISION[] and similarity is computed in the application over a
-- bounded, access-filtered candidate set. A pgvector deployment should add a
-- `vector` column + HNSW index instead; nothing else in the pipeline changes.
ALTER TABLE "search_indexes" ADD COLUMN IF NOT EXISTS "vector" DOUBLE PRECISION[];
ALTER TABLE "search_indexes" ADD COLUMN IF NOT EXISTS "vector_provider" TEXT;
CREATE INDEX IF NOT EXISTS "search_indexes_vector_provider_idx" ON "search_indexes" ("vector_provider");
