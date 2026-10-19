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
import { createReconciliationCase } from '../src/services/paymentIntentEngine.service.js';

let tenantId: number | null = null;
let reconciliationId: number | null = null;

async function cleanup() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    if (reconciliationId !== null) {
      await tx.reconciliationCase.deleteMany({ where: { record_id: reconciliationId } });
      await tx.reconciliationRecord.deleteMany({ where: { id: reconciliationId } });
    }
    if (tenantId !== null) await tx.tenant.deleteMany({ where: { id: tenantId } });

    tenantId = null;
    reconciliationId = null;
  });
}

async function seed() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const suffix = uniq();
    const tenant = await tx.tenant.create({
      data: { name: `payment-reconciliation-case-${suffix}`, slug: `payment-reconciliation-case-${suffix}` },
      select: { id: true },
    });
    tenantId = tenant.id;

    const record = await tx.reconciliationRecord.create({
      data: {
        tenant_id: tenant.id,
        provider_transaction_id: `RLS-RECON-CASE-${suffix}`,
        wmpc_amount: 500,
        provider_amount: 480,
        match: false,
        discrepancy: 20,
        status: 'MISMATCHED',
      },
      select: { id: true },
    });
    reconciliationId = record.id;
  });
}

describeDb('Payment Intent reconciliation cases inherit the linked record tenant', () => {
  beforeAllDb(async () => {
    await cleanup();
    await seed();
  }, 60_000);

  afterAllDb(cleanup, 60_000);

  itDb('attributes a platform-admin case to its reconciliation record tenant', async () => {
    const targetTenantId = tenantId;
    const targetRecordId = reconciliationId;
    if (targetTenantId === null || targetRecordId === null) {
      throw new Error('Reconciliation-case fixtures were not seeded');
    }

    const createdCase = await runWithTenantContext(TEST_SUPER_CONTEXT, () =>
      createReconciliationCase({ recordId: targetRecordId, caseType: 'MISSING_PAYMENT', detail: 'RLS tenant audit' }),
    );

    const result = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const [storedCase, updatedRecord] = await Promise.all([
        tx.reconciliationCase.findUnique({ where: { id: createdCase.id } }),
        tx.reconciliationRecord.findUnique({ where: { id: targetRecordId } }),
      ]);
      return { storedCase, updatedRecord };
    });

    expect(result.storedCase?.tenant_id).toBe(targetTenantId);
    expect(result.updatedRecord?.status).toBe('FAILED');
  }, 60_000);
});
