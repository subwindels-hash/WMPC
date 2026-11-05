// Read-only: does the tenant policy on each financial ledger table include app_is_super_admin()?
import { createRequire } from 'node:module';
const req = createRequire('/home/user/WMPC/backend/package.json');
const pg = req('pg');
const c = new pg.Client({ connectionString: `postgresql://wmpc:${process.env.WMPC_DISPOSABLE_DB_PASSWORD}@127.0.0.1:5433/t_s5_head` });
await c.connect();
const r = await c.query(`select tablename, cmd, (qual ilike '%app_is_super_admin%') as in_using, (with_check ilike '%app_is_super_admin%') as in_check from pg_policies where schemaname='public' and tablename in ('audit_logs','wallet_ledger','escrow_ledger','gift_card_payment_ledger','flight_ledger_entries','financial_domain_events','security_audit_events') order by tablename`);
console.log(r.rows.map(x=>`${x.tablename} ${x.cmd} using_superadmin=${x.in_using} check_superadmin=${x.in_check}`).join('\n'));
await c.end();
