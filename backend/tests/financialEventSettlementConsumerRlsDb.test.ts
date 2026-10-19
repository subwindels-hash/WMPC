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
import { dispatchFinancialEvent } from '../src/services/financialEvents.service.js';
import '../src/services/financialEventConsumers.js';

let tenantId: number | null = null;
let eventId: number | null = null;
let eventKey: string | null = null;
let intentId: number | null = null;
let settlementRefs: string[] = [];

const WORKER_CONTEXT: RequestContext = {
  tenantId: null,
  userId: null,
  platformRole: null,
  tenantRole: null,
  serviceIdentity: null,
  requestId: 'financial-event-settlement-consumer-test',
};

async function cleanup() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const settlements = intentId === null
      ? []
      : await tx.vendorSettlement.findMany({
          where: { intent_id: intentId },
          select: { id: true, settlement_ref: true },
        });
    const settlementIds = settlements.map((row) => row.id);
    settlementRefs = [...new Set([...settlementRefs, ...settlements.map((row) => row.settlement_ref)])];

    if (settlementIds.length) {
      await tx.settlementAuditEntry.deleteMany({ where: { settlement_id: { in: settlementIds } } });
      await tx.vendorSettlement.deleteMany({ where: { id: { in: settlementIds } } });
    }
    const eventKeys = [
      ...(eventKey ? [eventKey] : []),
      ...settlementRefs.map((ref) => `stl:${ref}:created`),
    ];
    if (eventKeys.length) await tx.financialDomainEvent.deleteMany({ where: { event_key: { in: eventKeys } } });
    if (tenantId !== null) await tx.tenant.deleteMany({ where: { id: tenantId } });

    tenantId = null;
    eventId = null;
    eventKey = null;
    intentId = null;
    settlementRefs = [];
  });
}

async function seed() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const suffix = uniq();
    const tenant = await tx.tenant.create({
      data: { name: `financial-event-settlement-${suffix}`, slug: `financial-event-settlement-${suffix}` },
      select: { id: true },
    });
    tenantId = tenant.id;
    intentId = 900_000_000 + (Date.now() % 1_000_000);
    eventKey = `rls-financial-event-settlement-${suffix}`;
    const event = await tx.financialDomainEvent.create({
      data: {
        event_key: eventKey,
        event_type: 'payment_intent.succeeded',
        tenant_id: tenant.id,
        emitted_by: 'PAYMENT_ENGINE',
        status: 'RECEIVED',
        payload: {
          tenant_id: tenant.id,
          vendor_id: 910000003,
          merchant_id: 910000003,
          intent_id: intentId,
          amount: 1250,
          vendor_category: 'GENERAL',
          product_type: 'PHYSICAL',
        },
      },
    });
    eventId = event.id;
  });
}

describeDb('financial-event settlement consumer deduplication is tenant-scoped', () => {
  beforeAllDb(async () => {
    await cleanup();
    await seed();
  }, 60_000);

  afterAllDb(cleanup, 60_000);

  itDb('replaying a succeeded-payment event does not create a second tenant settlement', async () => {
    const targetTenantId = tenantId;
    const targetEventId = eventId;
    const targetIntentId = intentId;
    if (targetTenantId === null || targetEventId === null || targetIntentId === null) {
      throw new Error('Financial event settlement fixtures were not seeded');
    }

    const firstDispatch = await runWithTenantContext(WORKER_CONTEXT, () => dispatchFinancialEvent(targetEventId));
    const afterFirstDispatch = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.vendorSettlement.findMany({
        where: { intent_id: targetIntentId, tenant_id: targetTenantId },
        select: { id: true, settlement_ref: true },
      }),
    );
    expect(afterFirstDispatch, JSON.stringify(firstDispatch.deliveries)).toHaveLength(1);
    settlementRefs = afterFirstDispatch.map((row) => row.settlement_ref);

    await runWithTenantContext(WORKER_CONTEXT, () => dispatchFinancialEvent(targetEventId));
    const afterReplay = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.vendorSettlement.findMany({
        where: { intent_id: targetIntentId, tenant_id: targetTenantId },
        select: { id: true, settlement_ref: true },
      }),
    );

    expect(afterReplay).toEqual(afterFirstDispatch);
  }, 60_000);
});
