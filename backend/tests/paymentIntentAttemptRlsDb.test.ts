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
import { recordAttempt } from '../src/services/paymentIntentEngine.service.js';

let tenantId: number | null = null;
let intentId: number | null = null;
let idempotencyKey: string | null = null;

async function cleanup() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    if (idempotencyKey) await tx.paymentAttempt.deleteMany({ where: { idempotency_key: idempotencyKey } });
    if (intentId !== null) await tx.paymentIntent.deleteMany({ where: { id: intentId } });
    if (tenantId !== null) await tx.tenant.deleteMany({ where: { id: tenantId } });

    tenantId = null;
    intentId = null;
    idempotencyKey = null;
  });
}

async function seed() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const suffix = uniq();
    const tenant = await tx.tenant.create({
      data: { name: `payment-attempt-tenant-${suffix}`, slug: `payment-attempt-tenant-${suffix}` },
      select: { id: true },
    });
    tenantId = tenant.id;
    idempotencyKey = `RLS-ATTEMPT-${suffix}`;

    const intent = await tx.paymentIntent.create({
      data: {
        intent_key: `RLS-ATTEMPT-INTENT-${suffix}`,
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

describeDb('Payment Intent attempts inherit the linked intent tenant', () => {
  beforeAllDb(async () => {
    await cleanup();
    await seed();
  }, 60_000);

  afterAllDb(cleanup, 60_000);

  itDb('attributes a platform-admin attempt to the persisted intent tenant', async () => {
    const targetTenantId = tenantId;
    const targetIntentId = intentId;
    const targetIdempotencyKey = idempotencyKey;
    if (
      targetTenantId === null ||
      targetIntentId === null ||
      targetIdempotencyKey === null
    ) {
      throw new Error('Payment-attempt fixtures were not seeded');
    }

    const attempt = await runWithTenantContext(TEST_SUPER_CONTEXT, () =>
      recordAttempt({
        intentId: targetIntentId,
        attemptNumber: 1,
        provider: 'TEST',
        idempotencyKey: targetIdempotencyKey,
      }),
    );

    expect(attempt.tenant_id).toBe(targetTenantId);
  }, 60_000);
});
