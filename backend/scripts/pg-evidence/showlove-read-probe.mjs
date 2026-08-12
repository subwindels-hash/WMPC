#!/usr/bin/env node
// ============================================================
// WMPC — Show Love read-posture probe (module 36)
//
// Proves the show-love read posture against real PG:
//   1. Received gifts are the user's OWN data.
//   2. Product like counts + vendor follower counts span the mall.
//   3. NULL-GUC reads return zero. FORCE simulation on
//      product_likes / vendor_follows / show_love_payments.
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
  DELETE FROM show_love_payments WHERE id IN (9761, 9762);
  DELETE FROM vendor_follows WHERE id IN (9751, 9752);
  DELETE FROM product_likes WHERE id IN (9741, 9742);
  DELETE FROM products WHERE id IN (9731, 9732);
`);

await admin.query(`
  INSERT INTO products (id, vendor_id, name, slug, price, currency, status, stock, tags, average_rating, rating_count, sales_count, created_at, updated_at, product_type, tenant_id)
  VALUES (9731, 9101, 'M36 Love T1', 'm36-love-t1', 800, 'NGN', 'ACTIVE', 5, '{}', 0, 0, 0, now(), now(), 'PHYSICAL', 1),
         (9732, 9102, 'M36 Love T2', 'm36-love-t2', 900, 'NGN', 'ACTIVE', 5, '{}', 0, 0, 0, now(), now(), 'PHYSICAL', 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('products seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO product_likes (id, user_id, product_id, created_at, tenant_id)
  VALUES (9741, 9101, 9731, now(), 1),
         (9742, 9102, 9732, now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('likes seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO vendor_follows (id, user_id, vendor_id, created_at, tenant_id)
  VALUES (9751, 9101, 9101, now(), 1),
         (9752, 9102, 9102, now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('follows seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO show_love_payments (id, from_user_id, to_user_id, product_id, amount, message, wallet_ref, created_at, tenant_id)
  VALUES (9761, 9102, 9101, 9731, 200, 'love t1', 'M36-LOVE-T1', now(), 1),
         (9762, 9101, 9102, 9732, 300, 'love t2', 'M36-LOVE-T2', now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('gifts seed skipped:', e.message.slice(0, 90)));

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

const ownGifts = `SELECT id FROM show_love_payments WHERE to_user_id = 9101 ORDER BY id`;
const likes = `SELECT id FROM product_likes WHERE id IN (9741, 9742) ORDER BY id`;
const follows = `SELECT id FROM vendor_follows WHERE id IN (9751, 9752) ORDER BY id`;

let r = await asRole([ownGifts], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN received gifts',
  r[0].rows.length === 1 && r[0].rows[0].id === 9761,
  `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

r = await asRole([ownGifts, likes, follows]);
record('NULL-GUC read sees NO gift/like/follow rows (guardrail — inbox reads must use record-derived tenant; public counts must use the platform context)',
  r[0].rows.length === 0 && r[1].rows.length === 0 && r[2].rows.length === 0,
  `gifts=${r[0].rows.length} likes=${r[1].rows.length} follows=${r[2].rows.length}`);

r = await asRole([likes, follows, ownGifts], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' likes + follows + gifts',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 1,
  `likes=${r[0].rows.length} follows=${r[1].rows.length} gifts=${r[2].rows.length}`);

await admin.query(`
  ALTER TABLE product_likes FORCE ROW LEVEL SECURITY;
  ALTER TABLE vendor_follows FORCE ROW LEVEL SECURITY;
  ALTER TABLE show_love_payments FORCE ROW LEVEL SECURITY;
`);

r = await asRole([ownGifts], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN received gifts', r[0].rows.length === 1, `rows=${r[0].rows.length}`);

r = await asRole([likes, follows], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' likes + follows',
  r[0].rows.length === 2 && r[1].rows.length === 2,
  `likes=${r[0].rows.length} follows=${r[1].rows.length}`);

r = await asRole([`SELECT id FROM show_love_payments WHERE to_user_id = 9101`], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 received gifts under its own GUC', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([ownGifts, likes, follows]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r[0].rows.length === 0 && r[1].rows.length === 0 && r[2].rows.length === 0,
  `gifts=${r[0].rows.length} likes=${r[1].rows.length} follows=${r[2].rows.length}`);

await admin.query(`
  ALTER TABLE product_likes NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE vendor_follows NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE show_love_payments NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`SHOW LOVE READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
