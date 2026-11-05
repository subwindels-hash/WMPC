// Session 8 — does the runtime role restriction hold if the SESSION's login role is the table owner?
// Models: app connects as the owner login (as in the development DATABASE_URL examples), then
// SET LOCAL ROLE wmpc_runtime (what withTenantContext does). Then a statement that issues RESET ROLE
// returns the session to the owner. DISABLE ROW LEVEL SECURITY is an owner power. Everything is rolled back.
// DISPOSABLE clone only. Credential from environment; never printed.
import { createRequire } from 'node:module';
const require = createRequire('/home/user/WMPC/backend/package.json');
const pg = require('pg');

const password = process.env.WMPC_DISPOSABLE_DB_PASSWORD;
if (!password) { console.error('WMPC_DISPOSABLE_DB_PASSWORD not set'); process.exit(2); }
const c = new pg.Client({ host: process.env.PG_HOST || '127.0.0.1', port: Number(process.env.PG_PORT || 5433), user: 'wmpc', password, database: process.env.PG_DB || 't_s5_head' });
await c.connect();
const out = {};
const one = async (sql) => (await c.query(sql)).rows[0];

out.tableOwner = (await one("select pg_get_userbyid(relowner) o from pg_class where relname='audit_logs'")).o;
out.sessionUserAtConnect = (await one('select session_user su')).su;

await c.query('BEGIN');
try {
  await c.query('SET LOCAL ROLE wmpc_runtime');
  out.afterSetRole = (await one('select current_user u')).u;
  await c.query('RESET ROLE');
  out.afterResetRole = (await one('select current_user u')).u;
  out.ownerSeesNoContextRows = (await one('select count(*)::int n from audit_logs')).n;
  await c.query('ALTER TABLE audit_logs DISABLE ROW LEVEL SECURITY');
  out.afterDisableRls_rowsNoContext = (await one('select count(*)::int n from audit_logs')).n;
  out.afterDisableRls_tenantsNoContext = (await one('select count(distinct tenant_id)::int n from audit_logs')).n;
} catch (e) {
  out.error = (e.code || '') + ' ' + (e.message || '').slice(0, 200);
} finally {
  await c.query('ROLLBACK');
}
out.rolledBack = true;
out.rlsStateAfterRollback = await one("select relrowsecurity rls, relforcerowsecurity forced from pg_class where relname='audit_logs'");
await c.end();
console.log(JSON.stringify(out, null, 2));
