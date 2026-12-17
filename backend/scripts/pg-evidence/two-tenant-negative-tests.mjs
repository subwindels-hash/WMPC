#!/usr/bin/env node
// ============================================================
// WMPC — Two-Tenant RLS Negative Tests (staging evidence)
//
// Runs the RLS isolation evidence on a PostgreSQL instance
// (sandbox: embedded PostgreSQL 17; staging: same script).
//
// Mechanic mirrors backend/src/config/database.ts exactly:
//   BEGIN; SET LOCAL ROLE "wmpc_runtime"; SET LOCAL app.tenant_id='<id>';
//   ... statements ...; COMMIT;
//
// Coverage:
//   1. Read isolation (tenant 1 sees only tenant 1 rows) — 3 domains
//   2. Cross-tenant INSERT denied (WITH CHECK)
//   3. Cross-tenant UPDATE denied (0 rows)
//   4. Cross-tenant DELETE denied (0 rows)
//   5. NULL-tenant write denied
//   6. No-GUC session sees no tenant rows
//   7. SUPER_ADMIN platform-role bypass works
//   8. FORCE semantics: owner-connection bypass closed (phase-6 evidence)
//   9. Foundation-table FORCE: runtime role + GUC flow proven on FORCE
//  10. EXPLAIN: tenant index used under RLS
//  11. Backfill audit dry-run: zero legacy NULL-tenant rows on fresh DB
//
// Usage:
//   DATABASE_URL=postgresql://wmpc:wmpc_dev@host:5432/wmpc \
//     PG_ADMIN_URL=postgresql://postgres@host:5432/postgres \
//     node scripts/pg-evidence/two-tenant-negative-tests.mjs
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

const results = [];
function record(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

// ---------------------------------------------------------------
// Seed: two tenants with rows in core commerce, money, and chat
// domains. Runs as superuser (bypasses RLS incl. FORCE tables) —
// the same way staging bootstrap seeds reference data.
// ---------------------------------------------------------------
await admin.query('BEGIN');
await admin.query(`
  INSERT INTO tenants (id, name, slug, plan, status, settings, created_at, updated_at)
  VALUES (1, 'Tenant Alpha', 'alpha', 'PRO', 'ACTIVE', '{}', now(), now()),
         (2, 'Tenant Beta',  'beta',  'PRO', 'ACTIVE', '{}', now(), now())
  ON CONFLICT (id) DO NOTHING;
`);
await admin.query(`
  INSERT INTO roles (id, name, created_at, updated_at)
  VALUES (1, 'VENDOR', now(), now())
  ON CONFLICT (id) DO NOTHING;
`);
await admin.query(`
  INSERT INTO users (id, email, password_hash, first_name, last_name, role_id, account_status, email_verified, two_factor_enabled, created_at, updated_at, tenant_id)
  VALUES
    (1, 'alpha@example.com', 'x', 'Alpha', 'User', 1, 'ACTIVE', true, false, now(), now(), 1),
    (2, 'beta@example.com',  'x', 'Beta',  'User', 1, 'ACTIVE', true, false, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`);
await admin.query(`
  INSERT INTO products (id, vendor_id, name, slug, price, currency, status, stock, tags, average_rating, rating_count, sales_count, created_at, updated_at, product_type, tenant_id)
  VALUES
    (101, 1, 'Alpha Widget',   'alpha-widget',   100,  'NGN', 'ACTIVE', 10, '{}', 0, 0, 0, now(), now(), 'PHYSICAL', 1),
    (102, 1, 'Alpha Gadget',   'alpha-gadget',   200,  'NGN', 'ACTIVE', 10, '{}', 0, 0, 0, now(), now(), 'PHYSICAL', 1),
    (201, 2, 'Beta Widget',    'beta-widget',    300,  'NGN', 'ACTIVE', 10, '{}', 0, 0, 0, now(), now(), 'PHYSICAL', 2),
    (202, 2, 'Beta Gadget',    'beta-gadget',    400,  'NGN', 'ACTIVE', 10, '{}', 0, 0, 0, now(), now(), 'PHYSICAL', 2)
  ON CONFLICT (id) DO NOTHING;
`);
await admin.query(`
  INSERT INTO payment_intents (id, intent_key, amount, currency, payment_method, status, risk_level, routing_reasons, metadata, created_at, updated_at, tenant_id)
  VALUES
    (301, 'pi-alpha-1', 1000, 'NGN', 'CARD', 'PENDING', 'LOW', '{}', '{}', now(), now(), 1),
    (401, 'pi-beta-1',  2000, 'NGN', 'CARD', 'PENDING', 'LOW', '{}', '{}', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`);
await admin.query(`
  INSERT INTO conversations (id, type, created_at, updated_at, tenant_id)
  VALUES (501, 'SUPPORT', now(), now(), 1),
         (601, 'SUPPORT', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`);
await admin.query(`
  DO $$
  DECLARE
    r RECORD;
    seq TEXT;
    max_id BIGINT;
  BEGIN
    -- pg_get_serial_sequence must only run for relations that really have an
    -- id column: the planner may evaluate WHERE quals before the pg_attribute
    -- join, and the function raises instead of returning NULL for a missing
    -- column (crashed on public.identity_sequences, which has no id).
    FOR r IN
      SELECT c.relname AS tbl
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'id'
             AND NOT a.attisdropped AND a.attnum > 0
       WHERE n.nspname = 'public' AND c.relkind = 'r'
    LOOP
      seq := pg_get_serial_sequence(format('public.%I', r.tbl), 'id');
      CONTINUE WHEN seq IS NULL;
      EXECUTE format('SELECT MAX(id)::bigint FROM public.%I', r.tbl) INTO max_id;
      IF max_id IS NOT NULL AND max_id >= 1 THEN
        PERFORM setval(seq, max_id, true);
      END IF;
    END LOOP;
  END $$;
`);
await admin.query('COMMIT');

// wmpc (app connection role) needs membership in wmpc_runtime to SET LOCAL ROLE
await admin.query(`GRANT wmpc_runtime TO wmpc`).catch(() => {});

// ---------------------------------------------------------------
// Helper: run statements as wmpc_runtime under a tenant GUC
// ---------------------------------------------------------------
async function asTenant(tenantId, statements, opts = {}) {
  const c = new pg.Client({ connectionString: appUrl });
  await c.connect();
  try {
    await c.query('BEGIN');
    await c.query(`SET LOCAL ROLE "wmpc_runtime"`);
    if (tenantId !== null) await c.query(`SET LOCAL app.tenant_id = '${tenantId}'`);
    if (opts.platformRole) await c.query(`SET LOCAL app.platform_role = '${opts.platformRole}'`);
    const out = [];
    for (const s of statements) out.push(await c.query(s));
    await c.query('COMMIT');
    return out;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    await c.end();
  }
}

// 1. Read isolation — three domains
let r = await asTenant('1', [`SELECT id FROM products ORDER BY id`, `SELECT id FROM payment_intents ORDER BY id`, `SELECT id FROM conversations ORDER BY id`]);
record('T1 read isolation: products/payment_intents/conversations', JSON.stringify(r[0].rows.map(x=>x.id)) === '[101,102]' && JSON.stringify(r[1].rows.map(x=>x.id)) === '[301]' && JSON.stringify(r[2].rows.map(x=>x.id)) === '[501]', `products=[${r[0].rows.map(x=>x.id)}] intents=[${r[1].rows.map(x=>x.id)}] conv=[${r[2].rows.map(x=>x.id)}]`);

r = await asTenant('2', [`SELECT id FROM products ORDER BY id`]);
record('T2 read isolation: products', JSON.stringify(r[0].rows.map(x=>x.id)) === '[201,202]', `products=[${r[0].rows.map(x=>x.id)}]`);

// 2. Cross-tenant INSERT denied
try {
  await asTenant('1', [`INSERT INTO products (id, vendor_id, name, slug, price, currency, status, stock, tags, average_rating, rating_count, sales_count, created_at, updated_at, product_type, tenant_id) VALUES (999, 2, 'Sneak', 'sneak', 1, 'NGN', 'ACTIVE', 1, '{}', 0, 0, 0, now(), now(), 'PHYSICAL', 2)`]);
  record('T1 cross-tenant INSERT denied', false, 'insert with tenant_id=2 succeeded');
} catch (e) {
  record('T1 cross-tenant INSERT denied', /new row violates row-level security policy/.test(e.message), e.message.slice(0, 70));
}

// 3. Cross-tenant UPDATE denied (0 rows affected)
r = await asTenant('1', [`UPDATE products SET price = 999999 WHERE id = 201`]);
record('T1 cross-tenant UPDATE denied', r[0].rowCount === 0, `rowCount=${r[0].rowCount}`);

// 4. Cross-tenant DELETE denied (0 rows affected)
r = await asTenant('1', [`DELETE FROM products WHERE id = 201`]);
record('T1 cross-tenant DELETE denied', r[0].rowCount === 0, `rowCount=${r[0].rowCount}`);

// 5. NULL-tenant write denied
try {
  await asTenant('1', [`INSERT INTO products (id, vendor_id, name, slug, price, currency, status, stock, tags, average_rating, rating_count, sales_count, created_at, updated_at, product_type, tenant_id) VALUES (998, 1, 'NullRow', 'nullrow', 1, 'NGN', 'ACTIVE', 1, '{}', 0, 0, 0, now(), now(), 'PHYSICAL', NULL)`]);
  record('T1 NULL-tenant INSERT denied', false, 'insert with tenant_id=NULL succeeded');
} catch (e) {
  record('T1 NULL-tenant INSERT denied', /new row violates row-level security policy/.test(e.message), e.message.slice(0, 70));
}

// 6. No-GUC session sees no tenant rows
r = await asTenant(null, [`SELECT count(*)::int AS c FROM products`]);
record('No-GUC session reads zero tenant rows', r[0].rows[0].c === 0, `count=${r[0].rows[0].c}`);

// 7. SUPER_ADMIN bypass
r = await asTenant('1', [`SELECT count(*)::int AS c FROM products`], { platformRole: 'SUPER_ADMIN' });
record('SUPER_ADMIN platform role bypasses tenant scoping', r[0].rows[0].c === 4, `count=${r[0].rows[0].c}`);

// 8. FORCE semantics: owner-connection bypass closed (phase 6 evidence)
const owner = new pg.Client({ connectionString: appUrl });
await owner.connect();
// Remember whether products was ALREADY forced so the teardown can restore the
// real prior state. The teardown used to run an unconditional NO FORCE, which
// was harmless pre-cutover (products started ENABLE-only) but silently
// DOWNGRADED the table when this script was re-run after the phase-6 flip —
// the census then reported 647/648 forced and the "missing" table was one this
// very script had turned off.
const { rows: productsForceBefore } = await owner.query(
  `SELECT relforcerowsecurity AS forced FROM pg_class WHERE relname = 'products' AND relnamespace = 'public'::regnamespace`
);
const productsWasForced = productsForceBefore[0]?.forced === true;
await owner.query(`ALTER TABLE products FORCE ROW LEVEL SECURITY`);
r = await owner.query(`SELECT count(*)::int AS c FROM products`);
record('FORCE: owner connection w/o GUC reads zero rows (bypass closed)', r.rows[0].c === 0, `count=${r.rows[0].c}`);
r = await owner.query(`SELECT count(*)::int AS c FROM products WHERE tenant_id = 1`);
record('FORCE: owner connection w/o GUC zero rows even with WHERE clause', r.rows[0].c === 0, `count=${r.rows[0].c}`);
// owner + GUC (no role switch) — wmpc is a member of wmpc_runtime, so the
// policy applies to owner sessions too; with a GUC the owner sees its own rows
await owner.query('BEGIN');
await owner.query(`SET LOCAL app.tenant_id = '1'`);
r = await owner.query(`SELECT count(*)::int AS c FROM products`);
await owner.query('COMMIT');
record('FORCE: owner + GUC (membership in wmpc_runtime) reads own rows — policies apply to owner sessions via membership', r.rows[0].c === 2, `count=${r.rows[0].c}`);
// runtime role + GUC on FORCE table works
r = await asTenant('1', [`SELECT count(*)::int AS c FROM products`]);
record('FORCE: wmpc_runtime + GUC reads own rows on FORCE table', r[0].rows[0].c === 2, `count=${r[0].rows[0].c}`);
// cross-tenant write still denied under FORCE
try {
  await asTenant('1', [`INSERT INTO products (id, vendor_id, name, slug, price, currency, status, stock, tags, average_rating, rating_count, sales_count, created_at, updated_at, product_type, tenant_id) VALUES (997, 2, 'Sneak2', 'sneak2', 1, 'NGN', 'ACTIVE', 1, '{}', 0, 0, 0, now(), now(), 'PHYSICAL', 2)`]);
  record('FORCE: cross-tenant INSERT still denied', false, 'succeeded');
} catch (e) {
  record('FORCE: cross-tenant INSERT still denied', true, '');
}
if (!productsWasForced) await owner.query(`ALTER TABLE products NO FORCE ROW LEVEL SECURITY`);
await owner.end();

// 9. Foundation-table FORCE already live: runtime role + GUC flow proven
r = await asTenant('1', [`SELECT id FROM payment_intents`]);
record('Foundation FORCE table: wmpc_runtime + GUC reads own row', JSON.stringify(r[0].rows.map(x=>x.id)) === '[301]', `intents=[${r[0].rows.map(x=>x.id)}]`);
try {
  await asTenant('2', [`INSERT INTO payment_intents (id, intent_key, amount, currency, payment_method, status, risk_level, routing_reasons, metadata, created_at, updated_at, tenant_id) VALUES (998, 'pi-sneak', 1, 'NGN', 'CARD', 'PENDING', 'LOW', '{}', '{}', now(), now(), 1)`]);
  record('Foundation FORCE table: cross-tenant INSERT denied', false, 'succeeded');
} catch (e) {
  record('Foundation FORCE table: cross-tenant INSERT denied', /new row violates row-level security policy/.test(e.message), e.message.slice(0, 70));
}

// 10. EXPLAIN — tenant index used under RLS
r = await asTenant('1', [
  `EXPLAIN (FORMAT JSON) SELECT * FROM products WHERE tenant_id = 1`,
]);
const plan = JSON.stringify(r[0].rows[0]['QUERY PLAN']);
record('EXPLAIN: tenant_id index used for scoped read', /products_tenant_id_idx/.test(plan) || /Index Scan/.test(plan), plan.slice(0, 120));

// 11. Backfill audit dry-run — NULL-tenant rows on a fresh DB.
// Known platform-global seed rows (deliberate NULL tenant, super-admin/no-tenant
// visible only) are classified below; anything else is a finding.
const KNOWN_PLATFORM_NULL_TENANT = new Map([
  // 20260811041600_seed_marketplace_homepage_variant — 'WMPC Premium Marketplace'
  // RESOLVED 2026-08-12: homepages classified platform-global; storefront
  // read/write paths run under the explicit homepagePlatformContext()
  // (SUPER_ADMIN GUC) — see test 12 below + storefront.service.ts.
  ['homepages', 'platform seed row (premium marketplace homepage) — RESOLVED 2026-08-12: platform-global classification, storefront read/write paths platform-scoped (homepagePlatformContext)'],
  ['flight_airlines', 'deterministic platform reference inventory (Nigerian airline seed, 20260815040000_ng_services_completion) — platform-global like countries/states'],
  ['flight_routes', 'deterministic platform reference inventory (Nigerian route seed, 20260815040000_ng_services_completion) — platform-global like countries/states'],
  // Documentation portal seed (2026-08-16): platform-admin-managed content library.
  // Populated by seed-documentation-portal.ts under SUPER_ADMIN platform context.
  // Platform-wide reference data, no tenant binding — documented in PRODUCTION_READINESS.md §2.
  ['documentation_volumes', 'platform-admin-managed content library — documentation portal seed (16 volumes, platform-global reference data)'],
  ['documentation_pages', 'platform-admin-managed content library — documentation portal seed (77 documentation pages, platform-global reference data)'],
  // Added 2026-08-19: the DR restore drill writes these itself. Found by
  // running dr-restore-drill.mjs and this audit against the SAME database for
  // the first time — previously they were only ever run on separate ones, so
  // the drill's own bookkeeping was never classified. A database-wide backup
  // and a recovery drill are platform infrastructure events, not tenant data,
  // so NULL tenant_id is the correct classification (same posture as
  // homepages / flight reference inventory) rather than a backfill target.
  ['backup_records', 'platform infrastructure bookkeeping — whole-database backup events written by scripts/pg-evidence/dr-restore-drill.mjs (not tenant data)'],
  ['dr_drills', 'platform infrastructure bookkeeping — disaster-recovery drill runs written by scripts/pg-evidence/dr-restore-drill.mjs (not tenant data)'],
  // WMPC Gift Card Store reference catalog (20261024120000_gift_card_store +
  // 20261026120000_gift_card_fx_pricing): seeded under SUPER_ADMIN platform
  // context (`tenant_id IS NULL`) and read via platform-wide store queries.
  ['gift_card_products', 'platform seed row (WMPC-GIFT-CARD store product, 20261024120000_gift_card_store) — platform-global catalog reference'],
  ['gift_card_regions', 'deterministic platform reference inventory (20 country/currency gift-card regions, 20261024120000_gift_card_store) — platform-global like countries/states'],
  ['gift_card_denominations', 'deterministic platform reference inventory (multi-currency gift-card denomination ladder, 20261024120000_gift_card_store + 20261026120000_gift_card_fx_pricing) — platform-global catalog reference'],
  // NG-services reference inventory (20260815040000_ng_services_completion and
  // the tripgic seed that follows it): airports, airline profiles, suppliers,
  // supplier-airline links, markup rules and service configs are
  // platform-global reference data seeded with tenant_id IS NULL — same
  // classification as flight_airlines/flight_routes above.
  ['flight_airline_profiles', 'deterministic platform reference inventory (airline profile seed, 20260815040000_ng_services_completion) — platform-global like countries/states'],
  ['flight_airports', 'deterministic platform reference inventory (airport seed, 20260815040000_ng_services_completion) — platform-global like countries/states'],
  ['flight_markup_rules', 'deterministic platform reference inventory (airline markup seed, 20260815040000_ng_services_completion) — platform-global like countries/states'],
  ['flight_supplier_airlines', 'deterministic platform reference inventory (supplier-airline links, 20260815040000_ng_services_completion) — platform-global like countries/states'],
  ['flight_suppliers', 'deterministic platform reference inventory (supplier seed, 20260815040000_ng_services_completion) — platform-global like countries/states'],
  ['tripgic_service_configs', 'deterministic platform service-control configuration (20261101130000_tripgic_service_control) — platform-global service toggles'],
  // Visitor Intelligence (20261109120000_visitor_intelligence): the single
  // platform-scope tracking configuration row seeded with tenant_id IS NULL;
  // per-tenant overrides are created with a tenant binding on first write.
  ['visitor_tracking_configurations', 'platform-scope tracking configuration seed row (20261109120000_visitor_intelligence) — platform-global default config, tenant overrides carry tenant_id'],
  // Mandatory email verification (20261214130000_email_verification_message):
  // the platform-wide verification template seeded with tenant_id IS NULL and
  // read under the explicit platform emailTemplate context
  // (emailTemplate.service.ts — serviceIdentity 'emailTemplate.platform').
  ['email_templates', 'platform seed row (email_verification template, 20261214130000_email_verification_message) — platform-global mail template read via the emailTemplate.platform context'],
]);
const { rows: rlsTables } = await admin.query(
  `SELECT c.relname AS t FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname='public' AND c.relrowsecurity ORDER BY 1`,
);
const nullTenantByTable = [];
let nullTenantRows = 0;
for (const { t } of rlsTables) {
  // Platform-global RLS tables (e.g. global_logistics_*) have no tenant_id
  // column at all — pg_get_columns semantics: skip them rather than error.
  const col = await admin.query(
    `SELECT 1 FROM information_schema.columns
      WHERE table_schema='public' AND table_name=$1 AND column_name='tenant_id'`,
    [t],
  );
  if (col.rows.length === 0) continue;
  const q = await admin.query(`SELECT count(*)::int AS c FROM "${t}" WHERE tenant_id IS NULL`);
  if (q.rows[0].c > 0) {
    nullTenantByTable.push({ table: t, count: q.rows[0].c });
    nullTenantRows += q.rows[0].c;
  }
}
const unexplained = nullTenantByTable.filter((x) => !KNOWN_PLATFORM_NULL_TENANT.has(x.table));
record(
  'Backfill audit dry-run: NULL-tenant rows only in known platform-seed tables',
  unexplained.length === 0,
  `${rlsTables.length} tables scanned; ${nullTenantByTable.length} table(s) with NULL-tenant rows: ${JSON.stringify(nullTenantByTable)}`,
);
for (const x of nullTenantByTable) {
  if (KNOWN_PLATFORM_NULL_TENANT.has(x.table)) {
    console.log(`  NOTE  ${x.table}: ${KNOWN_PLATFORM_NULL_TENANT.get(x.table)}`);
  }
}

// 12. Homepages platform-global classification (evidence §4 finding 2 RESOLVED
// 2026-08-12): storefront homepage reads/writes run under an EXPLICIT
// platform context (SUPER_ADMIN GUC — homepagePlatformContext in
// storefront.service.ts) because the ambient request context (X-Tenant-ID)
// always wins inside getServiceContext. These assertions pin the RLS facts
// behind that decision: tenant-scoped sessions MUST NOT resolve NULL-tenant
// homepages directly, and the platform context MUST resolve the seed row.
r = await asTenant('1', [`SELECT count(*)::int AS c FROM homepages`]);
record('Homepages: tenant-scoped session sees 0 rows (platform-owned rows are not tenant-resolvable)', r[0].rows[0].c === 0, `count=${r[0].rows[0].c}`);
// The seed count is derived, not hardcoded: each homepage variant ships its own
// seed migration (6 as of HOMEPAGE 6 / Christmas), so a literal here goes stale
// every time a variant lands — it did exactly that, asserting 5 after the
// Christmas seed made it 6. What actually matters is that the platform context
// resolves EVERY platform-owned homepage while a tenant session resolves none,
// so compare against the true row count read as superuser.
const { rows: homepageTruth } = await admin.query('SELECT count(*)::int AS c FROM homepages WHERE tenant_id IS NULL');
r = await asTenant(null, [`SELECT count(*)::int AS c FROM homepages`], { platformRole: 'SUPER_ADMIN' });
record(
  'Homepages: platform context (SUPER_ADMIN GUC) resolves every NULL-tenant seed row',
  r[0].rows[0].c === homepageTruth[0].c && homepageTruth[0].c > 0,
  `platform-visible=${r[0].rows[0].c} of ${homepageTruth[0].c} platform-owned`,
);
r = await asTenant(null, [`SELECT id, name FROM homepages ORDER BY id`], { platformRole: 'SUPER_ADMIN' });
record('Homepages: platform read returns the WMPC Premium Marketplace seed', r[0].rows[0]?.name === 'WMPC Premium Marketplace', JSON.stringify(r[0].rows));

// ---------------------------------------------------------------
console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`TWO-TENANT NEGATIVE TESTS: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.error(failed.map((f) => `  FAIL ${f.name}`).join('\n'));
  process.exit(1);
}
await admin.end();
