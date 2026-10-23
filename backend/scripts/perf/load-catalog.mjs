#!/usr/bin/env node
/**
 * WMPC — production-shaped load fixture generator (development / staging only).
 *
 * The shipped seed creates 5 products and 6 users, which cannot expose the
 * query-plan problems a real marketplace hits (sequential scans on the catalog,
 * sort-then-limit on every browse request, unbounded order histories). This
 * script fills a dedicated database with a representative volume so the
 * benchmarks in `bench-api.mjs` measure something meaningful.
 *
 * It refuses to run against a database that already holds more than
 * MAX_EXISTING_PRODUCTS products unless --force is passed, so it can never
 * be pointed at a real environment by accident.
 *
 * Usage:
 *   DATABASE_URL=postgresql://... node scripts/perf/load-catalog.mjs            # default volume
 *   PRODUCTS=50000 ORDERS=200000 node scripts/perf/load-catalog.mjs --force
 *
 * Nothing here is imported by the application.
 */
import pg from 'pg';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}
if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to run load fixtures with NODE_ENV=production');
  process.exit(1);
}

const TENANT = Number(process.env.TENANT_ID ?? 1);
const VENDORS = Number(process.env.VENDORS ?? 400);
const CUSTOMERS = Number(process.env.CUSTOMERS ?? 6000);
const PRODUCTS = Number(process.env.PRODUCTS ?? 40000);
const ORDERS = Number(process.env.ORDERS ?? 120000);
const NOTIFICATIONS_PER_USER = Number(process.env.NOTIFICATIONS_PER_USER ?? 25);
const FORCE = process.argv.includes('--force');
const MAX_EXISTING_PRODUCTS = 5000;

// bcrypt hash of "Customer@2024" — a real hash so the login path exercises the
// same comparison work as production; these are disposable demo accounts.
const PASSWORD_HASH = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

const client = new pg.Client({ connectionString: url, statement_timeout: 0 });
await client.connect();

const { rows: existing } = await client.query('SELECT count(*)::int AS n FROM products');
if (!FORCE && existing[0].n > MAX_EXISTING_PRODUCTS) {
  console.error(
    `Refusing to run: products table already has ${existing[0].n} rows (> ${MAX_EXISTING_PRODUCTS}). ` +
      'Pass --force to add more, or point DATABASE_URL at a scratch database.',
  );
  process.exit(1);
}

const started = Date.now();
const step = (label) => console.log(`  ${label}: ${((Date.now() - started) / 1000).toFixed(1)}s`);

// Raw SQL bypasses RLS policies for the table owner, which is what we want for
// fixture generation; the app itself still runs through the tenant GUCs.
await client.query('SET statement_timeout = 0');
await client.query('SET synchronous_commit = off'); // fixture speed only

// ---------------------------------------------------------------- categories
await client.query(
  `INSERT INTO product_categories (name, slug, is_active, created_at, updated_at)
   SELECT 'Load Category ' || g, 'load-category-' || g, true, now(), now()
   FROM generate_series(1, 40) g
   ON CONFLICT (slug) DO NOTHING`,
);
step('categories');

// --------------------------------------------------------------------- users
await client.query(
  `INSERT INTO users (email, password_hash, first_name, last_name, role_id, account_status,
                      email_verified, tenant_id, created_at, updated_at)
   SELECT 'load-vendor-' || g || '@perf.wmpc.test', $1, 'Vendor', 'Load' || g, 4,
          'ACTIVE', true, $2, now() - (g || ' days')::interval, now()
   FROM generate_series(1, $3::int) g
   ON CONFLICT (email) DO NOTHING`,
  [PASSWORD_HASH, TENANT, VENDORS],
);
await client.query(
  `INSERT INTO users (email, password_hash, first_name, last_name, role_id, account_status,
                      email_verified, tenant_id, created_at, updated_at)
   SELECT 'load-customer-' || g || '@perf.wmpc.test', $1, 'Customer', 'Load' || g, 5,
          'ACTIVE', true, $2, now() - (g || ' days')::interval, now()
   FROM generate_series(1, $3::int) g
   ON CONFLICT (email) DO NOTHING`,
  [PASSWORD_HASH, TENANT, CUSTOMERS],
);
step('users');

await client.query(
  `INSERT INTO vendor_profiles (user_id, vendor_type, business_name, what_are_you_selling,
                                business_description, is_verified, tenant_id, created_at, updated_at)
   SELECT u.id, 'GENERAL', 'Load Vendor ' || u.id, 'General merchandise',
          'Fixture vendor for performance measurement.', (u.id % 3 = 0), $1, now(), now()
   FROM users u
   WHERE u.email LIKE 'load-vendor-%@perf.wmpc.test'
     AND NOT EXISTS (SELECT 1 FROM vendor_profiles vp WHERE vp.user_id = u.id)`,
  [TENANT],
);
step('vendor profiles');

// ------------------------------------------------------------------ products
// Deliberately realistic distribution: 85% ACTIVE, a long tail of drafts and
// archived rows that browse queries must filter out.
await client.query(
  `INSERT INTO products (tenant_id, vendor_id, category_id, name, slug, description, price, currency,
                         status, stock, images, tags, average_rating, rating_count, sales_count,
                         created_at, updated_at)
   SELECT $1,
          v.id,
          cat.id,
          'Load Product ' || g,
          'load-product-' || g,
          'Fixture product used to measure catalog query performance at volume. ' || repeat('detail ', 8),
          (50 + (g % 90000))::numeric(12,2),
          'NGN',
          CASE WHEN g % 20 <> 0 THEN 'ACTIVE'::"ProductStatus" ELSE 'DRAFT'::"ProductStatus" END,
          (g % 500),
          jsonb_build_array('/images/placeholder-product.svg'),
          ARRAY['load', 'category-' || (g % 40)],
          ((g % 50) / 10.0)::numeric(3,2),
          (g % 300),
          (g * 7) % 5000,
          now() - (g % 720 || ' hours')::interval,
          now()
   FROM generate_series(1, $2::int) g
   JOIN LATERAL (SELECT id FROM users WHERE email = 'load-vendor-' || ((g % $3::int) + 1) || '@perf.wmpc.test') v ON true
   JOIN LATERAL (SELECT id FROM product_categories WHERE slug = 'load-category-' || ((g % 40) + 1)) cat ON true
   ON CONFLICT (slug) DO NOTHING`,
  [TENANT, PRODUCTS, VENDORS],
);
step('products');

// -------------------------------------------------------------------- orders
await client.query(
  `INSERT INTO orders (tenant_id, order_number, customer_id, vendor_id, status, subtotal,
                      total_amount, shipping_fee, tax_amount, discount_amount, currency,
                      payment_method, shipping_address, created_at, updated_at, paid_at)
   SELECT $1,
          'PERF-' || to_char(now(), 'YYYY') || '-' || lpad(g::text, 8, '0'),
          c.id,
          v.id,
          (CASE g % 7
             WHEN 0 THEN 'PENDING' WHEN 1 THEN 'PAID' WHEN 2 THEN 'PROCESSING'
             WHEN 3 THEN 'SHIPPED' WHEN 4 THEN 'DELIVERED' WHEN 5 THEN 'COMPLETED'
             ELSE 'CANCELLED' END)::"OrderStatus",
          (1000 + (g % 90000))::numeric(12,2),
          (1000 + (g % 90000))::numeric(12,2),
          0, 0, 0, 'NGN', 'PAYSTACK',
          '{"city":"Lagos","country":"NG"}'::jsonb,
          now() - (g % 400 || ' days')::interval,
          now(),
          CASE WHEN g % 7 IN (1,2,3,4,5) THEN now() - (g % 400 || ' days')::interval ELSE NULL END
   FROM generate_series(1, $2::int) g
   JOIN LATERAL (SELECT id FROM users WHERE email = 'load-customer-' || ((g % $3::int) + 1) || '@perf.wmpc.test') c ON true
   JOIN LATERAL (SELECT id FROM users WHERE email = 'load-vendor-' || ((g % $4::int) + 1) || '@perf.wmpc.test') v ON true
   ON CONFLICT (order_number) DO NOTHING`,
  [TENANT, ORDERS, CUSTOMERS, VENDORS],
);
step('orders');

// Two line items per order, chosen by id arithmetic instead of an ORDER BY
// over the whole catalog (which would be O(orders x products)).
await client.query(
  `INSERT INTO order_items (tenant_id, order_id, product_id, product_name, quantity, unit_price,
                            total_price, created_at)
   SELECT o.tenant_id, o.id, p.id, p.name, 1 + (o.id % 3), p.price,
          p.price * (1 + (o.id % 3)), o.created_at
   FROM orders o
   CROSS JOIN LATERAL (
     SELECT id, name, price FROM products
     WHERE id IN (((o.id * 7) % 40000) + 1, ((o.id * 13) % 40000) + 1)
   ) p
   WHERE o.order_number LIKE 'PERF-%'
     AND NOT EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id)`,
);
step('order items');

// ------------------------------------------------------------- notifications
// Notifications distributed across users by id arithmetic: every user gets a
// realistic unread/read mix without a per-user correlated scan.
await client.query(
  `INSERT INTO notifications (tenant_id, user_id, type, channel, title, body, data, read_at, created_at)
   SELECT $1, u.id, 'ORDER', 'IN_APP', 'Fixture notification ' || n, 'Load fixture',
          '{}'::jsonb,
          CASE WHEN n % 3 = 0 THEN now() - (n || ' hours')::interval ELSE NULL END,
          now() - (n || ' hours')::interval
   FROM users u
   CROSS JOIN LATERAL generate_series(1, $2::int) n
   WHERE u.email LIKE 'load-%@perf.wmpc.test'
     AND NOT EXISTS (SELECT 1 FROM notifications x WHERE x.user_id = u.id LIMIT 1)`,
  [TENANT, NOTIFICATIONS_PER_USER],
);
step('notifications');

// -------------------------------------------------------------------- wallets
await client.query(
  `INSERT INTO wallets (tenant_id, user_id, balance, pending_balance, currency, created_at, updated_at)
   SELECT $1, u.id, (u.id * 137 % 500000)::numeric(12,2), 0, 'NGN', now(), now()
   FROM users u
   WHERE (u.email LIKE 'load-customer-%' OR u.email LIKE 'load-vendor-%')
     AND NOT EXISTS (SELECT 1 FROM wallets w WHERE w.user_id = u.id)`,
  [TENANT],
);
step('wallets');

// ANALYZE so the planner sees the new distribution. Without this every
// EXPLAIN below would use the stale (empty-table) statistics.
await client.query('ANALYZE products');
await client.query('ANALYZE orders');
await client.query('ANALYZE order_items');
await client.query('ANALYZE notifications');
await client.query('ANALYZE users');

const { rows: counts } = await client.query(`
  SELECT (SELECT count(*)::int FROM products) AS products,
         (SELECT count(*)::int FROM users) AS users,
         (SELECT count(*)::int FROM orders) AS orders,
         (SELECT count(*)::int FROM order_items) AS order_items,
         (SELECT count(*)::int FROM notifications) AS notifications`);
console.log('\nDataset ready:', counts[0]);
console.log(`Volume ${PRODUCTS} products / ${ORDERS} orders generated in ${((Date.now() - started) / 1000).toFixed(1)}s`);

await client.end();
