#!/usr/bin/env node
// ============================================================
// WMPC — Animal Marketplace read-posture probe (module 38)
//
// Proves the animal-marketplace read posture against real PG:
//   1. Published listings + policy span the mall (product id / active flag).
//   2. Owner tenant sees own animal product + eligibility + policy.
//   3. NULL-GUC reads return zero. FORCE simulation on
//      animal_products / animal_policies / animal_seller_eligibility.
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
  DELETE FROM animal_seller_eligibility WHERE id IN (10021, 10022);
  DELETE FROM animal_policies WHERE id IN (10011, 10012);
  DELETE FROM animal_products WHERE id IN (9991, 9992);
  DELETE FROM products WHERE id IN (9981, 9982);
`);

await admin.query(`
  INSERT INTO products (id, vendor_id, name, slug, price, currency, status, stock, tags, average_rating, rating_count, sales_count, created_at, updated_at, product_type, tenant_id)
  VALUES (9981, 9101, 'M38 Goat T1', 'm38-goat-t1', 45000, 'NGN', 'ACTIVE', 4, '{}', 0, 0, 0, now(), now(), 'ANIMAL', 1),
         (9982, 9102, 'M38 Cattle T2', 'm38-cattle-t2', 180000, 'NGN', 'ACTIVE', 2, '{}', 0, 0, 0, now(), now(), 'ANIMAL', 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('products seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO animal_products (id, product_id, animal_category, species, quantity, pricing_unit, availability, fulfillment_options, required_documents, document_status, verification_status, created_at, updated_at, tenant_id)
  VALUES (9991, 9981, 'GOATS', 'Goat', 4, 'HEAD', 'AVAILABLE', '{VENDOR_PICKUP,CUSTOMER_PICKUP}', '{}', 'VENDOR_PROVIDED', 'NOT_SUBMITTED', now(), now(), 1),
         (9992, 9982, 'CATTLE', 'Cattle', 2, 'HEAD', 'AVAILABLE', '{VENDOR_PICKUP,CUSTOMER_PICKUP}', '{}', 'VENDOR_PROVIDED', 'NOT_SUBMITTED', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('animal products seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO animal_policies (id, is_active, require_approval, require_documentation, require_seller_verification, allowed_categories, restricted_categories, prohibited_categories, allowed_countries, restricted_countries, allowed_states, restricted_states, allowed_cities, restricted_cities, pickup_only_regions, delivery_enabled_regions, fulfillment_methods, created_at, updated_at, tenant_id)
  VALUES (10011, true, true, false, true, '{}', '{}', '{}', '{}', '{}', '{}', '{}', '{}', '{}', '{}', '{}', '{VENDOR_PICKUP,CUSTOMER_PICKUP}', now(), now(), 1),
         (10012, true, true, false, true, '{}', '{}', '{}', '{}', '{}', '{}', '{}', '{}', '{}', '{}', '{}', '{VENDOR_PICKUP,CUSTOMER_PICKUP}', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('policies seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO animal_seller_eligibility (id, vendor_id, status, requested_categories, allowed_categories, restricted_categories, created_at, updated_at, tenant_id)
  VALUES (10021, 9101, 'APPROVED', '{GOATS}', '{GOATS}', '{}', now(), now(), 1),
         (10022, 9102, 'APPROVED', '{CATTLE}', '{CATTLE}', '{}', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('eligibility seed skipped:', e.message.slice(0, 90)));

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

const ownListings = `SELECT id FROM animal_products WHERE id IN (9991, 9992) ORDER BY id`;
const ownPolicy = `SELECT id FROM animal_policies WHERE is_active = true AND id IN (10011, 10012) ORDER BY id`;
const ownElig = `SELECT id FROM animal_seller_eligibility WHERE vendor_id = 9101 ORDER BY id`;
const listingById = `SELECT id FROM animal_products WHERE product_id = 9981`;

let r = await asRole([ownListings, ownPolicy, ownElig], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN animal listing + policy + eligibility',
  r[0].rows.length === 1 && r[0].rows[0].id === 9991
    && r[1].rows.length === 1 && r[1].rows[0].id === 10011
    && r[2].rows.length === 1 && r[2].rows[0].id === 10021,
  `listings=${JSON.stringify(r[0].rows.map((x) => x.id))} policy=${JSON.stringify(r[1].rows.map((x) => x.id))} elig=${JSON.stringify(r[2].rows.map((x) => x.id))}`);

r = await asRole([ownListings, ownPolicy, ownElig, listingById]);
record('NULL-GUC read sees NO animal listing/policy/eligibility rows (guardrail — public catalog/policy/checkout must use the platform context)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

r = await asRole([ownListings, ownPolicy, listingById], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' listings + policies + by-id listing',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 1 && r[2].rows[0].id === 9991,
  `listings=${r[0].rows.length} policies=${r[1].rows.length} byId=${r[2].rows.length}`);

await admin.query(`
  ALTER TABLE animal_products FORCE ROW LEVEL SECURITY;
  ALTER TABLE animal_policies FORCE ROW LEVEL SECURITY;
  ALTER TABLE animal_seller_eligibility FORCE ROW LEVEL SECURITY;
`);

r = await asRole([ownListings, ownPolicy, ownElig], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN animal listing + policy + eligibility',
  r[0].rows.length === 1 && r[1].rows.length === 1 && r[2].rows.length === 1,
  `listings=${r[0].rows.length} policy=${r[1].rows.length} elig=${r[2].rows.length}`);

r = await asRole([ownListings, ownPolicy], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' listings + policies',
  r[0].rows.length === 2 && r[1].rows.length === 2,
  `listings=${r[0].rows.length} policies=${r[1].rows.length}`);

r = await asRole([`SELECT id FROM animal_products WHERE id = 9991`, `SELECT id FROM animal_policies WHERE id = 10011`], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 animal listing/policy under its own GUC',
  r[0].rows.length === 0 && r[1].rows.length === 0,
  `listing=${r[0].rows.length} policy=${r[1].rows.length}`);

r = await asRole([ownListings, ownPolicy, ownElig, listingById]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

await admin.query(`
  ALTER TABLE animal_products NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE animal_policies NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE animal_seller_eligibility NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`ANIMAL READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
