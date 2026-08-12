#!/usr/bin/env node
// ============================================================
// WMPC — Coupons / Flash Sales / Promotions read-posture probe (module 33)
//
// Proves the promo-engine read posture against real PG:
//   1. By-code coupon validation is marketplace data: platform
//      context sees every tenant's coupon; a NULL GUC returns zero.
//   2. Public flash sales + promotions span the mall.
//   3. Vendor coupons are the vendor's OWN data.
//   4. FORCE simulation on coupons / coupon_usages / flash_sales /
//      promotions / campaigns.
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
  DELETE FROM flash_sales WHERE id IN (9511, 9512);
  DELETE FROM coupons WHERE id IN (9501, 9502);
  DELETE FROM promotions WHERE id IN (9521, 9522);
  DELETE FROM campaigns WHERE id IN (9531, 9532);
  DELETE FROM products WHERE id IN (9491, 9492);
`);

await admin.query(`
  INSERT INTO products (id, vendor_id, name, slug, price, currency, status, stock, tags, average_rating, rating_count, sales_count, created_at, updated_at, product_type, tenant_id)
  VALUES (9491, 9101, 'M33 Prod T1', 'm33-prod-t1', 1000, 'NGN', 'ACTIVE', 10, '{}', 0, 0, 0, now(), now(), 'PHYSICAL', 1),
         (9492, 9102, 'M33 Prod T2', 'm33-prod-t2', 2000, 'NGN', 'ACTIVE', 10, '{}', 0, 0, 0, now(), now(), 'PHYSICAL', 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('products seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO coupons (id, code, type, value, min_spend, scope, used_count, per_user_limit, valid_from, is_active, created_by, created_at, updated_at, tenant_id)
  VALUES (9501, 'M33T1SAVE', 'PERCENT', 10, 0, 'GLOBAL', 0, 1, now(), true, 9101, now(), now(), 1),
         (9502, 'M33T2SAVE', 'FIXED', 200, 0, 'GLOBAL', 0, 1, now(), true, 9102, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('coupons seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO flash_sales (id, product_id, sale_price, original_price, starts_at, ends_at, claimed_count, is_active, created_at, updated_at, tenant_id)
  VALUES (9511, 9491, 800, 1000, now() - interval '1 hour', now() + interval '1 day', 0, true, now(), now(), 1),
         (9512, 9492, 1500, 2000, now() - interval '1 hour', now() + interval '1 day', 0, true, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('flash sales seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO promotions (id, name, slug, type, discount_type, discount_value, scope, conditions, used_count, is_active, abuse_score, created_at, updated_at, tenant_id)
  VALUES (9521, 'M33 Promo T1', 'm33-promo-t1', 'PERCENTAGE', 'PERCENTAGE', 10, 'GLOBAL', '{}', 0, true, 0, now(), now(), 1),
         (9522, 'M33 Promo T2', 'm33-promo-t2', 'PERCENTAGE', 'PERCENTAGE', 15, 'GLOBAL', '{}', 0, true, 0, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('promotions seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO campaigns (id, name, segment, channel, notification_type, subject, status, sent_count, created_by, created_at, updated_at, tenant_id)
  VALUES (9531, 'M33 Camp T1', 'ALL_CUSTOMERS', 'IN_APP', 'PROMOTION', 'hello t1', 'DRAFT', 0, 9101, now(), now(), 1),
         (9532, 'M33 Camp T2', 'ALL_CUSTOMERS', 'IN_APP', 'PROMOTION', 'hello t2', 'DRAFT', 0, 9102, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('campaigns seed skipped:', e.message.slice(0, 90)));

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

const ownCoupons = `SELECT id FROM coupons WHERE created_by = 9101 ORDER BY id`;
const byCode = `SELECT id FROM coupons WHERE code = 'M33T1SAVE'`;
const flashes = `SELECT id FROM flash_sales WHERE id IN (9511, 9512) ORDER BY id`;
const promos = `SELECT id FROM promotions WHERE id IN (9521, 9522) ORDER BY id`;
const camps = `SELECT id FROM campaigns WHERE id IN (9531, 9532) ORDER BY id`;

let r = await asRole([ownCoupons], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN coupons', r[0].rows.length === 1, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

r = await asRole([byCode, flashes, promos]);
record('NULL-GUC read sees NO coupon/flash/promo rows (guardrail — public/by-code reads must use the platform context)',
  r[0].rows.length === 0 && r[1].rows.length === 0 && r[2].rows.length === 0,
  `code=${r[0].rows.length} flashes=${r[1].rows.length} promos=${r[2].rows.length}`);

r = await asRole([byCode, flashes, promos, camps], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' coupons + flash sales + promotions + campaigns',
  r[0].rows.length === 1 && r[1].rows.length === 2 && r[2].rows.length === 2 && r[3].rows.length === 2,
  `code=${r[0].rows.length} flashes=${r[1].rows.length} promos=${r[2].rows.length} camps=${r[3].rows.length}`);

await admin.query(`
  ALTER TABLE coupons FORCE ROW LEVEL SECURITY;
  ALTER TABLE coupon_usages FORCE ROW LEVEL SECURITY;
  ALTER TABLE flash_sales FORCE ROW LEVEL SECURITY;
  ALTER TABLE promotions FORCE ROW LEVEL SECURITY;
  ALTER TABLE promotion_usages FORCE ROW LEVEL SECURITY;
  ALTER TABLE campaigns FORCE ROW LEVEL SECURITY;
`);

r = await asRole([ownCoupons], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN coupons', r[0].rows.length === 1, `rows=${r[0].rows.length}`);

r = await asRole([byCode, flashes, promos, camps], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' promo-engine rows',
  r[0].rows.length === 1 && r[1].rows.length === 2 && r[2].rows.length === 2 && r[3].rows.length === 2,
  `code=${r[0].rows.length} flashes=${r[1].rows.length} promos=${r[2].rows.length} camps=${r[3].rows.length}`);

r = await asRole([`SELECT id FROM coupons WHERE created_by = 9101`], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 coupons under its own GUC', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([byCode, flashes, promos, camps]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r[0].rows.length === 0 && r[1].rows.length === 0 && r[2].rows.length === 0 && r[3].rows.length === 0,
  `code=${r[0].rows.length} flashes=${r[1].rows.length} promos=${r[2].rows.length} camps=${r[3].rows.length}`);

await admin.query(`
  ALTER TABLE coupons NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE coupon_usages NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE flash_sales NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE promotions NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE promotion_usages NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE campaigns NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`PROMO READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
