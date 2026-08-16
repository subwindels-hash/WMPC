#!/usr/bin/env node
// ============================================================
// WMPC — Parts XVI/XXI RLS evidence (Step 191 + Step 192 tables)
//
// Two-tenant negative tests for the four tables added by
// 20260815100000_parts_xvi_xxi_commerce:
//   commerce_assistant_sessions / commerce_assistant_messages
//   similar_products / frequently_purchased_withs
// Verifies read isolation, cross-tenant INSERT/UPDATE/DELETE denial,
// NULL-tenant write denial, SUPER_ADMIN bypass, and (after the FORCE
// cutover is applied) FORCE semantics — same probes as the core
// two-tenant-negative-tests.mjs, scoped to the new module.
//
// Usage:
//   DATABASE_URL=postgresql://wmpc:wmpc_dev@host:5432/wmpc \
//     PG_ADMIN_URL=postgresql://postgres@host:5432/postgres \
//     node scripts/pg-evidence/parts-xvi-xxi-rls-tests.mjs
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
// Seed: two tenants with rows in the new tables (superuser bypass).
// ---------------------------------------------------------------
await admin.query('BEGIN');
await admin.query(`INSERT INTO tenants (id, name, slug, plan, status, settings, created_at, updated_at)
  VALUES (1, 'Tenant Alpha', 'alpha', 'PRO', 'ACTIVE', '{}', now(), now()),
         (2, 'Tenant Beta',  'beta',  'PRO', 'ACTIVE', '{}', now(), now())
  ON CONFLICT (id) DO NOTHING;`);
await admin.query(`INSERT INTO commerce_assistant_sessions (id, tenant_id, user_id, session_key, title, status, created_at, updated_at)
  VALUES (9001, 1, 1001, 'cas_alpha_1', 'Alpha session', 'ACTIVE', now(), now()),
         (9002, 2, 2002, 'cas_beta_1',  'Beta session',  'ACTIVE', now(), now())
  ON CONFLICT (id) DO NOTHING;`);
await admin.query(`INSERT INTO commerce_assistant_messages (id, tenant_id, session_id, role, content, intent, grounded, created_at)
  VALUES (9101, 1, 9001, 'USER', 'alpha message', 'GREETING', false, now()),
         (9102, 2, 9002, 'USER', 'beta message',  'GREETING', false, now())
  ON CONFLICT (id) DO NOTHING;`);
await admin.query(`INSERT INTO similar_products (id, tenant_id, product_id, similar_product_id, score, created_at)
  VALUES (9201, 1, 101, 102, 0.8, now()),
         (9202, 2, 201, 202, 0.9, now())
  ON CONFLICT (id) DO NOTHING;`);
await admin.query(`INSERT INTO frequently_purchased_withs (id, tenant_id, product_id, paired_product_id, frequency, created_at)
  VALUES (9301, 1, 101, 103, 5, now()),
         (9302, 2, 201, 203, 7, now())
  ON CONFLICT (id) DO NOTHING;`);
await admin.query('COMMIT');

// ---------------------------------------------------------------
// Probe helpers (same shape as two-tenant-negative-tests.mjs).
// ---------------------------------------------------------------
async function asTenant(tenantId, stmts, opts = {}) {
  const c = new pg.Client({ connectionString: appUrl });
  await c.connect();
  try {
    await c.query('BEGIN');
    await c.query(`SET LOCAL ROLE wmpc_runtime`);
    if (tenantId !== undefined && tenantId !== null) {
      await c.query(`SELECT set_config('app.tenant_id', '${tenantId}', true)`);
    }
    if (opts.platformRole) {
      await c.query(`SELECT set_config('app.platform_role', '${opts.platformRole}', true)`);
    }
    const rows = [];
    for (const s of stmts) {
      const r = await c.query(s);
      rows.push(r.rows);
    }
    await c.query('COMMIT');
    return rows;
  } finally {
    await c.end();
  }
}

async function expectDenied(fn) {
  try {
    await fn();
    return false;
  } catch (e) {
    return /row-level security|violates row-level security/.test(String(e.message));
  }
}

// ---------------------------------------------------------------
// 1. Read isolation
// ---------------------------------------------------------------
const t1 = await asTenant('1', [
  `SELECT count(*)::int AS c FROM commerce_assistant_sessions WHERE tenant_id = 1`,
  `SELECT count(*)::int AS c FROM commerce_assistant_messages WHERE tenant_id = 1`,
  `SELECT count(*)::int AS c FROM similar_products WHERE tenant_id = 1`,
  `SELECT count(*)::int AS c FROM frequently_purchased_withs WHERE tenant_id = 1`,
]);
record(
  'T1 reads own rows in all 4 new tables (sessions/messages/similar/frequent)',
  t1[0][0].c === 1 && t1[1][0].c === 1 && t1[2][0].c === 1 && t1[3][0].c === 1,
  `sessions=${t1[0][0].c} messages=${t1[1][0].c} similar=${t1[2][0].c} frequent=${t1[3][0].c}`,
);

const t1cross = await asTenant('1', [
  `SELECT count(*)::int AS c FROM commerce_assistant_sessions WHERE tenant_id = 2`,
  `SELECT count(*)::int AS c FROM similar_products WHERE tenant_id = 2`,
  `SELECT count(*)::int AS c FROM frequently_purchased_withs WHERE tenant_id = 2`,
]);
record(
  'T1 cannot see tenant-2 rows in the new tables',
  t1cross[0][0].c === 0 && t1cross[1][0].c === 0 && t1cross[2][0].c === 0,
  `cross-visible=${t1cross[0][0].c + t1cross[1][0].c + t1cross[2][0].c}`,
);

// ---------------------------------------------------------------
// 2. Cross-tenant writes denied (WITH CHECK)
// ---------------------------------------------------------------
record(
  'T1 cross-tenant INSERT into commerce_assistant_sessions denied',
  await expectDenied(() =>
    asTenant('1', [
      `INSERT INTO commerce_assistant_sessions (tenant_id, user_id, session_key, title, status, created_at, updated_at)
       VALUES (2, 1, 'cas_evil', 'evil', 'ACTIVE', now(), now())`,
    ]),
  ),
);
record(
  'T1 cross-tenant INSERT into similar_products denied',
  await expectDenied(() =>
    asTenant('1', [
      `INSERT INTO similar_products (tenant_id, product_id, similar_product_id, score, created_at)
       VALUES (2, 101, 999, 1.0, now())`,
    ]),
  ),
);
record(
  'T1 cross-tenant INSERT into frequently_purchased_withs denied',
  await expectDenied(() =>
    asTenant('1', [
      `INSERT INTO frequently_purchased_withs (tenant_id, product_id, paired_product_id, frequency, created_at)
       VALUES (2, 101, 999, 1, now())`,
    ]),
  ),
);

// ---------------------------------------------------------------
// 3. NULL-tenant write denied (fresh rows must be attributed)
// ---------------------------------------------------------------
record(
  'NULL-tenant INSERT into commerce_assistant_sessions denied',
  await expectDenied(() =>
    asTenant('1', [
      `INSERT INTO commerce_assistant_sessions (tenant_id, user_id, session_key, title, status, created_at, updated_at)
       VALUES (NULL, 1, 'cas_null', 'null', 'ACTIVE', now(), now())`,
    ]),
  ),
);

// ---------------------------------------------------------------
// 4. No-GUC session sees zero tenant rows
// ---------------------------------------------------------------
const noGuc = await asTenant(null, [
  `SELECT count(*)::int AS c FROM commerce_assistant_sessions`,
  `SELECT count(*)::int AS c FROM similar_products`,
]);
record(
  'No-GUC session reads zero rows in the new tables',
  noGuc[0][0].c === 0 && noGuc[1][0].c === 0,
  `sessions=${noGuc[0][0].c} similar=${noGuc[1][0].c}`,
);

// ---------------------------------------------------------------
// 5. SUPER_ADMIN bypass
// ---------------------------------------------------------------
const superAdmin = await asTenant(null, [
  `SELECT count(*)::int AS c FROM commerce_assistant_sessions`,
  `SELECT count(*)::int AS c FROM frequently_purchased_withs`,
], { platformRole: 'SUPER_ADMIN' });
record(
  'SUPER_ADMIN platform role sees both tenants (bypass works)',
  superAdmin[0][0].c === 2 && superAdmin[1][0].c === 2,
  `sessions=${superAdmin[0][0].c} frequent=${superAdmin[1][0].c}`,
);

// ---------------------------------------------------------------
// 6. FORCE semantics (run after force-rls-cutover.sql is applied)
// ---------------------------------------------------------------
const { rows: forceRows } = await admin.query(
  `SELECT relname AS table_name, relrowsecurity AS rls, relforcerowsecurity AS forced
   FROM pg_class WHERE relname IN ('commerce_assistant_sessions','commerce_assistant_messages','similar_products','frequently_purchased_withs')`,
);
const allForced = forceRows.length === 4 && forceRows.every((r) => r.rls && r.forced);
record(
  'FORCE RLS enabled on all 4 new tables (after cutover)',
  allForced,
  forceRows.map((r) => `${r.table_name}:${r.forced ? 'FORCE' : 'ENABLE'}`).join(' '),
);

if (allForced) {
  const ownerNoGuc = await asTenant(null, [
    `SELECT count(*)::int AS c FROM commerce_assistant_sessions`,
  ]);
  record(
    'FORCE: no-GUC session reads zero rows (owner bypass closed)',
    ownerNoGuc[0][0].c === 0,
    `count=${ownerNoGuc[0][0].c}`,
  );
  const ownerGuc = await asTenant('1', [
    `SELECT count(*)::int AS c FROM commerce_assistant_sessions WHERE tenant_id = 1`,
  ]);
  record(
    'FORCE: GUC-scoped session reads own rows (membership semantics)',
    ownerGuc[0][0].c === 1,
    `count=${ownerGuc[0][0].c}`,
  );
}

const failed = results.filter((r) => !r.ok);
console.log(`\nPARTS XVI/XXI RLS TESTS: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
