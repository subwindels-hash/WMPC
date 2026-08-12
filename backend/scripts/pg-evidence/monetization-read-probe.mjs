#!/usr/bin/env node
// ============================================================
// WMPC — Monetization read-posture probe (module 53)
//
// Proves the monetization read posture against real PG:
//   1. Owner tenant context reads its OWN featured placement + banner.
//   2. Public featured/banner catalogs span tenants (platform).
//   3. NULL-GUC reads return zero. FORCE simulation on
//      featured_placements / banner_ads / api_monetizations.
//      Foundation FORCE tables are NEVER NO FORCE'd.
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
  DELETE FROM featured_placements WHERE id IN (10561, 10562);
  DELETE FROM banner_ads WHERE id IN (10581, 10582);
  DELETE FROM api_monetizations WHERE id IN (10591, 10592);
  DELETE FROM api_gateways WHERE id IN (10601, 10602);
  DELETE FROM products WHERE id IN (10571, 10572);
`);

await admin.query(`
  INSERT INTO products (id, vendor_id, name, slug, price, currency, status, stock, created_at, updated_at, tenant_id)
  VALUES (10571, 9101, 'M53 featured T1', 'm53-feat-t1', 1000, 'NGN', 'ACTIVE', 1, now(), now(), 1),
         (10572, 9102, 'M53 featured T2', 'm53-feat-t2', 2000, 'NGN', 'ACTIVE', 1, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('products seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO featured_placements (id, product_id, vendor_id, slot, start_at, end_at, paid_amount, is_active, created_at, updated_at, tenant_id)
  VALUES (10561, 10571, 9101, 'HOMEPAGE', now() - interval '1 day', now() + interval '7 day', 1000, true, now(), now(), 1),
         (10562, 10572, 9102, 'HOMEPAGE', now() - interval '1 day', now() + interval '7 day', 2000, true, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('featured seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO banner_ads (id, title, image_url, target_url, placement, start_at, end_at, is_active, created_at, updated_at, tenant_id)
  VALUES (10581, 'm53-ban-t1', 'https://example.com/t1.jpg', 'https://example.com/t1', 'STOREFRONT_TOP', now() - interval '1 day', now() + interval '7 day', true, now(), now(), 1),
         (10582, 'm53-ban-t2', 'https://example.com/t2.jpg', 'https://example.com/t2', 'STOREFRONT_TOP', now() - interval '1 day', now() + interval '7 day', true, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('banners seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO api_gateways (id, name, endpoint, target_service, config, is_active, created_at, tenant_id)
  VALUES (10601, 'm53-gw-t1', 'https://example.com/gw1', 'catalog', '{}'::jsonb, true, now(), 1),
         (10602, 'm53-gw-t2', 'https://example.com/gw2', 'catalog', '{}'::jsonb, true, now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('gateways seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO api_monetizations (id, api_id, pricing_model, price, currency, created_at, tenant_id)
  VALUES (10591, 10601, 'free', 0, 'NGN', now(), 1),
         (10592, 10602, 'paid', 500, 'NGN', now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('api monetization seed skipped:', e.message.slice(0, 90)));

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

const ownFt = `SELECT id FROM featured_placements WHERE id IN (10561, 10562) AND tenant_id = 1 ORDER BY id`;
const ownBn = `SELECT id FROM banner_ads WHERE id IN (10581, 10582) AND tenant_id = 1 ORDER BY id`;
const ownApi = `SELECT id FROM api_monetizations WHERE id IN (10591, 10592) AND tenant_id = 1 ORDER BY id`;
const allFt = `SELECT id FROM featured_placements WHERE id IN (10561, 10562) ORDER BY id`;
const allBn = `SELECT id FROM banner_ads WHERE id IN (10581, 10582) ORDER BY id`;
const allApi = `SELECT id FROM api_monetizations WHERE id IN (10591, 10592) ORDER BY id`;
const liveFt = `SELECT id FROM featured_placements WHERE is_active = true AND id IN (10561, 10562) ORDER BY id`;

let r = await asRole([ownFt, ownBn, ownApi], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN featured placement + banner + api pricing',
  r[0].rows.length === 1 && r[0].rows[0].id === 10561
    && r[1].rows.length === 1 && r[1].rows[0].id === 10581
    && r[2].rows.length === 1 && r[2].rows[0].id === 10591,
  `ft=${JSON.stringify(r[0].rows.map((x) => x.id))} bn=${JSON.stringify(r[1].rows.map((x) => x.id))} api=${JSON.stringify(r[2].rows.map((x) => x.id))}`);

r = await asRole([ownFt, ownBn, allFt, liveFt, allApi]);
record('NULL-GUC read sees NO monetization rows (guardrail — public featured/banner/API catalogs must use the platform context)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

r = await asRole([allFt, liveFt, allBn, allApi], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' featured + live bar + banners + api pricing',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 2 && r[3].rows.length === 2,
  `ft=${r[0].rows.length} live=${r[1].rows.length} bn=${r[2].rows.length} api=${r[3].rows.length}`);

await admin.query(`
  ALTER TABLE featured_placements FORCE ROW LEVEL SECURITY;
  ALTER TABLE banner_ads FORCE ROW LEVEL SECURITY;
  ALTER TABLE api_monetizations FORCE ROW LEVEL SECURITY;
`);

r = await asRole([ownFt, ownBn, ownApi], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN featured + banner + api pricing',
  r[0].rows.length === 1 && r[1].rows.length === 1 && r[2].rows.length === 1,
  `ft=${r[0].rows.length} bn=${r[1].rows.length} api=${r[2].rows.length}`);

r = await asRole([allFt, liveFt, allBn, allApi], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' featured + banners + api pricing',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 2 && r[3].rows.length === 2,
  `ft=${r[0].rows.length} live=${r[1].rows.length} bn=${r[2].rows.length} api=${r[3].rows.length}`);

r = await asRole([ownFt, ownBn], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 featured/banner under its own GUC',
  r[0].rows.length === 0 && r[1].rows.length === 0,
  `ft=${r[0].rows.length} bn=${r[1].rows.length}`);

r = await asRole([ownFt, ownBn, allFt, liveFt, allApi]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

await admin.query(`
  ALTER TABLE featured_placements NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE banner_ads NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE api_monetizations NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`MONETIZATION READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
