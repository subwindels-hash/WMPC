import { expect } from 'vitest';
import {
  afterAllDb,
  beforeAllDb,
  describeDb,
  itDb,
  TEST_SUPER_CONTEXT,
  uniq,
} from './dbGate.js';
import { runWithTenantContext, withTenantContext } from '../src/config/database.js';
import { createVendorSettlement } from '../src/services/vendorSettlement.service.js';

let tenantId: number | null = null;
let vendorId: number | null = null;
let settlementId: number | null = null;
let eventKey: string | null = null;

async function cleanup() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    if (eventKey) await tx.financialDomainEvent.deleteMany({ where: { event_key: eventKey } });
    if (settlementId !== null) {
      await tx.settlementAuditEntry.deleteMany({ where: { settlement_id: settlementId } });
      await tx.vendorSettlement.deleteMany({ where: { id: settlementId } });
    }
    if (vendorId !== null) await tx.user.deleteMany({ where: { id: vendorId } });
    if (tenantId !== null) await tx.tenant.deleteMany({ where: { id: tenantId } });

    tenantId = null;
    vendorId = null;
    settlementId = null;
    eventKey = null;
  });
}

async function seed() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const suffix = uniq();
    const tenant = await tx.tenant.create({
      data: { name: `vendor-settlement-create-${suffix}`, slug: `vendor-settlement-create-${suffix}` },
      select: { id: true },
    });
    tenantId = tenant.id;

    const vendorRole = await tx.role.findUnique({ where: { name: 'VENDOR' }, select: { id: true } });
    if (!vendorRole) throw new Error('VENDOR role fixture is required');
    const vendor = await tx.user.create({
      data: {
        tenant_id: tenant.id,
        email: `vendor-settlement-create-${suffix}@example.test`,
        password_hash: 'not-a-login-credential',
        first_name: 'Settlement',
        last_name: 'Vendor',
        role_id: vendorRole.id,
      },
      select: { id: true },
    });
    vendorId = vendor.id;
  });
}

describeDb('Vendor settlement creation inherits the persisted vendor tenant', () => {
  beforeAllDb(async () => {
    await cleanup();
    await seed();
  }, 60_000);

  afterAllDb(cleanup, 60_000);

  itDb('attributes a platform-admin settlement and event when tenantId is omitted', async () => {
    const targetTenantId = tenantId;
    const targetVendorId = vendorId;
    if (targetTenantId === null || targetVendorId === null) {
      throw new Error('Vendor-settlement fixtures were not seeded');
    }

    const settlement = await runWithTenantContext(TEST_SUPER_CONTEXT, () =>
      createVendorSettlement({ vendorId: targetVendorId, vendorCategory: 'GENERAL', grossAmount: 1_000 }),
    );
    settlementId = settlement.id;
    eventKey = `stl:${settlement.settlement_ref}:created`;

    const result = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const [storedSettlement, event] = await Promise.all([
        tx.vendorSettlement.findUnique({ where: { id: settlement.id } }),
        tx.financialDomainEvent.findUnique({ where: { event_key: eventKey! } }),
      ]);
      return { storedSettlement, event };
    });

    expect(result.storedSettlement?.tenant_id).toBe(targetTenantId);
    expect(result.event?.event_type).toBe('settlement.created');
    expect(result.event?.tenant_id).toBe(targetTenantId);
    expect(result.event?.payload).toMatchObject({ tenant_id: targetTenantId });
  }, 60_000);
});
