import { expect } from 'vitest';
import {
  afterAllDb,
  beforeAllDb,
  describeDb,
  itDb,
  tenantPrisma,
  TEST_SUPER_CONTEXT,
  uniq,
} from './dbGate.js';
import {
  runWithTenantContext,
  withTenantContext,
  type RequestContext,
} from '../src/config/database.js';
import { checkPriceDrops } from '../src/services/wishlist.service.js';

const prisma = tenantPrisma();
let userId: number | null = null;
let productId: number | null = null;
let wishlistItemId: number | null = null;

const HEADERLESS_CUSTOMER_CONTEXT = (id: number): RequestContext => ({
  tenantId: null,
  userId: id,
  platformRole: 'CUSTOMER',
  tenantRole: 'CUSTOMER',
  serviceIdentity: 'vitest.wishlist-headerless',
  requestId: 'wishlist-price-drop-headerless',
});

async function cleanup() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    if (wishlistItemId !== null) {
      await tx.wishlistItem.deleteMany({ where: { id: wishlistItemId } });
      wishlistItemId = null;
    }
    if (productId !== null) {
      await tx.product.deleteMany({ where: { id: productId } });
      productId = null;
    }
    if (userId !== null) {
      await tx.user.deleteMany({ where: { id: userId } });
      userId = null;
    }
  });
}

async function seed() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const customerRole = await tx.role.findUnique({ where: { name: 'CUSTOMER' } });
    if (!customerRole) throw new Error('CUSTOMER role fixture is required');

    const user = await tx.user.create({
      data: {
        tenant_id: 1,
        email: `wishlist-price-drop-${uniq()}@example.test`,
        password_hash: 'not-a-login-credential',
        first_name: 'Wishlist',
        last_name: 'Customer',
        role_id: customerRole.id,
      },
    });
    userId = user.id;

    const product = await tx.product.create({
      data: {
        tenant_id: 1,
        vendor_id: user.id,
        name: `Wishlist price drop ${uniq()}`,
        slug: `wishlist-price-drop-${uniq()}`,
        price: 5,
        status: 'ACTIVE',
      },
    });
    productId = product.id;

    const item = await tx.wishlistItem.create({
      data: {
        tenant_id: 1,
        user_id: user.id,
        product_id: product.id,
        saved_price: 10,
      },
    });
    wishlistItemId = item.id;
  });
}

describeDb('wishlist price-drop writes respect tenant RLS', () => {
  beforeAllDb(async () => {
    await cleanup();
    await seed();
  }, 60_000);

  afterAllDb(cleanup, 60_000);

  itDb('updates the owner’s tenant row when the authenticated request omits X-Tenant-ID', async () => {
    if (userId === null || wishlistItemId === null) throw new Error('wishlist fixtures were not seeded');

    const first = await runWithTenantContext(HEADERLESS_CUSTOMER_CONTEXT(userId), () => checkPriceDrops(userId!));
    expect(first.count).toBe(1);
    expect(first.drops[0]?.currentPrice).toBe(5);

    const updated = await prisma.wishlistItem.findUnique({ where: { id: wishlistItemId } });
    expect(Number(updated?.notified_price)).toBe(5);

    const replay = await runWithTenantContext(HEADERLESS_CUSTOMER_CONTEXT(userId), () => checkPriceDrops(userId!));
    expect(replay.count).toBe(0);
  }, 60_000);
});
