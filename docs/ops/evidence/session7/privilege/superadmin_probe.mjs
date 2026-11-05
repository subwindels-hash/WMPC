// Read-only, rolled-back probe on the DISPOSABLE clone t_s5_head.
// Question: can a session running as wmpc_runtime, with NO tenant context, raise its own visibility
// by setting the app.platform_role GUC that app_is_super_admin() reads?
import { createRequire } from 'node:module';
const req = createRequire('/home/user/WMPC/backend/package.json');
const pg = req('pg');
const c = new pg.Client({ connectionString: `postgresql://wmpc:${process.env.WMPC_DISPOSABLE_DB_PASSWORD}@127.0.0.1:5433/t_s5_head` });
await c.connect();
const out = {};
await c.query('BEGIN');
try {
  await c.query('SET LOCAL ROLE wmpc_runtime');
  out.role = (await c.query('select current_user as u')).rows[0].u;
  out.totalAuditRowsNoContext = (await c.query('select count(*)::int n from audit_logs')).rows[0].n;
  await c.query("SET LOCAL app.platform_role = 'SUPER_ADMIN'");
  out.superAdminFlagAfterSet = (await c.query('select app_is_super_admin() f')).rows[0].f;
  out.totalAuditRowsWithGucOnly = (await c.query('select count(*)::int n from audit_logs')).rows[0].n;
} catch (e) {
  out.error = (e.code || '') + ' ' + (e.message || '').slice(0, 160);
} finally {
  await c.query('ROLLBACK');
  await c.end();
}
console.log(JSON.stringify(out, null, 2));
