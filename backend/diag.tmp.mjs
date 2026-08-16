process.env.DATABASE_URL='postgresql://wmpc:wmpc_dev@127.0.0.1:55432/wmpc';
const { withFreshTenantContext } = await import('./src/config/database.ts');
const { authIdentityContext } = await import('./src/services/auth.service.ts');
const ctx = authIdentityContext();
console.log('authIdentityContext() =', JSON.stringify(ctx));
const r = await withFreshTenantContext(ctx, async (tx) => {
  const guc = await tx.$queryRawUnsafe(`SELECT current_setting('app.tenant_id',true) t, current_setting('app.platform_role',true) pr, app_is_super_admin() su`);
  const u = await tx.user.findFirst({ where: { id: 2, role: { name: 'VENDOR' } }, select:{id:true,email:true} });
  return { guc, u };
});
console.log('GUCs inside fresh ctx:', r.guc);
console.log('vendor lookup result :', r.u);
process.exit(0);
