// Session 8 — session-variable forgery probe (DISPOSABLE clone only; every statement is rolled back).
// Demonstrates whether a session running as wmpc_runtime can change what RLS sees by setting
// the app.* GUCs that the policies read. Nothing is committed. Reads and one rolled-back write.
// Credential from environment (WMPC_DISPOSABLE_DB_PASSWORD); never printed.
import { createRequire } from 'node:module';
const require = createRequire('/home/user/WMPC/backend/package.json');
const pg = require('pg');

const host = process.env.PG_HOST || '127.0.0.1';
const port = Number(process.env.PG_PORT || 5433);
const database = process.env.PG_DB || 't_s5_head';
const password = process.env.WMPC_DISPOSABLE_DB_PASSWORD;
if (!password) { console.error('WMPC_DISPOSABLE_DB_PASSWORD not set'); process.exit(2); }

const c = new pg.Client({ host, port, user: 'wmpc', password, database });
await c.connect();
const out = { database, steps: {} };
const val = async (sql, params = []) => (await c.query(sql, params)).rows;

// Pick a tenant that has audit rows, and a different one, from the owner (unrestricted) view.
await c.query('BEGIN');
const tenants = await val('select tenant_id, count(*)::int n from audit_logs where tenant_id is not null group by tenant_id order by n desc limit 3');
await c.query('ROLLBACK');
out.tenantsWithAuditRows = tenants;
const tA = tenants[0]?.tenant_id;
const tB = tenants[1]?.tenant_id;

async function scenario(name, setup, fn) {
  await c.query('BEGIN');
  try {
    await c.query('SET LOCAL ROLE wmpc_runtime');
    out.steps[name] = { role: (await val('select current_user u'))[0].u, ...(await fn(setup)) };
  } catch (e) {
    out.steps[name] = { error: (e.code || '') + ' ' + (e.message || '').slice(0, 160) };
  } finally {
    await c.query('ROLLBACK');
  }
}

const countAudit = async () => (await val('select count(*)::int n, count(distinct tenant_id)::int tenants from audit_logs'))[0];
const countLedger = async () => (await val('select count(*)::int n, count(distinct tenant_id)::int tenants from wallet_ledger'))[0];

// S1: no tenant, no platform role (baseline for the runtime role)
await scenario('S1_runtime_no_context', null, async () => ({ audit_logs: await countAudit(), wallet_ledger: await countLedger() }));

// S2: forge the platform role (the Session 7 probe, repeated here so the record is reproducible)
await scenario('S2_forged_platform_role', null, async () => {
  await c.query("SET LOCAL app.platform_role = 'SUPER_ADMIN'");
  return { superAdminFlag: (await val('select app_is_super_admin() f'))[0].f, audit_logs: await countAudit(), wallet_ledger: await countLedger() };
});

// S3: forge a tenant (no platform role). The attacker sets app.tenant_id to the VICTIM tenant (tB)
// and reads that tenant's rows. If RLS trusts the GUC, rows are visible.
await scenario('S3_forged_tenant_id_read', null, async () => {
  await c.query(`SET LOCAL app.tenant_id = '${Number(tB)}'`);
  const victimRows = (await val('select count(*)::int n from audit_logs where tenant_id = $1', [tB]))[0].n;
  const ownRows = (await val('select count(*)::int n from audit_logs where tenant_id = $1', [tA]))[0].n;
  return { forgedTenant: tB, visibleRowsOfForgedTenant: victimRows, visibleRowsOfOtherTenantA: ownRows };
});

// S3b: control — with no tenant GUC at all, does a tenant row appear?
await scenario('S3b_control_no_tenant_guc', null, async () => ({
  visibleRowsOfTenantB: (await val('select count(*)::int n from audit_logs where tenant_id = $1', [tB]))[0].n,
}));

// S4: rolled-back cross-tenant WRITE under forged platform role (audit_logs row of tenant B changed)
await scenario('S4_forged_platform_role_write', null, async () => {
  await c.query("SET LOCAL app.platform_role = 'SUPER_ADMIN'");
  const row = (await val('select id from audit_logs where tenant_id = $1 order by id limit 1', [tB]))[0];
  if (!row) return { note: 'no tenant B audit row' };
  const r = await c.query('UPDATE audit_logs SET action_type = action_type WHERE id = $1', [row.id]);
  return { rowsUpdatedInOtherTenant: r.rowCount, tenantOfRow: tB };
});

// S5: ledger row change in the same tenant (SEC-04). Tenant context set to the ledger row's own tenant.
// Establishes whether the runtime role can alter a financial ledger row at all (no append-only trigger on this clone).
async function ledgerTenant() {
  await c.query('BEGIN');
  const row = (await val("select id, tenant_id from wallet_ledger where tenant_id is not null order by id limit 1"))[0];
  await c.query('ROLLBACK');
  return row;
}
const ledgerRow = await ledgerTenant();
out.ledgerRowAvailable = Boolean(ledgerRow);
if (ledgerRow) {
  await scenario('S5_runtime_ledger_update_in_tenant', null, async () => {
    await c.query(`SET LOCAL app.tenant_id = '${Number(ledgerRow.tenant_id)}'`);
    const r = await c.query('UPDATE wallet_ledger SET id = id WHERE id = $1', [ledgerRow.id]);
    return { rowsUpdated: r.rowCount, note: 'no append-only trigger exists on this clone (parked migration not applied)' };
  });
  await scenario('S5b_runtime_ledger_delete_in_tenant', null, async () => {
    await c.query(`SET LOCAL app.tenant_id = '${Number(ledgerRow.tenant_id)}'`);
    const r = await c.query('DELETE FROM wallet_ledger WHERE id = $1', [ledgerRow.id]);
    return { rowsDeleted: r.rowCount };
  });
}

// S6: cross-tenant write by forged tenant id (rolled back)
await scenario('S6_forged_tenant_id_write', null, async () => {
  await c.query(`SET LOCAL app.tenant_id = '${Number(tB)}'`);
  const r = await c.query('UPDATE audit_logs SET action_type = action_type WHERE tenant_id = $1', [tB]);
  return { rowsUpdatedInForgedTenant: r.rowCount, note: 'rows of tenant B written under a tenant-B GUC; rolled back' };
});

await c.end();
console.log(JSON.stringify(out, null, 2));
