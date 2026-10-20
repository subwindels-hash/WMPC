import { describe, expect, it } from 'vitest';
import { runWithTenantContext, withTenantContext, type RequestContext } from '../src/config/database.js';
import {
  animalVendorContext,
  applyForAnimalSelling,
  createAnimalListing,
  getAnimalSellerEligibility,
} from '../src/services/animalMarketplace.service.js';
import {
  afterAllDb,
  beforeAllDb,
  describeDb,
  itDb,
  TEST_SUPER_CONTEXT,
  uniq,
} from './dbGate.js';

let vendorId = 0;
let tenantlessVendorId = 0;
let productId = 0;

function tenantContext(tenantId: number, userId: number): RequestContext {
  return {
    tenantId,
    userId,
    platformRole: 'CUSTOMER',
    tenantRole: 'CUSTOMER',
    serviceIdentity: 'animalMarketplace.rls-test',
    requestId: 'animal-marketplace-rls-test',
  };
}

async function seedVendor() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const role = await tx.role.upsert({
      where: { name: 'VENDOR' },
      update: {},
      create: { name: 'VENDOR' },
    });
    const user = await tx.user.create({
      data: {
        tenant_id: 1,
        email: `animal-eligibility-${uniq()}@example.test`,
        password_hash: 'test-only-hash',
        first_name: 'Animal',
        last_name: 'Vendor',
        role_id: role.id,
      },
    });
    const tenantlessUser = await tx.user.create({
      data: {
        tenant_id: null,
        email: `animal-eligibility-tenantless-${uniq()}@example.test`,
        password_hash: 'test-only-hash',
        first_name: 'Tenantless',
        last_name: 'Vendor',
        role_id: role.id,
      },
    });
    vendorId = user.id;
    tenantlessVendorId = tenantlessUser.id;
  });
}

describe('animal seller context', () => {
  it('fails closed when a vendor has no tenant', () => {
    let caught: unknown;
    try {
      animalVendorContext(null, 9);
    } catch (error) {
      caught = error;
    }
    expect(caught).toMatchObject({ code: 'VENDOR_TENANT_REQUIRED', statusCode: 403 });
  });
});

describeDb('animal seller tenant-scoped writes', () => {
  beforeAllDb(seedVendor);

  afterAllDb(async () => {
    const vendorIds = [vendorId, tenantlessVendorId].filter((id) => id > 0);
    if (!vendorIds.length) return;
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      if (productId) await tx.product.deleteMany({ where: { id: productId } });
      await tx.animalSellerEligibility.deleteMany({ where: { vendor_id: { in: vendorIds } } });
      await tx.user.deleteMany({ where: { id: { in: vendorIds } } });
    });
  });

  itDb('rejects a vendor with no persisted tenant before eligibility writes', async () => {
    await expect(getAnimalSellerEligibility(tenantlessVendorId)).rejects.toMatchObject({
      code: 'VENDOR_TENANT_REQUIRED',
      statusCode: 403,
    });
    await expect(applyForAnimalSelling(tenantlessVendorId, { categories: ['GOATS'] })).rejects.toMatchObject({
      code: 'VENDOR_TENANT_REQUIRED',
      statusCode: 403,
    });
  });

  itDb('stamps seller eligibility applications with the persisted vendor tenant despite a mismatched request tenant', async () => {
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.animalSellerEligibility.deleteMany({ where: { vendor_id: vendorId } }),
    );
    const initial = await getAnimalSellerEligibility(vendorId);
    expect(initial).toMatchObject({ status: 'NOT_APPLIED', tenant_id: 1, vendor_id: vendorId });

    const applied = await runWithTenantContext(tenantContext(987654, vendorId), () =>
      applyForAnimalSelling(vendorId, {
        categories: ['GOATS'],
        applicationData: { note: 'Animal welfare and licensing details submitted by vendor.' },
      }),
    );
    expect(applied).toMatchObject({ status: 'PENDING', tenant_id: 1, vendor_id: vendorId });
    expect(applied.requested_categories).toContain('GOATS');

    const ownerVisible = await withTenantContext(tenantContext(1, vendorId), (tx) =>
      tx.animalSellerEligibility.findUnique({ where: { vendor_id: vendorId } }),
    );
    expect(ownerVisible?.tenant_id).toBe(1);

    const otherTenantCannotRead = await withTenantContext(tenantContext(987654, vendorId), (tx) =>
      tx.animalSellerEligibility.findUnique({ where: { vendor_id: vendorId } }),
    );
    expect(otherTenantCannotRead).toBeNull();

    await expect(applyForAnimalSelling(vendorId, { categories: ['GOATS'] })).rejects.toMatchObject({
      code: 'ANIMAL_SELLER_APPLICATION_PENDING',
      statusCode: 409,
    });

    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await tx.animalSellerEligibility.update({
        where: { vendor_id: vendorId },
        data: { status: 'SUSPENDED' },
      });
    });
    await expect(applyForAnimalSelling(vendorId, { categories: ['GOATS'] })).rejects.toMatchObject({
      code: 'ANIMAL_SELLER_REAPPLICATION_BLOCKED',
      statusCode: 403,
    });
  });

  itDb('creates animal listings under the persisted vendor tenant and keeps them hidden from another tenant', async () => {
    const suffix = uniq();
    const product = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await tx.animalSellerEligibility.upsert({
        where: { vendor_id: vendorId },
        update: { status: 'APPROVED', requested_categories: ['GOATS'] },
        create: {
          tenant_id: 1,
          vendor_id: vendorId,
          status: 'APPROVED',
          requested_categories: ['GOATS'],
        },
      });
      return tx.product.create({
        data: {
          tenant_id: 1,
          vendor_id: vendorId,
          name: `Animal RLS listing ${suffix}`,
          slug: `animal-listing-${suffix}`,
          price: 125000,
          stock: 3,
          product_type: 'ANIMAL',
        },
      });
    });
    productId = product.id;

    const result = await runWithTenantContext(tenantContext(987654, vendorId), () =>
      createAnimalListing({
        vendorId,
        productId,
        animalCategory: 'GOATS',
        species: 'Goat',
        quantity: 3,
      }),
    );
    expect(result.product.tenant_id).toBe(1);
    expect(result.animal).toMatchObject({ product_id: productId, tenant_id: 1, animal_category: 'GOATS' });

    const ownerVisible = await withTenantContext(tenantContext(1, vendorId), (tx) =>
      tx.animalProduct.findUnique({ where: { product_id: productId } }),
    );
    expect(ownerVisible?.tenant_id).toBe(1);

    const otherTenantVisible = await withTenantContext(tenantContext(987654, vendorId), (tx) =>
      tx.animalProduct.findUnique({ where: { product_id: productId } }),
    );
    expect(otherTenantVisible).toBeNull();
  });
});
