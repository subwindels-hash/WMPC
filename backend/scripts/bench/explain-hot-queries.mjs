#!/usr/bin/env node
/**
 * EXPLAIN (ANALYZE, BUFFERS) for the platform's highest-traffic query shapes.
 * Local embedded database only. Prints the chosen plan + execution time so an
 * index change can be validated against the actual plan rather than assumed.
 *
 *   node --env-file=.env.local scripts/bench/explain-hot-queries.mjs [--before|--after]
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const password = (await fs.readFile(path.join(root, '.cache/local-db-admin-password'), 'utf8')).trim();
const client = new pg.Client({ host: '127.0.0.1', port: 55433, user: 'postgres', password, database: 'wmpc_local' });
await client.connect();

const QUERIES = [
  ['orders: customer history page 1',
    `SELECT id FROM orders WHERE customer_id = 1 ORDER BY created_at DESC LIMIT 20`],
  ['orders: customer history page 5',
    `SELECT id FROM orders WHERE customer_id = 1 ORDER BY created_at DESC LIMIT 20 OFFSET 80`],
  ['orders: vendor history',
    `SELECT id FROM orders WHERE vendor_id = 8 ORDER BY created_at DESC LIMIT 20`],
  ['orders: vendor daily revenue',
    `SELECT date_trunc('day', created_at) AS day, SUM(total_amount), COUNT(*) FROM orders
      WHERE vendor_id = 8 AND created_at >= now() - interval '30 days'
        AND status::text IN ('PAID','PROCESSING','SHIPPED','OUT_FOR_DELIVERY','DELIVERED','COMPLETED')
      GROUP BY 1`],
  ['notifications: inbox page',
    `SELECT id FROM notifications WHERE user_id = 1 AND archived = false ORDER BY created_at DESC LIMIT 20`],
  ['notifications: unread count',
    `SELECT count(*) FROM notifications WHERE user_id = 1 AND read_at IS NULL`],
  ['wallet: ledger page',
    `SELECT id FROM wallet_ledger WHERE wallet_id = 1 ORDER BY created_at DESC LIMIT 20`],
  ['wishlist: user list',
    `SELECT id FROM wishlist_items WHERE user_id = 1 ORDER BY created_at DESC LIMIT 60`],
  ['analytics: vendor event counts',
    `SELECT event_type, count(*) FROM analytics_events WHERE vendor_id = 3 AND created_at >= now() - interval '30 days' GROUP BY event_type`],
  ['catalog: active products newest',
    `SELECT id FROM products WHERE status = 'ACTIVE' ORDER BY created_at DESC LIMIT 20`],
  ['catalog: active products by category',
    `SELECT id FROM products WHERE status = 'ACTIVE' AND category_id IS NOT NULL ORDER BY created_at DESC LIMIT 20`],
  ['catalog: autocomplete prefix',
    `SELECT id FROM products WHERE status = 'ACTIVE' AND name ILIKE 'wire%' LIMIT 10`],
  ['catalog: search contains',
    `SELECT id FROM products WHERE status = 'ACTIVE' AND name ILIKE '%wireless%' LIMIT 20`],
  ['admin: permission matrix roles',
    `SELECT id FROM roles ORDER BY name ASC`],
];

const label = process.argv.includes('--before') ? 'before' : process.argv.includes('--after') ? 'after' : 'run';
const out = [];
for (const [name, sql] of QUERIES) {
  const started = process.hrtime.bigint();
  const result = await client.query(`EXPLAIN (ANALYZE, BUFFERS) ${sql}`);
  const elapsed = Number(process.hrtime.bigint() - started) / 1e6;
  const plan = result.rows.map((row) => row['QUERY PLAN']).join('\n');
  const execLine = plan.split('\n').find((line) => line.includes('Execution Time')) ?? '';
  const scanLines = plan.split('\n').filter((line) => /Scan|Sort|Hash|Aggregate|Limit/.test(line)).slice(0, 6);
  out.push({ name, elapsedMs: Math.round(elapsed * 100) / 100, execLine: execLine.trim(), plan });
  console.log(`\n▶ ${name}  (${Math.round(elapsed * 100) / 100} ms round trip)`);
  scanLines.forEach((line) => console.log(`   ${line.trim()}`));
  console.log(`   ${execLine.trim()}`);
}
const file = path.join(root, `scripts/bench/results/explain-${label}.json`);
await fs.mkdir(path.dirname(file), { recursive: true });
await fs.writeFile(file, JSON.stringify({ label, when: new Date().toISOString(), queries: out }, null, 2));
console.log(`\n📄 Saved ${file}`);
await client.end();
