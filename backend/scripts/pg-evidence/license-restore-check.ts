/** Post-restore check for the disposable browser + private delivery fixtures only. */
import { withTenantContext } from '../../src/config/database.js';
import { readPrivateFile } from '../../src/middleware/upload.middleware.js';
import { verifyRelease } from '../../src/services/productVersion.service.js';
import { licenseState } from '../../src/services/licenseActivation.service.js';

async function check() {
  const url = new URL(process.env.DATABASE_URL!);
  if (
    url.hostname !== '127.0.0.1' ||
    url.pathname !== '/wmpc_drill' ||
    process.env.NODE_ENV !== 'test' ||
    process.env.WMPC_TEST_DELIVERY !== '1' ||
    process.env.STORAGE_PROVIDER === 's3'
  )
    throw Error();
  const tenant = 1;
  const { release, units } = await withTenantContext(
    { tenantId: tenant, platformRole: null, tenantRole: null, serviceIdentity: 'test.restore', userId: null },
    async (tx) => {
      const product = await tx.product.findFirstOrThrow({ where: { tenant_id: tenant, slug: 'studio-tools-e2e' } });
      const dp = await tx.digitalProduct.findFirstOrThrow({
        where: { tenant_id: tenant, product_id: product.id, managed_licensing: true },
      });
      const scope = { tenant_id: tenant, digital_product_id: dp.id };
      const release = await tx.productVersion.findFirstOrThrow({
        where: { ...scope, scan_state: 'TEST_ONLY', published_at: { not: null }, withdrawn_at: null },
      });
      verifyRelease(release, product.id);
      const buyer = await tx.user.findFirstOrThrow({
        where: { tenant_id: tenant, email: 'customer@windels.com' },
        select: { id: true },
      });
      const keys = await tx.licenseKey.findMany({
        where: { ...scope, assigned_to_user_id: buyer.id, base_line_id: { not: null } },
        select: { id: true },
      });
      if (!keys.length) throw Error();
      for (const unit of keys) {
        const s = await licenseState(tx, { scope: 'OWNER', actor: buyer.id, tenant }, { unit: unit.id });
        if (s.ownership.holderId !== buyer.id || s.ownership.payerId !== buyer.id || s.ownership.epoch !== 1) throw Error();
        if (!s.validPayment || s.decision.productId !== product.id || !s.decision.use.allowed) throw Error();
      }
      return { release, units: keys.length };
    },
  );
  const bytes = await readPrivateFile(tenant, release.id, release.sha256, release.size, 'releases');
  if (!bytes.equals(Buffer.from('Windels browser release fixture'))) throw Error();
  console.log(JSON.stringify({ ok: true, units, verifiedLocalReleases: 1 }));
}
check()
  .then(() => process.exit(0))
  .catch(() => {
    console.error('Disposable restore check failed');
    process.exit(1);
  });
