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
import { createDispute } from '../src/services/paymentIntentEngine.service.js';

let tenantId: number | null = null;
let intentId: number | null = null;
let intentKey: string | null = null;
let eventKey: string | null = null;

async function cleanup() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    if (eventKey) await tx.financialDomainEvent.deleteMany({ where: { event_key: eventKey } });
    if (intentId !== null) {
      await tx.paymentDispute.deleteMany({ where: { intent_id: intentId } });
      await tx.paymentIntent.deleteMany({ where: { id: intentId } });
    }
    if (tenantId !== null) await tx.tenant.deleteMany({ where: { id: tenantId } });

    tenantId = null;
    intentId = null;
    intentKey = null;
    eventKey = null;
  });
}

async function seed() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const suffix = uniq();
    const tenant = await tx.tenant.create({
      data: { name: `payment-dispute-event-${suffix}`, slug: `payment-dispute-event-${suffix}` },
      select: { id: true },
    });
    tenantId = tenant.id;
    intentKey = `RLS-DISPUTE-${suffix}`;
    eventKey = `pi:${intentKey}:disputed`;

    const intent = await tx.paymentIntent.create({
      data: {
        intent_key: intentKey,
        tenant_id: tenant.id,
        amount: 500,
        currency: 'NGN',
        status: 'PENDING',
      },
      select: { id: true },
    });
    intentId = intent.id;
  });
}

describeDb('Payment Intent disputes inherit the linked intent tenant', () => {
  beforeAllDb(async () => {
    await cleanup();
    await seed();
  }, 60_000);

  afterAllDb(cleanup, 60_000);

  itDb('attributes the dispute and event when a platform admin omits tenantId', async () => {
    const targetTenantId = tenantId;
    const targetIntentId = intentId;
    const targetEventKey = eventKey;
    if (
      targetTenantId === null ||
      targetIntentId === null ||
      targetEventKey === null
    ) {
      throw new Error('Payment-dispute fixtures were not seeded');
    }

    // The authenticated route permits SUPER_ADMIN. Its platform-wide context
    // has no tenant GUC, so the linked intent is the authoritative tenant.
    await runWithTenantContext(TEST_SUPER_CONTEXT, () =>
      createDispute({ intentId: targetIntentId, amount: 500, provider: 'TEST', reason: 'RLS tenant audit' }),
    );

    const result = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const [dispute, event] = await Promise.all([
        tx.paymentDispute.findFirst({ where: { intent_id: targetIntentId } }),
        tx.financialDomainEvent.findUnique({ where: { event_key: targetEventKey } }),
      ]);
      return { dispute, event };
    });

    expect(result.dispute?.tenant_id).toBe(targetTenantId);
    expect(result.event?.event_type).toBe('payment_intent.disputed');
    expect(result.event?.tenant_id).toBe(targetTenantId);
    expect(result.event?.payload).toMatchObject({ tenant_id: targetTenantId });
  }, 60_000);
});
