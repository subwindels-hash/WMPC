import type { Request, Response } from 'express';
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
  getTenantContext,
  runWithTenantContext,
  withTenantContext,
  type RequestContext,
} from '../src/config/database.js';
import { windelsTenantUserGuard } from '../src/middleware/windels.auth.middleware.js';
import { WINDELS_HEADERS } from '../src/services/windels/windels.constants.js';
import { createPaymentIntent } from '../src/services/paymentIntentEngine.service.js';
import { getPaymentStatus } from '../src/services/windels/windels.gateway.service.js';

let tenantA: number | null = null;
let tenantB: number | null = null;
let userA: number | null = null;
let userB: number | null = null;
let ownIntentKey: string | null = null;
let foreignIntentKey: string | null = null;
let mismatchIntentKey: string | null = null;

const HEADERLESS_WMPC_CONTEXT: RequestContext = {
  tenantId: null,
  userId: null,
  platformRole: null,
  tenantRole: null,
  serviceIdentity: 'windels.payment-status-ownership-test',
  requestId: 'windels-payment-status-ownership-test',
};

async function cleanup() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const intentKeys = [foreignIntentKey, ownIntentKey, mismatchIntentKey].filter((key): key is string => key !== null);
    if (intentKeys.length) {
      await tx.paymentIntent.deleteMany({ where: { intent_key: { in: intentKeys } } });
    }
    if (userA !== null) await tx.user.deleteMany({ where: { id: userA } });
    if (userB !== null) await tx.user.deleteMany({ where: { id: userB } });
    if (tenantA !== null) await tx.tenant.deleteMany({ where: { id: tenantA } });
    if (tenantB !== null) await tx.tenant.deleteMany({ where: { id: tenantB } });

    tenantA = null;
    tenantB = null;
    userA = null;
    userB = null;
    ownIntentKey = null;
    foreignIntentKey = null;
    mismatchIntentKey = null;
  });
}

async function seed() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const suffix = uniq();
    const customerRole = await tx.role.findUnique({ where: { name: 'CUSTOMER' } });
    if (!customerRole) throw new Error('CUSTOMER role fixture is required');

    const [a, b] = await Promise.all([
      tx.tenant.create({
        data: { name: `windels-payment-status-a-${suffix}`, slug: `windels-payment-status-a-${suffix}` },
        select: { id: true },
      }),
      tx.tenant.create({
        data: { name: `windels-payment-status-b-${suffix}`, slug: `windels-payment-status-b-${suffix}` },
        select: { id: true },
      }),
    ]);
    tenantA = a.id;
    tenantB = b.id;

    const [customerA, customerB] = await Promise.all([
      tx.user.create({
        data: {
          tenant_id: a.id,
          email: `windels-payment-status-a-${suffix}@example.test`,
          password_hash: 'not-a-login-credential',
          first_name: 'WINDELS',
          last_name: 'Customer A',
          role_id: customerRole.id,
        },
        select: { id: true },
      }),
      tx.user.create({
        data: {
          tenant_id: b.id,
          email: `windels-payment-status-b-${suffix}@example.test`,
          password_hash: 'not-a-login-credential',
          first_name: 'WINDELS',
          last_name: 'Customer B',
          role_id: customerRole.id,
        },
        select: { id: true },
      }),
    ]);
    userA = customerA.id;
    userB = customerB.id;
    ownIntentKey = `WINDELS-OWN-STATUS-${suffix}`;
    foreignIntentKey = `WINDELS-FOREIGN-STATUS-${suffix}`;
    mismatchIntentKey = `WINDELS-TENANT-MISMATCH-${suffix}`;

    await Promise.all([
      tx.paymentIntent.create({
        data: {
          intent_key: ownIntentKey,
          tenant_id: a.id,
          customer_id: customerA.id,
          amount: 325,
          currency: 'NGN',
          status: 'SUCCEEDED',
        },
      }),
      tx.paymentIntent.create({
        data: {
          intent_key: foreignIntentKey,
          tenant_id: b.id,
          customer_id: customerB.id,
          amount: 725,
          currency: 'NGN',
          status: 'SUCCEEDED',
        },
      }),
    ]);
  });
}

describeDb('WINDELS payment-status reads enforce intent ownership', () => {
  beforeAllDb(async () => {
    await cleanup();
    await seed();
  }, 60_000);

  afterAllDb(cleanup, 60_000);

  async function callStatusThroughGuard(targetUserId: number, targetIntentKey: string) {
    const request = {
      headers: { [WINDELS_HEADERS.userId]: String(targetUserId) },
      tenantId: null,
    } as unknown as Request;
    let contextSeenByNext: RequestContext | undefined;
    let statusResult: Awaited<ReturnType<typeof getPaymentStatus>> | undefined;
    let downstreamError: unknown;

    await runWithTenantContext(HEADERLESS_WMPC_CONTEXT, () => new Promise<void>((resolve) => {
      windelsTenantUserGuard(request, {} as Response, (error?: unknown) => {
        if (error) {
          downstreamError = error;
          resolve();
          return;
        }
        contextSeenByNext = getTenantContext();
        void getPaymentStatus(targetUserId, { intentKey: targetIntentKey })
          .then((result) => { statusResult = result; })
          .catch((serviceError: unknown) => { downstreamError = serviceError; })
          .finally(resolve);
      });
    }));

    return { request, contextSeenByNext, statusResult, downstreamError };
  }

  itDb('denies another verified user access to an unlinked foreign customer intent', async () => {
    const targetUserId = userA;
    const targetTenantId = tenantA;
    const targetIntentKey = foreignIntentKey;
    if (targetUserId === null || targetTenantId === null || targetIntentKey === null) {
      throw new Error('WINDELS payment-status fixtures were not seeded');
    }

    const outcome = await callStatusThroughGuard(targetUserId, targetIntentKey);
    expect(outcome.downstreamError).toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
    expect(outcome.statusResult).toBeUndefined();
    expect(outcome.request.tenantId).toBe(targetTenantId);
    expect(outcome.contextSeenByNext?.tenantId).toBe(targetTenantId);
    expect(outcome.contextSeenByNext?.userId).toBe(targetUserId);
  }, 60_000);

  itDb('continues to return the verified status of the acting customer own standalone intent', async () => {
    const targetUserId = userA;
    const targetIntentKey = ownIntentKey;
    if (targetUserId === null || targetIntentKey === null) {
      throw new Error('WINDELS payment-status fixtures were not seeded');
    }

    const outcome = await callStatusThroughGuard(targetUserId, targetIntentKey);
    expect(outcome.downstreamError).toBeUndefined();
    expect(outcome.statusResult).toMatchObject({
      intentKey: targetIntentKey,
      status: 'SUCCEEDED',
      verified: true,
    });
  }, 60_000);

  itDb('rejects a tenant header that conflicts with the supplied users persisted tenant before a payment write', async () => {
    const headerTenantId = tenantA;
    const targetUserId = userB;
    const targetIntentKey = mismatchIntentKey;
    if (headerTenantId === null || targetUserId === null || targetIntentKey === null) {
      throw new Error('WINDELS tenant-mismatch fixtures were not seeded');
    }

    const request = {
      headers: {
        [WINDELS_HEADERS.tenantId]: String(headerTenantId),
        [WINDELS_HEADERS.userId]: String(targetUserId),
      },
      tenantId: null,
    } as unknown as Request;
    let contextSeenByNext: RequestContext | undefined;
    let createdIntent: Awaited<ReturnType<typeof createPaymentIntent>> | undefined;
    let downstreamError: unknown;

    await runWithTenantContext(HEADERLESS_WMPC_CONTEXT, () => new Promise<void>((resolve) => {
      windelsTenantUserGuard(request, {} as Response, (error?: unknown) => {
        if (error) {
          downstreamError = error;
          resolve();
          return;
        }
        contextSeenByNext = getTenantContext();
        void createPaymentIntent({
          intentKey: targetIntentKey,
          customerId: targetUserId,
          amount: 99,
          currency: 'NGN',
        }).then((intent) => {
          createdIntent = intent;
        }).catch((serviceError: unknown) => {
          downstreamError = serviceError;
        }).finally(resolve);
      });
    }));

    expect(downstreamError).toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
    expect(request.tenantId).toBe(headerTenantId);
    expect(request.windelsUserId).toBeUndefined();
    expect(contextSeenByNext).toBeUndefined();
    expect(createdIntent).toBeUndefined();
    expect(headerTenantId).not.toBe(tenantB);

    const persisted = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.paymentIntent.findUnique({ where: { intent_key: targetIntentKey } }),
    );
    expect(persisted).toBeNull();
  }, 60_000);
});
