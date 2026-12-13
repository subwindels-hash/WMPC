/** Optional private TEST_ONLY release for the isolated customer browser test. */
import { createHash, randomUUID } from 'node:crypto';
import { prisma, withTenantContext } from '../../src/config/database.js';
import { storePrivateFile } from '../../src/middleware/upload.middleware.js';
import { prepare, markUploaded, publish } from '../../src/services/productVersion.service.js';

async function setup() {
  const url = new URL(process.env.DATABASE_URL!);
  if (
    url.hostname !== '127.0.0.1' ||
    url.pathname !== '/wmpc_license_e2e' ||
    process.env.NODE_ENV !== 'test' ||
    process.env.WMPC_TEST_DELIVERY !== '1'
  )
    throw Error('Disposable local licensing database required');
  const bytes = Buffer.from('Windels browser release fixture');
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  await withTenantContext(
    { tenantId: 1, platformRole: null, tenantRole: null, serviceIdentity: 'test.delivery', userId: null },
    async (tx) => {
      const product = await tx.product.findFirstOrThrow({ where: { tenant_id: 1, slug: 'studio-tools-e2e' } });
      const p = { tenant: 1, scope: 'VENDOR' as const, actor: product.vendor_id };
      const { versionId } = await prepare(
        tx,
        p,
        product.id,
        {
          version: '1.0.0',
          channel: 'stable',
          kind: 'FEATURE',
          changelog: 'Browser test package',
          size: bytes.length,
          sha256,
          contentType: 'application/octet-stream',
        },
        randomUUID(),
      );
      const scan = await storePrivateFile(bytes, 1, versionId, sha256, 'releases');
      if (scan !== 'TEST_ONLY') throw Error('Use local test storage and no external scanner');
      await markUploaded(tx, p, versionId, scan);
      await publish(tx, p, versionId, {}, randomUUID());
      console.log(`Release ready for product ${product.id}`);
    },
  );
}
setup()
  .finally(() => prisma.$disconnect())
  .then(
    () => process.exit(0),
    (error) => {
      console.error(error.message);
      process.exit(1);
    },
  );
