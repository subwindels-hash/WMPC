# Session 7 evidence script. Targets the DISPOSABLE 5433 clone only. That cluster accepts loopback connections as wmpc without a password (trust auth, verified 2026-11-05); WMPC_DISPOSABLE_DB_PASSWORD is used only when set. No password is recorded in this repo.
// Read-only: exact UPDATE/DELETE policy predicates on selected audit/ledger tables (t_s5_head).
import { createRequire } from 'node:module';
const req = createRequire('/home/user/WMPC/backend/package.json');
const pg = req('pg');
const c = new pg.Client({ connectionString: `postgresql://wmpc:${process.env.WMPC_DISPOSABLE_DB_PASSWORD}@127.0.0.1:5433/t_s5_head` });
await c.connect();
const r = await c.query(`select tablename, policyname, cmd, roles::text as roles, qual, with_check from pg_policies where schemaname='public' and tablename in ('audit_logs','wallet_ledger','escrow_ledger','gift_card_payment_ledger','flight_ledger_entries','security_audit_events') and cmd in ('UPDATE','DELETE','ALL') order by tablename, cmd`);
for (const x of r.rows) console.log(JSON.stringify({ t: x.tablename, p: x.policyname, cmd: x.cmd, roles: x.roles, qual: (x.qual||'').slice(0,160), withCheck: (x.with_check||'').slice(0,100) }));
const three = await c.query(`select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relname ~* '(audit|ledger|log|event|migration)' and not exists (select 1 from pg_policies p where p.schemaname='public' and p.tablename=c.relname and p.cmd in ('UPDATE','DELETE','ALL'))`);
console.log('no_update_delete_policy:', three.rows.map((x) => x.relname).join(','));
await c.end();
