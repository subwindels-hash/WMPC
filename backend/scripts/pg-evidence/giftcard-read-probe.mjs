#!/usr/bin/env node
// ============================================================
// WMPC — Gift Cards read-posture probe (module 27)
//
// Proves the gift-card read posture against real PG:
//   1. Templates + marketplace listings are PUBLIC mall data:
//      platform context (SUPER_ADMIN GUC) sees every tenant's
//      active designs; a NULL GUC returns zero rows.
//   2. validateCheckoutGiftCard is a by-code lookup: the code
//      is the credential, so the platform context resolves any
//      tenant's card.
//   3. Admin/merchant consoles (cards, sessions, settlements)
//      are PLATFORM-wide.
//   4. FORCE simulation on gift_cards / gift_card_templates /
//      gift_card_listings / gift_card_redemptions /
//      external_payment_sessions / merchant_settlements.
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
  DELETE FROM merchant_settlements WHERE id IN (9951, 9952);
  DELETE FROM external_payment_sessions WHERE id IN (9941, 9942);
  DELETE FROM gift_card_redemptions WHERE id IN (9971, 9972);
  DELETE FROM gift_card_listings WHERE id IN (9931, 9932);
  DELETE FROM gift_cards WHERE id IN (9921, 9922);
  DELETE FROM gift_card_templates WHERE id IN (9911, 9912);
`);

await admin.query(`
  INSERT INTO gift_card_templates (id, name, slug, design, denominations, currency, is_active, created_at, tenant_id)
  VALUES (9911, 'M27 T1', 'm27-t1', '{}', '[1000]', 'NGN', true, now(), 1),
         (9912, 'M27 T2', 'm27-t2', '{}', '[2000]', 'NGN', true, now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('templates seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO gift_cards (id, code, template_id, amount, currency, status, created_at, tenant_id)
  VALUES (9921, 'WMPC-M27-T1', 9911, 5000, 'NGN', 'ACTIVE', now(), 1),
         (9922, 'WMPC-M27-T2', 9912, 8000, 'NGN', 'ACTIVE', now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('cards seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO gift_card_listings (id, template_id, title, price, stock, is_active, created_at, tenant_id)
  VALUES (9931, 9911, 'T1 listing', 5000, 10, true, now(), 1),
         (9932, 9912, 'T2 listing', 8000, 5, true, now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('listings seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO gift_card_redemptions (id, card_id, user_id, amount, balance_after, status, created_at, tenant_id)
  VALUES (9971, 9921, 9101, 500, 4500, 'COMPLETED', now(), 1),
         (9972, 9922, 9102, 800, 7200, 'COMPLETED', now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('redemptions seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO external_payment_sessions (id, merchant_id, merchant_reference, idempotency_key, gift_card_id, amount, currency, status, created_at, updated_at, tenant_id)
  VALUES (9941, 9101, 'M27-REF-1', 'm27-idem-1', 9921, 1500, 'NGN', 'CAPTURED', now(), now(), 1),
         (9942, 9102, 'M27-REF-2', 'm27-idem-2', 9922, 2500, 'NGN', 'CAPTURED', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('sessions seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO merchant_settlements (id, merchant_id, session_id, reference, gross_amount, wmpc_fee, net_amount, currency, status, created_at, tenant_id)
  VALUES (9951, 9101, 9941, 'SET-M27-1', 1500, 30, 1470, 'NGN', 'PENDING', now(), 1),
         (9952, 9102, 9942, 'SET-M27-2', 2500, 50, 2450, 'NGN', 'PENDING', now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('settlements seed skipped:', e.message.slice(0, 90)));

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

const byCode = `SELECT id FROM gift_cards WHERE code = 'WMPC-M27-T1'`;
const templates = `SELECT id FROM gift_card_templates WHERE is_active = true AND id IN (9911, 9912) ORDER BY id`;
const listings = `SELECT id FROM gift_card_listings WHERE is_active = true AND id IN (9931, 9932) ORDER BY id`;
const cards = `SELECT id FROM gift_cards WHERE id IN (9921, 9922) ORDER BY id`;
const sessions = `SELECT id FROM external_payment_sessions WHERE id IN (9941, 9942) ORDER BY id`;
const settlements = `SELECT id FROM merchant_settlements WHERE id IN (9951, 9952) ORDER BY id`;

let r = await asRole([byCode, templates], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN card by code + template',
  r[0].rows.length === 1 && r[1].rows.length === 1,
  `card=${JSON.stringify(r[0].rows.map((x) => x.id))} templates=${r[1].rows.length}`);

r = await asRole([byCode]);
record('NULL-GUC read sees NO gift card (guardrail — by-code checkout must use the platform context)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([templates, listings, cards, sessions, settlements], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' templates + listings + cards + sessions + settlements (mall + admin console)',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 2 && r[3].rows.length === 2 && r[4].rows.length === 2,
  `templates=${r[0].rows.length} listings=${r[1].rows.length} cards=${r[2].rows.length} sessions=${r[3].rows.length} settlements=${r[4].rows.length}`);

await admin.query(`
  ALTER TABLE gift_card_templates FORCE ROW LEVEL SECURITY;
  ALTER TABLE gift_cards FORCE ROW LEVEL SECURITY;
  ALTER TABLE gift_card_listings FORCE ROW LEVEL SECURITY;
  ALTER TABLE gift_card_redemptions FORCE ROW LEVEL SECURITY;
  ALTER TABLE external_payment_sessions FORCE ROW LEVEL SECURITY;
  ALTER TABLE merchant_settlements FORCE ROW LEVEL SECURITY;
`);

r = await asRole([byCode, templates], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN card by code + template',
  r[0].rows.length === 1 && r[1].rows.length === 1,
  `card=${r[0].rows.length} templates=${r[1].rows.length}`);

r = await asRole([templates, cards, sessions, settlements], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' templates + cards + sessions + settlements',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 2 && r[3].rows.length === 2,
  `templates=${r[0].rows.length} cards=${r[1].rows.length} sessions=${r[2].rows.length} settlements=${r[3].rows.length}`);

r = await asRole([byCode], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 card under its own GUC', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([byCode, templates, sessions]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r[0].rows.length === 0 && r[1].rows.length === 0 && r[2].rows.length === 0,
  `cards=${r[0].rows.length} templates=${r[1].rows.length} sessions=${r[2].rows.length}`);

await admin.query(`
  ALTER TABLE gift_card_templates NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE gift_cards NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE gift_card_listings NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE gift_card_redemptions NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE external_payment_sessions NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE merchant_settlements NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`GIFTCARD READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
