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
import { selectProvider } from '../src/services/paymentIntentEngine.service.js';

let tenantId: number | null = null;
let intentId: number | null = null;

async function cleanup() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    if (intentId !== null) {
      await tx.routingDecision.deleteMany({ where: { intent_id: intentId } });
      await tx.paymentIntent.deleteMany({ where: { id: intentId } });
    }
    if (tenantId !== null) await tx.tenant.deleteMany({ where: { id: tenantId } });

    tenantId = null;
    intentId = null;
  });
}

async function seed() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const suffix = uniq();
    const tenant = await tx.tenant.create({
      data: { name: `payment-routing-tenant-${suffix}`, slug: `payment-routing-tenant-${suffix}` },
      select: { id: true },
    });
    tenantId = tenant.id;

    const intent = await tx.paymentIntent.create({
      data: {
        intent_key: `RLS-ROUTING-${suffix}`,
        tenant_id: tenant.id,
        amount: 500,
        currency: 'NGN',
        status: 'CREATED',
      },
      select: { id: true },
    });
    intentId = intent.id;
  });
}

describeDb('Payment Intent routing decisions inherit the linked intent tenant', () => {
  beforeAllDb(async () => {
    await cleanup();
    await seed();
  }, 60_000);

  afterAllDb(cleanup, 60_000);

  itDb('attributes a platform-admin routing decision to the persisted intent tenant', async () => {
    const targetTenantId = tenantId;
    const targetIntentId = intentId;
    if (targetTenantId === null || targetIntentId === null) {
      throw new Error('Payment-routing fixtures were not seeded');
    }

    await runWithTenantContext(TEST_SUPER_CONTEXT, () =>
      selectProvider(targetIntentId, 'TEST', ['RLS tenant audit'], 99.5),
    );

    const result = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const [decision, intent] = await Promise.all([
        tx.routingDecision.findFirst({ where: { intent_id: targetIntentId } }),
        tx.paymentIntent.findUnique({ where: { id: targetIntentId } }),
      ]);
      return { decision, intent };
    });

    expect(result.decision?.tenant_id).toBe(targetTenantId);
    expect(result.intent?.selected_provider).toBe('TEST');
  }, 60_000);
});
