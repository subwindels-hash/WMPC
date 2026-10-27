import { expect } from 'vitest';
import {
  afterAllDb,
  beforeAllDb,
  describeDb,
  itDb,
  tenantPrisma,
  TEST_SUPER_CONTEXT,
  uniq,
} from './dbGate.js';
import {
  runWithTenantContext,
  withTenantContext,
  type RequestContext,
} from '../src/config/database.js';
import { gateways } from '../src/services/paymentGateway.service.js';
import { processEngineWebhook } from '../src/services/paymentExecution.service.js';

const prisma = tenantPrisma();
const fixtures: Array<{ intentId: number; intentKey: string; eventId: string }> = [];
let primaryTenantId: number | null = null;
let spoofTenantId: number | null = null;

const callerContext = (tenantId: number | null): RequestContext => ({
  tenantId,
  userId: null,
  platformRole: null,
  tenantRole: null,
  serviceIdentity: null,
  requestId: 'payment-webhook-untrusted-context',
});

async function cleanup() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    for (const fixture of fixtures) {
      await tx.webhookInboundEvent.deleteMany({ where: { event_id: fixture.eventId } });
      await tx.financialDomainEvent.deleteMany({
        where: { event_key: { in: [`pi:${fixture.intentKey}:succeeded`, `settle:${fixture.intentKey}:unattributable`] } },
      });
      await tx.paymentIntent.deleteMany({ where: { intent_key: fixture.intentKey } });
    }
    fixtures.length = 0;
    primaryTenantId = null;

    if (spoofTenantId !== null) {
      await tx.tenant.deleteMany({ where: { id: spoofTenantId } });
      spoofTenantId = null;
    }
  });
}

async function seed() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const primaryTenant = await tx.tenant.findFirst();
    if (!primaryTenant) throw new Error('primary tenant fixture is required');
    primaryTenantId = primaryTenant.id;

    const spoofTenant = await tx.tenant.create({
      data: {
        name: `Webhook spoof test ${uniq()}`,
        slug: `webhook-spoof-${uniq()}`,
      },
    });
    spoofTenantId = spoofTenant.id;

    for (let index = 0; index < 2; index += 1) {
      const intentKey = `rls-webhook-${uniq()}`;
      const eventId = `rls-webhook-event-${uniq()}`;
      const intent = await tx.paymentIntent.create({
        data: {
          intent_key: intentKey,
          tenant_id: primaryTenant.id,
          amount: 125,
          currency: 'NGN',
          status: 'PROCESSING',
          selected_provider: 'PAYSTACK',
          customer_id: null,
        },
      });
      fixtures.push({ intentId: intent.id, intentKey, eventId });
    }
  });
}

async function deliverVerifiedWebhook(
  fixture: { intentKey: string; eventId: string },
  context: RequestContext,
) {
  const adapter = gateways.PAYSTACK;
  const originalIsConfigured = adapter.isConfigured;
  const originalVerifyWebhook = adapter.verifyWebhook;
  adapter.isConfigured = () => true;
  adapter.verifyWebhook = async () => ({ status: 'SUCCESS', reference: fixture.intentKey, amount: 125, currency: 'NGN' });

  try {
    return await runWithTenantContext(context, () =>
      processEngineWebhook(
        'PAYSTACK',
        {},
        JSON.stringify({ id: fixture.eventId, event: 'charge.success', data: { reference: fixture.intentKey } }),
      ),
    );
  } finally {
    adapter.isConfigured = originalIsConfigured;
    adapter.verifyWebhook = originalVerifyWebhook;
  }
}

describeDb('public payment-intent webhooks resolve tenant scope from the verified intent', () => {
  beforeAllDb(async () => {
    await cleanup();
    await seed();
  }, 60_000);

  afterAllDb(cleanup, 60_000);

  itDb('settles the matching tenant intent without trusting an absent or forged X-Tenant-ID', async () => {
    const targetTenantId = primaryTenantId;
    const unrelatedTenantId = spoofTenantId;
    if (fixtures.length !== 2 || targetTenantId === null || unrelatedTenantId === null) {
      throw new Error('payment webhook fixtures were not seeded');
    }

    // Public webhooks commonly have no tenant header. Also try a valid but
    // unrelated tenant header to prove the provider reference, not the caller,
    // determines the transaction scope.
    const headerless = await deliverVerifiedWebhook(fixtures[0], callerContext(null));
    const forgedTenant = await deliverVerifiedWebhook(fixtures[1], callerContext(spoofTenantId));

    expect(headerless).toMatchObject({ handled: true, duplicate: false, intentStatus: 'SUCCEEDED' });
    expect(forgedTenant).toMatchObject({ handled: true, duplicate: false, intentStatus: 'SUCCEEDED' });

    for (const fixture of fixtures) {
      const updatedIntent = await withTenantContext(callerContext(targetTenantId), (tx) =>
        tx.paymentIntent.findUnique({ where: { id: fixture.intentId } }),
      );
      expect(updatedIntent?.status).toBe('SUCCEEDED');

      const inbound = await withTenantContext(callerContext(targetTenantId), (tx) =>
        tx.webhookInboundEvent.findFirst({ where: { event_id: fixture.eventId } }),
      );
      expect(inbound?.tenant_id).toBe(targetTenantId);
      expect(inbound?.status).toBe('PROCESSED');

      const isolatedFromUnrelatedTenant = await withTenantContext(callerContext(unrelatedTenantId), async (tx) => ({
        intent: await tx.paymentIntent.findUnique({ where: { id: fixture.intentId } }),
        event: await tx.webhookInboundEvent.findFirst({ where: { event_id: fixture.eventId } }),
      }));
      expect(isolatedFromUnrelatedTenant.intent).toBeNull();
      expect(isolatedFromUnrelatedTenant.event).toBeNull();
    }

    // A provider retry with the same verified event id is acknowledged as a
    // duplicate. It must not re-run the settle/reconciliation side effect (the
    // unattributable fixture emits one deterministic financial event).
    const duplicate = await deliverVerifiedWebhook(fixtures[0], callerContext(unrelatedTenantId));
    expect(duplicate).toMatchObject({ handled: false, duplicate: true, eventId: fixtures[0].eventId });

    const duplicateState = await withTenantContext(callerContext(targetTenantId), async (tx) => ({
      eventRows: await tx.webhookInboundEvent.findMany({ where: { event_id: fixtures[0].eventId } }),
      settlementEvents: await tx.financialDomainEvent.findMany({
        where: { event_key: `settle:${fixtures[0].intentKey}:unattributable` },
      }),
      intent: await tx.paymentIntent.findUnique({ where: { id: fixtures[0].intentId } }),
    }));
    expect(duplicateState.eventRows).toHaveLength(1);
    expect(duplicateState.eventRows[0]?.status).toBe('DUPLICATE');
    expect(duplicateState.settlementEvents).toHaveLength(1);
    expect(duplicateState.intent?.status).toBe('SUCCEEDED');
  }, 60_000);
});
