// Session 8 — read-only authorization-boundary inventory.
// Runs against a DISPOSABLE clone only (default t_s5_head on 127.0.0.1:5433).
// Credential is read from the environment (WMPC_DISPOSABLE_DB_PASSWORD) and never printed.
// Writes nothing to the database. Output: JSON on stdout.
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
const q = async (sql, params = []) => (await c.query(sql, params)).rows;
const out = { database, host, port, generatedBy: 'docs/ops/evidence/session8/authz/inventory.mjs' };

out.server = (await q('select version() v'))[0].v.split(',')[0];

// 1. Every policy whose predicate trusts the platform-role GUC via app_is_super_admin()
const superPolicies = await q(`
  select schemaname, tablename, policyname, cmd, roles::text as roles,
         (qual ilike '%app_is_super_admin%' or with_check ilike '%app_is_super_admin%') as uses_super_admin,
         (qual ilike '%app.tenant_id%' or with_check ilike '%app.tenant_id%') as uses_tenant_guc
  from pg_policies where schemaname = 'public' order by tablename, policyname`);
out.policies = {
  total: superPolicies.length,
  usingSuperAdmin: superPolicies.filter((p) => p.uses_super_admin).length,
  usingTenantGuc: superPolicies.filter((p) => p.uses_tenant_guc).length,
  tablesUsingSuperAdmin: [...new Set(superPolicies.filter((p) => p.uses_super_admin).map((p) => p.tablename))].sort(),
};

// 2. RLS state of every table that has a super-admin policy
out.rlsOnSuperAdminTables = await q(`
  select c.relname as table, c.relrowsecurity as rls_enabled, c.relforcerowsecurity as rls_forced,
         pg_get_userbyid(c.relowner) as owner
  from pg_class c where c.relkind = 'r' and c.relnamespace = 'public'::regnamespace
    and c.relname = any($1::text[]) order by 1`, [out.policies.tablesUsingSuperAdmin]);

// 3. Functions: SECURITY DEFINER, and anything that references the trusted GUC
out.securityDefinerFunctions = await q(`
  select p.proname, pg_get_userbyid(p.proowner) as owner, p.prosecdef as security_definer,
         p.proconfig::text as config
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef order by 1`);
out.functionsReferencingGucTrust = await q(`
  select p.proname, pg_get_userbyid(p.proowner) as owner, p.prosecdef as security_definer, l.lanname as language
  from pg_proc p join pg_language l on l.oid = p.prolang
  where p.pronamespace = 'public'::regnamespace
    and (p.prosrc ilike '%app_is_super_admin%' or p.prosrc ilike '%app.platform_role%' or p.prosrc ilike '%app.tenant_id%')
  order by 1`);

// 4. Views and their security options (security_invoker / security_barrier)
out.views = await q(`
  select c.relname, c.relkind, pg_get_userbyid(c.relowner) as owner, c.reloptions::text as options
  from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('v','m') order by 1`);

// 5. Database-, role- and role-in-database default settings that would apply to every session
out.dbRoleSettings = await q(`
  select coalesce(r.rolname,'*') as role, coalesce(d.datname,'*') as database, s.setconfig::text as settings
  from pg_db_role_setting s left join pg_roles r on r.oid = s.setrole left join pg_database d on d.oid = s.setdatabase`);

// 6. Runtime role: attributes, memberships (what it could SET ROLE into), and privileges
const rt = await q(`select rolname, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb, rolcanlogin, rolinherit, rolconfig::text as config
  from pg_roles where rolname = 'wmpc_runtime'`);
out.runtimeRole = rt[0] || null;
out.runtimeRoleMemberOf = await q(`
  select pg_get_userbyid(m.roleid) as member_of, m.admin_option
  from pg_auth_members m join pg_roles r on r.oid = m.member where r.rolname = 'wmpc_runtime'`);
out.rolesWhichCanBecomeRuntime = await q(`
  select pg_get_userbyid(m.member) as member from pg_auth_members m join pg_roles r on r.oid = m.roleid where r.rolname = 'wmpc_runtime'`);
out.runtimeSuperuserOrBypassRoles = await q(`
  select rolname from pg_roles where (rolsuper or rolbypassrls) and rolname not like 'pg_%' order by 1`);
out.runtimeTablePrivileges = (await q(`
  select count(*)::int as tables,
         count(*) filter (where has_table_privilege('wmpc_runtime', c.oid, 'SELECT'))::int as select_ok,
         count(*) filter (where has_table_privilege('wmpc_runtime', c.oid, 'INSERT'))::int as insert_ok,
         count(*) filter (where has_table_privilege('wmpc_runtime', c.oid, 'UPDATE'))::int as update_ok,
         count(*) filter (where has_table_privilege('wmpc_runtime', c.oid, 'DELETE'))::int as delete_ok
  from pg_class c where c.relkind = 'r' and c.relnamespace = 'public'::regnamespace`))[0];

// 7. Session-level GUC trust: can the runtime role set the custom GUCs at all?
out.customGucSettableByRuntime = (await q(`
  select has_parameter_privilege('wmpc_runtime', 'app.platform_role', 'SET') as platform_role_settable,
         has_parameter_privilege('wmpc_runtime', 'app.tenant_id', 'SET') as tenant_id_settable`))[0];

await c.end();
console.log(JSON.stringify(out, null, 2));
