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

let userId: number | null = null;
let tenantId: number | null = null;
let intentKey: string | null = null;

const HEADERLESS_WMPC_CONTEXT: RequestContext = {
  tenantId: null,
  userId: null,
  platformRole: null,
  tenantRole: null,
  serviceIdentity: 'windels.gateway',
  requestId: 'windels-tenant-context-test',
};

async function cleanup() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    if (intentKey !== null) {
      await tx.paymentIntent.deleteMany({ where: { intent_key: intentKey } });
    }
    userId = null;
    tenantId = null;
    intentKey = null;
  });
}

async function seed() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const user = await tx.user.findFirst({
      where: { tenant_id: { not: null } },
      orderBy: { id: 'asc' },
      select: { id: true, tenant_id: true },
    });
    if (!user || user.tenant_id === null) throw new Error('tenant-bound user fixture is required');
    userId = user.id;
    tenantId = user.tenant_id;
    intentKey = `rls-windels-context-${uniq()}`;
  });
}

describeDb('WINDELS tenant-user guard propagates record-derived context to downstream services', () => {
  beforeAllDb(async () => {
    await cleanup();
    await seed();
  }, 60_000);

  afterAllDb(cleanup, 60_000);

  itDb('headerless user-derived tenant reaches the FORCE-RLS payment-intent write', async () => {
    const targetUserId = userId;
    const targetTenantId = tenantId;
    const key = intentKey;
    if (targetUserId === null || targetTenantId === null || key === null) {
      throw new Error('WINDELS tenant-context fixture was not seeded');
    }

    const request = {
      headers: { [WINDELS_HEADERS.userId]: String(targetUserId) },
      tenantId: null,
    } as unknown as Request;
    let contextSeenByNext: RequestContext | undefined;
    let paymentIntentId: number | null = null;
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
          intentKey: key,
          customerId: targetUserId,
          amount: 25,
          currency: 'NGN',
          productType: 'MARKETPLACE',
        }).then((intent) => {
          paymentIntentId = intent.id;
          resolve();
        }).catch((error: unknown) => {
          downstreamError = error;
          resolve();
        });
      });
    }));

    expect(downstreamError).toBeUndefined();
    expect(request.tenantId).toBe(targetTenantId);
    expect(contextSeenByNext?.tenantId).toBe(targetTenantId);
    expect(contextSeenByNext?.userId).toBe(targetUserId);
    expect(paymentIntentId).not.toBeNull();

    const persisted = await withTenantContext({ ...HEADERLESS_WMPC_CONTEXT, tenantId: targetTenantId }, (tx) =>
      tx.paymentIntent.findUnique({ where: { intent_key: key } }),
    );
    expect(persisted?.tenant_id).toBe(targetTenantId);
    expect(persisted?.customer_id).toBe(targetUserId);
  }, 60_000);
});
