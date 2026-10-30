#!/usr/bin/env node
/**
 * WMPC — Marketplace RFQ two-tenant negative tests (real PostgreSQL).
 *
 * Seeds marketplace_rfqs + marketplace_rfq_quotes for tenants 1 & 2, then
 * exercises the exact runtime mechanism (SET LOCAL ROLE wmpc_runtime +
 * app.tenant_id GUC) on the FORCE-RLS database:
 *   read isolation, cross-tenant INSERT/UPDATE/DELETE denial, NULL-tenant
 *   INSERT denial, no-GUC zero rows (FORCE), SUPER_ADMIN bypass, and the
 *   (rfq_id, vendor_id) one-quote-per-vendor unique constraint.
 *
 * Usage:
 *   DATABASE_URL=postgresql://wmpc:...@host/wmpc PG_ADMIN_URL=postgresql://postgres:...@host/wmpc \
 *     node scripts/pg-evidence/rfq-negative-tests.mjs
 */
import pg from 'pg';

const appUrl = process.env.DATABASE_URL;
const adminUrl = process.env.PG_ADMIN_URL;
if (!appUrl || !adminUrl) {
  console.error('DATABASE_URL and PG_ADMIN_URL are required');
  process.exit(1);
}

let passed = 0;
let failed = 0;
function record(name, ok, detail = '') {
  if (ok) { passed++; console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`); }
  else { failed++; console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`); }
}

const admin = new pg.Client({ connectionString: adminUrl });
await admin.connect();

// Seed RFQ rows as superuser (bypasses RLS incl. FORCE).
await admin.query('BEGIN');
await admin.query(`
  INSERT INTO users (id, email, password_hash, first_name, last_name, role_id, account_status, email_verified, two_factor_enabled, created_at, updated_at, tenant_id)
  VALUES
    (1, 'alpha@example.com', 'x', 'Alpha', 'User', 1, 'ACTIVE', true, false, now(), now(), 1),
    (2, 'beta@example.com',  'x', 'Beta',  'User', 1, 'ACTIVE', true, false, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`);
await admin.query(`
  INSERT INTO marketplace_rfqs (id, tenant_id, user_id, product_name, description, quantity, target_price, location, specs, status, matched_vendors, created_at, updated_at)
  VALUES
    (1001, 1, 1, 'Alpha uniforms', 'navy blue', '100', '150000', 'Abuja', 'cotton', 'OPEN', ARRAY[2]::INTEGER[], now(), now()),
    (2001, 2, 2, 'Beta generators', '3.5kva', '20', '4000000', 'Lagos', 'diesel', 'OPEN', ARRAY[1]::INTEGER[], now(), now())
  ON CONFLICT (id) DO NOTHING;
`);
await admin.query(`
  INSERT INTO marketplace_rfq_quotes (id, tenant_id, rfq_id, vendor_id, unit_price, total_price, moq, lead_time, notes, status, created_at, updated_at)
  VALUES
    (9001, 1, 1001, 2, 1500, 150000, 100, '5 days', 'quote for alpha', 'PENDING', now(), now()),
    (9002, 2, 2001, 1, 200000, 4000000, 20, '10 days', 'quote for beta', 'PENDING', now(), now())
  ON CONFLICT (id) DO NOTHING;
`);
await admin.query(`
  SELECT setval(pg_get_serial_sequence('public.users', 'id'), GREATEST(COALESCE((SELECT MAX(id) FROM public.users), 0), 1), true),
         setval(pg_get_serial_sequence('public.marketplace_rfqs', 'id'), GREATEST(COALESCE((SELECT MAX(id) FROM public.marketplace_rfqs), 0), 1), true),
         setval(pg_get_serial_sequence('public.marketplace_rfq_quotes', 'id'), GREATEST(COALESCE((SELECT MAX(id) FROM public.marketplace_rfq_quotes), 0), 1), true);
`);
await admin.query('COMMIT');

async function asTenant(tenantId, statements, opts = {}) {
  const c = new pg.Client({ connectionString: appUrl });
  await c.connect();
  try {
    await c.query('BEGIN');
    await c.query(`SET LOCAL ROLE "wmpc_runtime"`);
    if (tenantId !== null) await c.query(`SET LOCAL app.tenant_id = '${tenantId}'`);
    if (opts.platformRole) await c.query(`SET LOCAL app.platform_role = '${opts.platformRole}'`);
    const results = [];
    for (const statement of statements) {
      try {
        const result = await c.query(statement);
        results.push({ rows: result.rows, rowCount: result.rowCount });
      } catch (error) {
        results.push({ error: error.message });
      }
    }
    await c.query('COMMIT');
    return results;
  } catch (error) {
    await c.query('ROLLBACK').catch(() => {});
    return [{ error: error.message }];
  } finally {
    await c.end();
  }
}

// 1. Read isolation: T1 sees its own RFQ + quote, not T2's.
let r = await asTenant(1, [
  `SELECT id, product_name FROM marketplace_rfqs ORDER BY id`,
  `SELECT id, rfq_id FROM marketplace_rfq_quotes ORDER BY id`,
]);
record('RFQ read isolation (T1 sees only its own rows)', r[0].rows.length === 1 && r[0].rows[0].id === 1001 && r[1].rows.length === 1 && r[1].rows[0].rfq_id === 1001, JSON.stringify([r[0].rows, r[1].rows]));

// 2. Cross-tenant INSERT denied (WITH CHECK).
r = await asTenant(1, [
  `INSERT INTO marketplace_rfqs (tenant_id, user_id, product_name, status, matched_vendors, updated_at) VALUES (2, 2, 'sneaky', 'OPEN', '{}', now())`,
]);
record('RFQ cross-tenant INSERT denied', Boolean(r[0].error) && /row-level security/i.test(r[0].error), r[0].error);

// 3. NULL-tenant INSERT denied under tenant GUC.
r = await asTenant(1, [
  `INSERT INTO marketplace_rfqs (tenant_id, user_id, product_name, status, matched_vendors, updated_at) VALUES (NULL, 1, 'null-tenant', 'OPEN', '{}', now())`,
]);
record('RFQ NULL-tenant INSERT denied', Boolean(r[0].error) && /row-level security/i.test(r[0].error), r[0].error);

// 4. Cross-tenant UPDATE denied (rowCount = 0).
r = await asTenant(1, [
  `UPDATE marketplace_rfqs SET product_name = 'hacked' WHERE id = 2001`,
]);
record('RFQ cross-tenant UPDATE denied', r[0].rowCount === 0, `rowCount=${r[0].rowCount}`);

// 5. Cross-tenant DELETE denied (rowCount = 0).
r = await asTenant(1, [
  `DELETE FROM marketplace_rfqs WHERE id = 2001`,
]);
record('RFQ cross-tenant DELETE denied', r[0].rowCount === 0, `rowCount=${r[0].rowCount}`);

// 6. No-GUC session reads zero rows on FORCE tables.
const noGuc = new pg.Client({ connectionString: appUrl });
await noGuc.connect();
await noGuc.query('BEGIN');
await noGuc.query(`SET LOCAL ROLE "wmpc_runtime"`);
const noGucRows = await noGuc.query(`SELECT count(*)::int AS c FROM marketplace_rfqs`);
await noGuc.query('ROLLBACK');
await noGuc.end();
record('RFQ no-GUC session reads zero rows (FORCE)', noGucRows.rows[0].c === 0, `count=${noGucRows.rows[0].c}`);

// 7. SUPER_ADMIN platform role bypasses scoping.
r = await asTenant(null, [`SELECT count(*)::int AS c FROM marketplace_rfqs`], { platformRole: 'SUPER_ADMIN' });
record('RFQ SUPER_ADMIN bypass reads all rows', r[0].rows[0].c === 2, `count=${r[0].rows[0].c}`);

// 8. Unique constraint: one quote per (rfq, vendor).
const dup = await admin.query(`
  INSERT INTO marketplace_rfq_quotes (tenant_id, rfq_id, vendor_id, status, created_at, updated_at)
  VALUES (1, 1001, 2, 'PENDING', now(), now())
`).then(() => null).catch((error) => error);
record('RFQ one-quote-per-vendor unique enforced', Boolean(dup) && /duplicate key/i.test(dup.message), dup?.message);

// 9. RFQ tables are FORCE RLS.
const forceState = await admin.query(`
  SELECT relname, relforcerowsecurity AS forced FROM pg_class
  WHERE relname IN ('marketplace_rfqs','marketplace_rfq_quotes') ORDER BY relname
`);
record('RFQ tables are FORCE RLS', forceState.rows.length === 2 && forceState.rows.every((row) => row.forced === true), JSON.stringify(forceState.rows));

await admin.end();
console.log(`\nRFQ NEGATIVE TESTS: ${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
