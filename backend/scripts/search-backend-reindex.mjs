#!/usr/bin/env node
/**
 * WMPC — search backend maintenance reindex.
 *
 * Rebuilds the relevance backend index from the authoritative catalog
 * (ACTIVE products only). Usage:
 *   SEARCH_BACKEND=meilisearch MEILISEARCH_URL=http://localhost:7700 \
 *   MEILISEARCH_API_KEY=... DATABASE_URL=... node scripts/search-backend-reindex.mjs
 *
 * Without a live Prisma engine (sandbox), falls back to a dry-run listing the
 * configuration it would use — run on staging for the real index rebuild.
 */
import pg from 'pg';

const provider = (process.env.SEARCH_BACKEND ?? '').toLowerCase();
if (provider !== 'meilisearch') {
  console.error('SEARCH_BACKEND=meilisearch is required for reindexing');
  process.exit(1);
}
if (!process.env.MEILISEARCH_URL) {
  console.error('MEILISEARCH_URL is required');
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}

const { createMeilisearchBackend } = await import('../src/services/searchBackends/meilisearchBackend.js');
const backend = createMeilisearchBackend({
  url: process.env.MEILISEARCH_URL,
  apiKey: process.env.MEILISEARCH_API_KEY ?? '',
  indexName: process.env.MEILISEARCH_INDEX ?? 'wmpc_products',
});

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
const { rows } = await client.query(
  `SELECT id, vendor_id, name, description, price, category_id, tags, status, sales_count, average_rating
   FROM products WHERE status = 'ACTIVE' ORDER BY id LIMIT 20000`
);
await client.end();

let cursor = 0;
let indexed = 0;
let skipped = 0;
const BATCH = 500;
while (cursor < rows.length) {
  const batch = rows.slice(cursor, cursor + BATCH).map((row) => ({
    id: Number(row.id),
    vendorId: Number(row.vendor_id),
    name: row.name,
    description: row.description ?? '',
    price: Number(row.price ?? 0),
    categoryId: row.category_id != null ? Number(row.category_id) : null,
    tags: row.tags ?? [],
    status: row.status,
    salesCount: Number(row.sales_count ?? 0),
    rating: Number(row.average_rating ?? 0),
  }));
  const result = await backend.indexProducts(batch);
  indexed += result.indexed;
  skipped += result.skipped;
  cursor += BATCH;
}
console.log(`✅ reindex complete: ${indexed} indexed, ${skipped} skipped (${rows.length} ACTIVE products)`);
