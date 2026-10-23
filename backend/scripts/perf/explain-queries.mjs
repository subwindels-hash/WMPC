#!/usr/bin/env node
/**
 * WMPC — query-plan audit for the catalog/search/dashboard access paths.
 *
 * Prints EXPLAIN (ANALYZE, BUFFERS) for the SQL shapes Prisma emits on the
 * busiest marketplace journeys, so index decisions are based on observed plans
 * rather than guesses. Run before and after an index change and diff the plans.
 *
 * Usage: DATABASE_URL=postgresql://... node scripts/perf/explain-queries.mjs [--all]
 */
import pg from 'pg';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}

const QUERIES = [
  {
    name: 'catalog: browse page 1 (status + relevance order)',
    sql: `EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
      SELECT p.id, p.name, p.price FROM products p
      WHERE p.status = 'ACTIVE'
      ORDER BY p.average_rating DESC, p.sales_count DESC, p.created_at DESC
      LIMIT 24 OFFSET 0`,
  },
  {
    name: 'catalog: browse page 8 (deep offset)',
    sql: `EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
      SELECT p.id, p.name FROM products p
      WHERE p.status = 'ACTIVE'
      ORDER BY p.average_rating DESC, p.sales_count DESC, p.created_at DESC
      LIMIT 24 OFFSET 168`,
  },
  {
    name: 'catalog: category filter + relevance order',
    sql: `EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
      SELECT p.id FROM products p
      WHERE p.status = 'ACTIVE' AND p.category_id = 6
      ORDER BY p.average_rating DESC, p.sales_count DESC, p.created_at DESC
      LIMIT 24`,
  },
  {
    name: 'catalog: list with vendor join (card payload)',
    sql: `EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
      SELECT p.id, p.name, p.price, c.id, c.name, u.id, vp.business_name
      FROM products p
      LEFT JOIN product_categories c ON c.id = p.category_id
      LEFT JOIN users u ON u.id = p.vendor_id
      LEFT JOIN vendor_profiles vp ON vp.user_id = u.id
      WHERE p.status = 'ACTIVE'
      ORDER BY p.average_rating DESC, p.sales_count DESC, p.created_at DESC
      LIMIT 24`,
  },
  {
    name: 'catalog: count for pagination',
    sql: `EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
      SELECT count(*) FROM products p WHERE p.status = 'ACTIVE'`,
  },
  {
    name: 'search: ILIKE contains across name/description',
    sql: `EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
      SELECT p.id FROM products p
      JOIN users u ON u.id = p.vendor_id
      WHERE p.status = 'ACTIVE'
        AND (p.name ILIKE '%load product 12%' OR p.description ILIKE '%load product 12%')
      LIMIT 24`,
  },
  {
    name: 'search: prefix match (autocomplete path)',
    sql: `EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
      SELECT p.id, p.name FROM products p
      JOIN users u ON u.id = p.vendor_id
      WHERE p.status = 'ACTIVE' AND p.name ILIKE 'load product 1%'
      LIMIT 10`,
  },
  {
    name: 'search: tag containment',
    sql: `EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
      SELECT p.id FROM products p WHERE p.status = 'ACTIVE' AND p.tags @> ARRAY['load'] LIMIT 50`,
  },
  {
    name: 'orders: customer history newest first',
    sql: `EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
      SELECT o.id, o.order_number, o.created_at FROM orders o
      WHERE o.customer_id = 12
      ORDER BY o.created_at DESC
      LIMIT 20`,
  },
  {
    name: 'orders: vendor queue by status',
    sql: `EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
      SELECT o.id FROM orders o
      WHERE o.vendor_id = 9 AND o.status = 'PENDING'
      ORDER BY o.created_at DESC LIMIT 20`,
  },
  {
    name: 'notifications: unread bell count',
    sql: `EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
      SELECT count(*) FROM notifications n WHERE n.user_id = 12 AND n.read_at IS NULL`,
  },
  {
    name: 'admin: platform stats (status rollup)',
    sql: `EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
      SELECT status, count(*), sum(total_amount) FROM orders GROUP BY status`,
  },
  {
    name: 'storefront: feed candidates',
    sql: `EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
      SELECT p.id FROM products p
      WHERE p.status = 'ACTIVE' AND p.stock > 0
      ORDER BY p.sales_count DESC LIMIT 200`,
  },
];

const client = new pg.Client({ connectionString: url });
await client.connect();

for (const q of QUERIES) {
  console.log(`\n=== ${q.name}`);
  try {
    const { rows } = await client.query(q.sql);
    for (const row of rows) console.log(row['QUERY PLAN']);
  } catch (error) {
    console.log(`  (failed: ${error.message})`);
  }
}

await client.end();
