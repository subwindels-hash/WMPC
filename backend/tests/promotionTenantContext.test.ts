import { describe, expect } from 'vitest';
import { withTenantContext } from '../src/config/database.js';
import { createPromotion, listMyPromotions } from '../src/services/promotion.service.js';
import { afterAllDb, beforeAllDb, describeDb, itDb, TEST_SUPER_CONTEXT } from './dbGate.js';

const VENDOR_ID = 867401;

async function seedVendor() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const raw = tx as unknown as {
      $executeRawUnsafe: (sql: string) => Promise<unknown>;
      $queryRawUnsafe: (sql: string) => Promise<Array<{ id: number }>>;
    };
    await raw.$executeRawUnsafe(`INSERT INTO roles (id, name, updated_at) VALUES (9002, 'VENDOR', NOW()) ON CONFLICT DO NOTHING`);
    const rows = await raw.$queryRawUnsafe(`SELECT id FROM roles WHERE name = 'VENDOR' LIMIT 1`);
    const roleId = rows[0]?.id;
    await raw.$executeRawUnsafe(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
      VALUES (${VENDOR_ID}, 1, 'promotion-tenant-vendor@example.test', 'x', 'Promotion', 'Vendor', ${roleId}, NOW())
      ON CONFLICT (id) DO NOTHING`);
  });
}

describeDb('promotion tenant ownership', () => {
  beforeAllDb(async () => { await seedVendor(); });

  afterAllDb(async () => {
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const raw = tx as unknown as { $executeRawUnsafe: (sql: string) => Promise<unknown> };
      await raw.$executeRawUnsafe(`DELETE FROM promotions WHERE created_by = ${VENDOR_ID}`);
      await raw.$executeRawUnsafe(`DELETE FROM users WHERE id = ${VENDOR_ID}`);
    });
  });

  itDb('creates and lists promotions inside the persisted vendor tenant and vendor scope', async () => {
    const created = await createPromotion({
      name: `Tenant scoped promotion ${Date.now()}`,
      discountValue: 15,
      scope: 'VENDOR',
      createdBy: VENDOR_ID,
    });

    expect(created.tenant_id).toBe(1);
    expect(created.scope).toBe('VENDOR');
    expect(created.scope_id).toBe(VENDOR_ID);
    const ownPromotions = await listMyPromotions(VENDOR_ID);
    expect(ownPromotions.some((promotion) => promotion.id === created.id)).toBe(true);
  });

  itDb('rejects vendor attempts to create marketplace-wide or other-vendor promotions', async () => {
    await expect(createPromotion({
      name: `Forbidden global promotion ${Date.now()}`,
      discountValue: 15,
      scope: 'GLOBAL',
      createdBy: VENDOR_ID,
    })).rejects.toMatchObject({ code: 'PROMOTION_SCOPE_FORBIDDEN', statusCode: 403 });

    await expect(createPromotion({
      name: `Forbidden other-vendor promotion ${Date.now()}`,
      discountValue: 15,
      scope: 'VENDOR',
      scopeId: VENDOR_ID + 1,
      createdBy: VENDOR_ID,
    })).rejects.toMatchObject({ code: 'PROMOTION_SCOPE_FORBIDDEN', statusCode: 403 });
  });
});
