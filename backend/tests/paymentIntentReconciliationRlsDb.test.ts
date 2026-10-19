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
import { createReconciliation } from '../src/services/paymentIntentEngine.service.js';

let tenantId: number | null = null;
let intentId: number | null = null;
let reconciliationId: number | null = null;
let eventKey: string | null = null;

async function cleanup() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    if (eventKey) await tx.financialDomainEvent.deleteMany({ where: { event_key: eventKey } });
    if (reconciliationId !== null) {
      await tx.reconciliationRecord.deleteMany({ where: { id: reconciliationId } });
    }
    if (intentId !== null) await tx.paymentIntent.deleteMany({ where: { id: intentId } });
    if (tenantId !== null) await tx.tenant.deleteMany({ where: { id: tenantId } });

    tenantId = null;
    intentId = null;
    reconciliationId = null;
    eventKey = null;
  });
}

async function seed() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const suffix = uniq();
    const tenant = await tx.tenant.create({
      data: { name: `payment-reconciliation-event-${suffix}`, slug: `payment-reconciliation-event-${suffix}` },
      select: { id: true },
    });
    tenantId = tenant.id;

    const intent = await tx.paymentIntent.create({
      data: {
        intent_key: `RLS-RECON-${suffix}`,
        tenant_id: tenant.id,
        amount: 500,
        currency: 'NGN',
        status: 'SUCCEEDED',
      },
      select: { id: true },
    });
    intentId = intent.id;
  });
}

describeDb('Payment Intent reconciliation inherits the linked intent tenant', () => {
  beforeAllDb(async () => {
    await cleanup();
    await seed();
  }, 60_000);

  afterAllDb(cleanup, 60_000);

  itDb('attributes a mismatch record and event under platform-admin context', async () => {
    const targetTenantId = tenantId;
    const targetIntentId = intentId;
    if (targetTenantId === null || targetIntentId === null) {
      throw new Error('Payment reconciliation fixtures were not seeded');
    }

    // Simulate an authenticated platform-admin operation without a tenant GUC.
    const record = await runWithTenantContext(TEST_SUPER_CONTEXT, () =>
      createReconciliation({
        intentId: targetIntentId,
        providerTransactionId: `RLS-RECON-${uniq()}`,
        wmpcAmount: 500,
        providerAmount: 480,
        notes: 'RLS tenant audit',
      }),
    );
    reconciliationId = record.id;
    eventKey = `recon:${record.id}:mismatch`;

    const result = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const [storedRecord, event] = await Promise.all([
        tx.reconciliationRecord.findUnique({ where: { id: record.id } }),
        tx.financialDomainEvent.findUnique({ where: { event_key: eventKey! } }),
      ]);
      return { storedRecord, event };
    });

    expect(result.storedRecord?.tenant_id).toBe(targetTenantId);
    expect(result.event?.event_type).toBe('payment.reconciliation_mismatch');
    expect(result.event?.tenant_id).toBe(targetTenantId);
    expect(result.event?.payload).toMatchObject({ tenant_id: targetTenantId });
  }, 60_000);
});
