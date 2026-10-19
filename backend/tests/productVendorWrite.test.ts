import { describe, expect } from 'vitest';
import { withTenantContext } from '../src/config/database.js';
import { bulkCreateProducts, createProduct, deleteProduct, updateProduct } from '../src/services/product.service.js';
import { afterAllDb, beforeAllDb, describeDb, itDb, tenantPrisma, TEST_SUPER_CONTEXT } from './dbGate.js';

const VENDOR_ID = 867601;
const NULL_TENANT_VENDOR_ID = 867602;
const CATEGORY_SLUG = `audit-vendor-category-${VENDOR_ID}`;
const prisma = tenantPrisma();

async function seedVendors() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const raw = tx as unknown as {
      $executeRawUnsafe: (sql: string) => Promise<unknown>;
      $queryRawUnsafe: (sql: string) => Promise<Array<{ id: number }>>;
    };
    await raw.$executeRawUnsafe(`INSERT INTO roles (id, name, updated_at) VALUES (9002, 'VENDOR', NOW()) ON CONFLICT DO NOTHING`);
    const roles = await raw.$queryRawUnsafe(`SELECT id FROM roles WHERE name = 'VENDOR' LIMIT 1`);
    const roleId = roles[0]?.id;
    await raw.$executeRawUnsafe(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
      VALUES (${VENDOR_ID}, 1, 'product-write-vendor@example.test', 'x', 'Product', 'Vendor', ${roleId}, NOW()) ON CONFLICT (id) DO NOTHING`);
    await raw.$executeRawUnsafe(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
      VALUES (${NULL_TENANT_VENDOR_ID}, NULL, 'product-write-null-vendor@example.test', 'x', 'Null', 'Tenant', ${roleId}, NOW()) ON CONFLICT (id) DO NOTHING`);
  });
}

describeDb('record-derived vendor product writes', () => {
  beforeAllDb(async () => { await seedVendors(); });

  afterAllDb(async () => {
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const raw = tx as unknown as { $executeRawUnsafe: (sql: string) => Promise<unknown> };
      await raw.$executeRawUnsafe(`DELETE FROM products WHERE vendor_id IN (${VENDOR_ID}, ${NULL_TENANT_VENDOR_ID})`);
      await raw.$executeRawUnsafe(`DELETE FROM product_categories WHERE slug = '${CATEGORY_SLUG}'`);
      await raw.$executeRawUnsafe(`DELETE FROM users WHERE id IN (${VENDOR_ID}, ${NULL_TENANT_VENDOR_ID})`);
    });
  });

  itDb('creates, updates, deletes and bulk-creates vendor products without an ambient tenant header', async () => {
    const created = await createProduct({
      vendorId: VENDOR_ID,
      name: `Vendor CRUD ${Date.now()}`,
      description: 'Product CRUD tenant-context regression',
      price: 1500,
      stock: 4,
      productType: 'PHYSICAL',
    });
    expect(created.tenant_id).toBe(1);
    expect(created.vendor_id).toBe(VENDOR_ID);

    const updated = await updateProduct(created.id, VENDOR_ID, { price: 1800, stock: 8 });
    expect(Number(updated.price)).toBe(1800);
    expect(updated.stock).toBe(8);

    await expect(deleteProduct(created.id, VENDOR_ID)).resolves.toMatchObject({ deleted: true });
    const inactive = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.product.findUnique({ where: { id: created.id } }));
    expect(inactive?.status).toBe('INACTIVE');

    const bulk = await bulkCreateProducts(VENDOR_ID, [{
      name: `Vendor bulk ${Date.now()}`,
      price: 2500,
      stock: 3,
      categorySlug: CATEGORY_SLUG,
    }]);
    expect(bulk.created).toBe(1);
    expect(bulk.failed).toHaveLength(0);
    const imported = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.product.findFirst({ where: { vendor_id: VENDOR_ID, name: { startsWith: 'Vendor bulk ' } } }));
    expect(imported?.tenant_id).toBe(1);
    expect(imported?.category_id).not.toBeNull();
  });

  itDb('rejects a vendor with a null tenant instead of granting platform context', async () => {
    await expect(createProduct({
      vendorId: NULL_TENANT_VENDOR_ID,
      name: `Null tenant product ${Date.now()}`,
      price: 1000,
    })).rejects.toMatchObject({ code: 'VENDOR_TENANT_REQUIRED', statusCode: 403 });
  });
});
