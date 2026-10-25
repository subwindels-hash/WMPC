import pg from 'pg';
import fs from 'node:fs';
const env = fs.readFileSync('.env.local', 'utf8');
const url = env.split('\n').find((l) => l.startsWith('DATABASE_URL=')).slice('DATABASE_URL='.length);
const client = new pg.Client({ connectionString: url });
await client.connect();
await client.query('CREATE EXTENSION IF NOT EXISTS pg_trgm');
async function plan(label, sql) {
  const r = await client.query(`EXPLAIN ANALYZE ${sql}`);
  const exec = r.rows.map((x) => x['QUERY PLAN']).find((l) => l.includes('Execution Time'));
  const node = r.rows.map((x) => x['QUERY PLAN']).find((l) => /Seq Scan|Bitmap|Index/.test(l));
  console.log(`${label}: ${exec?.trim()} | ${node?.trim().slice(0, 110)}`);
}
await client.query('DROP INDEX IF EXISTS bench_products_name_trgm; DROP INDEX IF EXISTS bench_products_desc_trgm;');
await plan('BEFORE name ILIKE   ', "SELECT id FROM products WHERE status='ACTIVE' AND name ILIKE '%wireless%' LIMIT 20");
await client.query('CREATE INDEX bench_products_name_trgm ON products USING gin (name gin_trgm_ops)');
await client.query('CREATE INDEX bench_products_desc_trgm ON products USING gin (description gin_trgm_ops)');
await plan('AFTER  name ILIKE   ', "SELECT id FROM products WHERE status='ACTIVE' AND name ILIKE '%wireless%' LIMIT 20");
await plan('AFTER  multi-term   ', `SELECT id FROM products WHERE status='ACTIVE' AND (
  name ILIKE '%wireless%' OR name ILIKE '%headphones%' OR description ILIKE '%wireless%' OR description ILIKE '%headphones%'
  OR 'wireless' = ANY(tags) OR 'headphones' = ANY(tags)) ORDER BY sales_count DESC, created_at DESC LIMIT 20`);
await plan('AFTER  count query   ', `SELECT count(*) FROM products WHERE status='ACTIVE' AND (
  name ILIKE '%wireless%' OR name ILIKE '%headphones%' OR description ILIKE '%wireless%' OR description ILIKE '%headphones%'
  OR 'wireless' = ANY(tags) OR 'headphones' = ANY(tags))`);
await client.query('DROP INDEX bench_products_name_trgm; DROP INDEX bench_products_desc_trgm;');
await client.end();
