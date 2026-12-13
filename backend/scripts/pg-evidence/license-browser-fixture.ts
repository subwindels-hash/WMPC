/** Opt-in local browser fixture. Only for a freshly migrated and seeded throwaway database. */
import { randomUUID } from 'node:crypto';
import { withTenantContext, prisma } from '../../src/config/database.js';
import { planInput } from '../../src/services/licensePlan.service.js';

async function setup() {
  const url = new URL(process.env.DATABASE_URL!);
  if (
    url.hostname !== '127.0.0.1' ||
    url.pathname !== '/wmpc_license_e2e' ||
    process.env.NODE_ENV === 'production' ||
    process.env.WMPC_LICENSING_BROWSER !== '1'
  )
    throw Error('Disposable local licensing database required');
  await withTenantContext(
    { tenantId: 1, platformRole: null, tenantRole: null, serviceIdentity: 'test.licensing', userId: null },
    async (tx) => {
      const tenant_id = 1;
      const buyer = await tx.user.findFirstOrThrow({ where: { tenant_id, email: 'customer@windels.com' } });
      const vendor = await tx.user.findFirstOrThrow({ where: { tenant_id, email: 'vendor@windels.com' } });
      const wallet = await tx.wallet.create({ data: { tenant_id, user_id: buyer.id, balance: 50000 } });
      await tx.walletLedger.create({
        data: {
          tenant_id,
          wallet_id: wallet.id,
          type: 'CREDIT',
          category: 'DEPOSIT',
          amount: 50000,
          balance_before: 0,
          balance_after: 50000,
          reference: 'local-browser-test-funds',
        },
      });
      const product = await tx.product.create({
        data: {
          tenant_id,
          vendor_id: vendor.id,
          product_type: 'DIGITAL',
          name: 'Studio Tools',
          slug: 'studio-tools-e2e',
          status: 'ACTIVE',
          stock: 100,
          price: 4900,
        },
      });
      const dp = await tx.digitalProduct.create({
        data: { tenant_id, product_id: product.id, managed_licensing: true, file_url: 'private-test-object' },
      });
      for (const limit of [5, 1]) {
        const terms = planInput.parse({
          name: limit === 1 ? 'Single site' : 'Agency',
          type: limit === 1 ? 'SINGLE_SITE' : 'MULTI_SITE',
          offer: 'BASE',
          addOns: [
            { kind: 'ADD_SEATS', count: 2, amount: '500.00' },
            { kind: 'RENEW_SUPPORT', count: 6, unit: 'MONTH', amount: '900.00' },
          ],
          price: { currency: 'NGN', amount: '4900.00' },
          activation: { required: true, limit, unlimited: false, environments: ['PRODUCTION', 'STAGING'] },
          use: { mode: 'PERPETUAL' },
          support: { mode: 'FINITE', unit: 'MONTH', count: 6 },
          updates: { mode: 'FINITE', unit: 'MONTH', count: 12 },
          terms: 'Registered installations only',
          refundPolicy: 'Marketplace refund policy applies',
        });
        await tx.licensePlanRevision.create({
          data: {
            tenant_id,
            seller_id: vendor.id,
            digital_product_id: dp.id,
            plan_id: randomUUID(),
            revision: 1,
            published_at: new Date(),
            terms,
          },
        });
      }
      console.log(`E2E_DIGITAL_PRODUCT_ID=${product.id}`);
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
