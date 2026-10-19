import { expect } from 'vitest';
import {
  afterAllDb,
  beforeAllDb,
  describeDb,
  itDb,
  TEST_SUPER_CONTEXT,
} from './dbGate.js';
import {
  runWithTenantContext,
  withTenantContext,
  type RequestContext,
} from '../src/config/database.js';
import { dispatchFinancialEvent } from '../src/services/financialEvents.service.js';
import { uniq } from './dbGate.js';

let eventId: number | null = null;
let eventKey: string | null = null;
let tenantId: number | null = null;

const WORKER_CONTEXT: RequestContext = {
  tenantId: null,
  userId: null,
  platformRole: null,
  tenantRole: null,
  serviceIdentity: null,
  requestId: 'financial-events-worker-test',
};

async function cleanup() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    if (eventKey !== null) {
      await tx.financialDomainEvent.deleteMany({ where: { event_key: eventKey } });
      eventId = null;
      eventKey = null;
      tenantId = null;
    }
  });
}

async function seed() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const tenant = await tx.tenant.findFirst();
    if (!tenant) throw new Error('primary tenant fixture is required');
    tenantId = tenant.id;
    eventKey = `rls-financial-event-${uniq()}`;
    const event = await tx.financialDomainEvent.create({
      data: {
        event_key: eventKey,
        event_type: 'settlement.eligible',
        tenant_id: tenant.id,
        emitted_by: 'SYSTEM',
        status: 'RECEIVED',
      },
    });
    eventId = event.id;
  });
}

describeDb('async financial-event worker dispatch scopes to the stored event tenant', () => {
  beforeAllDb(async () => {
    await cleanup();
    await seed();
  }, 60_000);

  afterAllDb(cleanup, 60_000);

  itDb('dispatches an event without a request tenant and preserves RLS isolation', async () => {
    if (eventId === null || tenantId === null) throw new Error('financial event fixture was not seeded');

    const dispatched = await runWithTenantContext(WORKER_CONTEXT, () => dispatchFinancialEvent(eventId!));
    expect(dispatched.status).toBe('DELIVERED');
    expect(dispatched.attempts).toBe(1);

    const tenantVisible = await withTenantContext({ ...WORKER_CONTEXT, tenantId }, (tx) =>
      tx.financialDomainEvent.findUnique({ where: { id: eventId! } }),
    );
    expect(tenantVisible?.status).toBe('DELIVERED');

    const headerlessVisible = await withTenantContext(WORKER_CONTEXT, (tx) =>
      tx.financialDomainEvent.findUnique({ where: { id: eventId! } }),
    );
    expect(headerlessVisible).toBeNull();
  }, 60_000);
});
