import { expect } from 'vitest';
import {
  afterAllDb,
  beforeAllDb,
  describeDb,
  itDb,
  TEST_SUPER_CONTEXT,
  uniq,
} from './dbGate.js';
import {
  runWithTenantContext,
  withTenantContext,
  type RequestContext,
} from '../src/config/database.js';
import { createPaymentIntent } from '../src/services/paymentIntentEngine.service.js';

let tenantA: number | null = null;
let tenantB: number | null = null;
const intentKeys: string[] = [];

function customerContext(tenantId: number): RequestContext {
  return {
    tenantId,
    userId: 930_000_002,
    platformRole: 'CUSTOMER',
    tenantRole: 'CUSTOMER',
    serviceIdentity: 'payment-intent-caller-rls-test',
    requestId: 'payment-intent-caller-rls-test',
  };
}

async function cleanup() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    if (intentKeys.length) await tx.paymentIntent.deleteMany({ where: { intent_key: { in: intentKeys } } });
    if (tenantA !== null) await tx.tenant.deleteMany({ where: { id: tenantA } });
    if (tenantB !== null) await tx.tenant.deleteMany({ where: { id: tenantB } });

    tenantA = null;
    tenantB = null;
    intentKeys.length = 0;
  });
}

async function seed() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const suffix = uniq();
    const [a, b] = await Promise.all([
      tx.tenant.create({
        data: { name: `payment-intent-caller-a-${suffix}`, slug: `payment-intent-caller-a-${suffix}` },
        select: { id: true },
      }),
      tx.tenant.create({
        data: { name: `payment-intent-caller-b-${suffix}`, slug: `payment-intent-caller-b-${suffix}` },
        select: { id: true },
      }),
    ]);
    tenantA = a.id;
    tenantB = b.id;
  });
}

describeDb('Payment Intent creation derives and enforces request tenant scope', () => {
  beforeAllDb(async () => {
    await cleanup();
    await seed();
  }, 60_000);

  afterAllDb(cleanup, 60_000);

  itDb('stamps a tenant-owned intent from the active request context when omitted', async () => {
    const targetTenantId = tenantA;
    if (targetTenantId === null) throw new Error('Payment Intent tenant fixture was not seeded');
    const intentKey = `RLS-CONTEXT-${uniq()}`;
    intentKeys.push(intentKey);

    const intent = await runWithTenantContext(customerContext(targetTenantId), () =>
      createPaymentIntent({ intentKey, amount: 420, currency: 'NGN' }),
    );

    expect(intent.tenant_id).toBe(targetTenantId);
  }, 60_000);

  itDb('rejects a body tenant that conflicts with the active request tenant', async () => {
    const activeTenantId = tenantA;
    const bodyTenantId = tenantB;
    if (activeTenantId === null || bodyTenantId === null) {
      throw new Error('Payment Intent tenant fixtures were not seeded');
    }
    const intentKey = `RLS-MISMATCH-${uniq()}`;
    intentKeys.push(intentKey);

    await expect(
      runWithTenantContext(customerContext(activeTenantId), () =>
        createPaymentIntent({ intentKey, tenantId: bodyTenantId, amount: 420, currency: 'NGN' }),
      ),
    ).rejects.toThrow();

    const row = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.paymentIntent.findUnique({ where: { intent_key: intentKey } }),
    );
    expect(row).toBeNull();
  }, 60_000);
});
