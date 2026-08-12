#!/usr/bin/env node
// ============================================================
// WMPC — Reviews/ratings read-posture probe (module 28)
//
// Proves the review/rating read posture against real PG:
//   1. Product-page reviews are PUBLIC mall data: platform context
//      (SUPER_ADMIN GUC) sees every tenant's PUBLISHED reviews; a
//      NULL GUC returns zero rows.
//   2. listMyReviews is the user's OWN data: under the owner's
//      tenant GUC their reviews resolve; another tenant cannot.
//   3. App-store reviews + averages are PUBLIC product-facing.
//   4. FORCE simulation on reviews / review_helpful / app_reviews.
// ============================================================

import pg from 'pg';

const appUrl = process.env.DATABASE_URL;
const adminUrl = process.env.PG_ADMIN_URL;
if (!appUrl || !adminUrl) {
  console.error('DATABASE_URL and PG_ADMIN_URL are required');
  process.exit(1);
}

const admin = new pg.Client({ connectionString: adminUrl });
await admin.connect();
const app = new pg.Client({ connectionString: appUrl });
await app.connect();

const results = [];
const record = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
};

await admin.query(`
  INSERT INTO roles (id, name, created_at, updated_at)
  VALUES (1, 'VENDOR', now(), now())
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('roles seed skipped:', e.message.slice(0, 80)));
await admin.query(`
  INSERT INTO users (id, email, password_hash, first_name, last_name, role_id,
    account_status, email_verified, two_factor_enabled, created_at, updated_at, tenant_id)
  VALUES
    (9101, 'wallet-t1@example.com', 'x', 'W', 'One', 1, 'ACTIVE', true, false, now(), now(), 1),
    (9102, 'wallet-t2@example.com', 'x', 'W', 'Two', 1, 'ACTIVE', true, false, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('users seed skipped:', e.message.slice(0, 80)));

await admin.query(`
  DELETE FROM app_reviews WHERE id IN (9311, 9312);
  DELETE FROM app_store_apps WHERE id IN (9301, 9302);
  DELETE FROM reviews WHERE id IN (9291, 9292);
  DELETE FROM products WHERE id IN (9281, 9282);
`);

await admin.query(`
  INSERT INTO products (id, vendor_id, name, slug, price, currency, status, stock, tags, average_rating, rating_count, sales_count, created_at, updated_at, product_type, tenant_id)
  VALUES (9281, 9101, 'M28 T1', 'm28-t1', 100, 'NGN', 'ACTIVE', 5, '{}', 0, 0, 0, now(), now(), 'PHYSICAL', 1),
         (9282, 9102, 'M28 T2', 'm28-t2', 200, 'NGN', 'ACTIVE', 5, '{}', 0, 0, 0, now(), now(), 'PHYSICAL', 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('products seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO reviews (id, product_id, user_id, rating, title, body, is_verified_purchase, status, helpful_count, created_at, updated_at, tenant_id)
  VALUES (9291, 9281, 9101, 5, 't1', 'great', true, 'PUBLISHED', 0, now(), now(), 1),
         (9292, 9282, 9102, 4, 't2', 'good', true, 'PUBLISHED', 0, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('reviews seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO app_store_apps (id, name, slug, app_type, developer, version, is_active, created_at, updated_at, tenant_id)
  VALUES (9301, 'M28 App 1', 'm28-app-1', 'marketplace', 'WMPC', '1.0.0', true, now(), now(), 1),
         (9302, 'M28 App 2', 'm28-app-2', 'marketplace', 'WMPC', '1.0.0', true, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('apps seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO app_reviews (id, app_id, user_id, rating, review, created_at, tenant_id)
  VALUES (9311, 9301, 9101, 5, 'love it', now(), 1),
         (9312, 9302, 9102, 4, 'solid', now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('app_reviews seed skipped:', e.message.slice(0, 90)));

async function asRole(statements, gucs = {}) {
  await app.query('BEGIN');
  await app.query('SET LOCAL ROLE "wmpc_runtime"');
  for (const [k, v] of Object.entries(gucs)) await app.query(`SET LOCAL ${k} = '${v}'`);
  const out = [];
  try {
    for (const st of statements) out.push(await app.query(st));
    await app.query('COMMIT');
    return out;
  } catch (e) {
    await app.query('ROLLBACK').catch(() => {});
    throw e;
  }
}

const myReviews = `SELECT id FROM reviews WHERE user_id = 9101 ORDER BY id`;
const published = `SELECT id FROM reviews WHERE status = 'PUBLISHED' AND id IN (9291, 9292) ORDER BY id`;
const appReviews = `SELECT id FROM app_reviews WHERE id IN (9311, 9312) ORDER BY id`;

let r = await asRole([myReviews], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN reviews', r[0].rows.length === 1, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

r = await asRole([myReviews]);
record('NULL-GUC read sees NO reviews (guardrail — user-owned reads must use the record-derived tenant)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([published, appReviews], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' product reviews + app reviews (mall + admin)',
  r[0].rows.length === 2 && r[1].rows.length === 2,
  `reviews=${r[0].rows.length} apps=${r[1].rows.length}`);

await admin.query(`
  ALTER TABLE reviews FORCE ROW LEVEL SECURITY;
  ALTER TABLE review_helpful FORCE ROW LEVEL SECURITY;
  ALTER TABLE app_reviews FORCE ROW LEVEL SECURITY;
`);

r = await asRole([myReviews], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN reviews', r[0].rows.length === 1, `rows=${r[0].rows.length}`);

r = await asRole([published, appReviews], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' product reviews + app reviews',
  r[0].rows.length === 2 && r[1].rows.length === 2,
  `reviews=${r[0].rows.length} apps=${r[1].rows.length}`);

r = await asRole([`SELECT id FROM reviews WHERE user_id = 9101`], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 reviews under its own GUC', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([published, appReviews]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r[0].rows.length === 0 && r[1].rows.length === 0,
  `reviews=${r[0].rows.length} apps=${r[1].rows.length}`);

await admin.query(`
  ALTER TABLE reviews NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE review_helpful NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE app_reviews NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`REVIEW READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
