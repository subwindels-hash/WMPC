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
import { monitorPromises } from '../src/services/revenueGuardian.service.js';

let tenantAId: number | null = null;
let tenantBId: number | null = null;
let promiseAId: number | null = null;
let promiseBId: number | null = null;

const tenantContext = (tenantId: number): RequestContext => ({
  tenantId,
  userId: null,
  platformRole: 'ADMIN',
  tenantRole: 'ADMIN',
  serviceIdentity: 'vitest.revenue-guardian-monitor',
  requestId: 'revenue-guardian-monitor-test',
});

async function cleanup() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const promiseIds = [promiseAId, promiseBId].filter((id): id is number => id !== null);
    if (promiseIds.length) {
      await tx.revenueGuardianActivity.deleteMany({
        where: {
          action: 'PROMISE_BROKEN',
          detail: { in: promiseIds.map((id) => `promise #${id} missed — escalate follow-up`) },
        },
      });
      await tx.paymentPromise.deleteMany({ where: { id: { in: promiseIds } } });
    }

    const tenantIds = [tenantAId, tenantBId].filter((id): id is number => id !== null);
    if (tenantIds.length) await tx.tenant.deleteMany({ where: { id: { in: tenantIds } } });

    tenantAId = null;
    tenantBId = null;
    promiseAId = null;
    promiseBId = null;
  });
}

async function seed() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const suffix = uniq();
    const tenantA = await tx.tenant.create({
      data: { name: `rg-monitor-a-${suffix}`, slug: `rg-monitor-a-${suffix}` },
      select: { id: true },
    });
    const tenantB = await tx.tenant.create({
      data: { name: `rg-monitor-b-${suffix}`, slug: `rg-monitor-b-${suffix}` },
      select: { id: true },
    });
    tenantAId = tenantA.id;
    tenantBId = tenantB.id;

    const overdueDate = new Date('2000-01-01T00:00:00.000Z');
    const promiseA = await tx.paymentPromise.create({
      data: {
        tenant_id: tenantA.id,
        customer_id: 910000001,
        promised_amount: 250,
        promised_date: overdueDate,
        status: 'PENDING',
      },
      select: { id: true },
    });
    const promiseB = await tx.paymentPromise.create({
      data: {
        tenant_id: tenantB.id,
        customer_id: 910000002,
        promised_amount: 500,
        promised_date: overdueDate,
        status: 'PENDING',
      },
      select: { id: true },
    });
    promiseAId = promiseA.id;
    promiseBId = promiseB.id;
  });
}

describeDb('Revenue Guardian promise monitor respects ambient tenant RLS scope', () => {
  beforeAllDb(async () => {
    await cleanup();
    await seed();
  }, 60_000);

  afterAllDb(cleanup, 60_000);

  itDb('a tenant-scoped monitor breaks its own overdue promise but cannot touch another tenant', async () => {
    const tenantA = tenantAId;
    const tenantB = tenantBId;
    const promiseA = promiseAId;
    const promiseB = promiseBId;
    if (tenantA === null || tenantB === null || promiseA === null || promiseB === null) {
      throw new Error('Revenue Guardian tenant fixtures were not seeded');
    }

    const result = await runWithTenantContext(tenantContext(tenantA), () =>
      monitorPromises(new Date('2026-10-19T12:00:00.000Z')),
    );

    expect(result.monitored).toBe(1);
    expect(result.broken).toEqual([{ id: promiseA, status: 'BROKEN' }]);

    const statuses = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) =>
      tx.paymentPromise.findMany({
        where: { id: { in: [promiseA, promiseB] } },
        select: { id: true, tenant_id: true, status: true },
        orderBy: { id: 'asc' },
      }),
    );
    expect(statuses).toEqual([
      { id: promiseA, tenant_id: tenantA, status: 'BROKEN' },
      { id: promiseB, tenant_id: tenantB, status: 'PENDING' },
    ]);

    const activities = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.revenueGuardianActivity.findMany({
        where: { detail: `promise #${promiseA} missed — escalate follow-up` },
        select: { tenant_id: true, action: true },
      }),
    );
    expect(activities).toEqual([{ tenant_id: tenantA, action: 'PROMISE_BROKEN' }]);
  }, 60_000);
});
