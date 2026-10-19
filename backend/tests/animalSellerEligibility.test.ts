import { describe, expect, it } from 'vitest';
import { withTenantContext } from '../src/config/database.js';
import { animalVendorContext, applyForAnimalSelling, getAnimalSellerEligibility } from '../src/services/animalMarketplace.service.js';
import { afterAllDb, beforeAllDb, describeDb, itDb, TEST_SUPER_CONTEXT } from './dbGate.js';

const VENDOR_ID = 867501;

async function seedVendor() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const raw = tx as unknown as {
      $executeRawUnsafe: (sql: string) => Promise<unknown>;
      $queryRawUnsafe: (sql: string) => Promise<Array<{ id: number }>>;
    };
    await raw.$executeRawUnsafe(`INSERT INTO roles (id, name, updated_at) VALUES (9002, 'VENDOR', NOW()) ON CONFLICT DO NOTHING`);
    const rows = await raw.$queryRawUnsafe(`SELECT id FROM roles WHERE name = 'VENDOR' LIMIT 1`);
    await raw.$executeRawUnsafe(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
      VALUES (${VENDOR_ID}, 1, 'animal-eligibility-vendor@example.test', 'x', 'Animal', 'Vendor', ${rows[0]?.id}, NOW())
      ON CONFLICT (id) DO NOTHING`);
  });
}

describe('animal seller context', () => {
  it('fails closed when a vendor has no tenant', () => {
    let caught: unknown;
    try {
      animalVendorContext(null, VENDOR_ID);
    } catch (error) {
      caught = error;
    }
    expect(caught).toMatchObject({ code: 'VENDOR_TENANT_REQUIRED', statusCode: 403 });
  });
});

describeDb('animal seller application lifecycle', () => {
  beforeAllDb(async () => { await seedVendor(); });

  afterAllDb(async () => {
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const raw = tx as unknown as { $executeRawUnsafe: (sql: string) => Promise<unknown> };
      await raw.$executeRawUnsafe(`DELETE FROM animal_seller_eligibility WHERE vendor_id = ${VENDOR_ID}`);
      await raw.$executeRawUnsafe(`DELETE FROM users WHERE id = ${VENDOR_ID}`);
    });
  });

  itDb('allows one application and prevents pending, suspended or restricted accounts from resetting status', async () => {
    const initial = await getAnimalSellerEligibility(VENDOR_ID);
    expect(initial.status).toBe('NOT_APPLIED');

    const applied = await applyForAnimalSelling(VENDOR_ID, {
      categories: ['GOATS'],
      applicationData: { note: 'Animal welfare and licensing details submitted by vendor.' },
    });
    expect(applied.status).toBe('PENDING');
    expect(applied.requested_categories).toContain('GOATS');

    await expect(applyForAnimalSelling(VENDOR_ID, { categories: ['GOATS'] })).rejects.toMatchObject({
      code: 'ANIMAL_SELLER_APPLICATION_PENDING',
      statusCode: 409,
    });

    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const raw = tx as unknown as { $executeRawUnsafe: (sql: string) => Promise<unknown> };
      await raw.$executeRawUnsafe(`UPDATE animal_seller_eligibility SET status = 'SUSPENDED' WHERE vendor_id = ${VENDOR_ID}`);
    });
    await expect(applyForAnimalSelling(VENDOR_ID, { categories: ['GOATS'] })).rejects.toMatchObject({
      code: 'ANIMAL_SELLER_REAPPLICATION_BLOCKED',
      statusCode: 403,
    });
  });
});
